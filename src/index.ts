import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import runLighthouse from './lighthouse.js';
import { runPageSpeed, UpstreamError } from './psi.js';
import { buildSummary, formatHistoryFromRecords, type LighthouseReport } from './summary.js';
import { insertLighthouseRun, testConnection, getRunsByUrl } from './db.js';
import { validatePublicUrl, InvalidUrlError } from './urlGuard.js';

const PORT = Number(process.env.PORT) || 5000;
const PSI_API_KEY = process.env.PSI_API_KEY || '';
// "psi" (default when a key is set) runs Lighthouse on Google's servers; "local" launches Chrome here.
const MODE: 'psi' | 'local' =
  process.env.LIGHTHOUSE_MODE === 'local' || (!process.env.LIGHTHOUSE_MODE && !PSI_API_KEY) ? 'local' : 'psi';
const ANALYSIS_TIMEOUT_MS = Number(process.env.ANALYSIS_TIMEOUT_MS) || 120_000;
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS) || 10 * 60_000;
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 10;
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 10 * 60_000;
const MAX_LOCAL_QUEUE = 3;

if (MODE === 'psi' && !PSI_API_KEY) {
  console.warn('LIGHTHOUSE_MODE=psi but PSI_API_KEY is not set - Google will reject most requests (shared quota)');
}

const app = express();
app.set('trust proxy', 1); // Render / most hosts sit behind one proxy; needed for real client IPs

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : '*',
    methods: ['GET', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  }),
);
app.use(express.json());

// ---------- small in-memory helpers (fine for a single instance) ----------

const cache = new Map<string, { expires: number; summary: ReturnType<typeof buildSummary> }>();
const inFlight = new Map<string, Promise<LighthouseReport>>();
const hits = new Map<string, number[]>();

const isRateLimited = (ip: string): { limited: boolean; retryAfterSec: number } => {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    hits.set(ip, recent);
    return { limited: true, retryAfterSec: Math.ceil((recent[0] + RATE_LIMIT_WINDOW_MS - now) / 1000) };
  }
  recent.push(now);
  hits.set(ip, recent);
  return { limited: false, retryAfterSec: 0 };
};

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache) if (entry.expires < now) cache.delete(key);
  for (const [ip, times] of hits) if (times.every((t) => now - t >= RATE_LIMIT_WINDOW_MS)) hits.delete(ip);
}, 60_000).unref();

// Local Chrome needs ~1 GB, so local runs go one at a time.
let localChain: Promise<unknown> = Promise.resolve();
let localQueued = 0;

const analyze = (url: string): Promise<LighthouseReport> => {
  if (MODE === 'psi') return runPageSpeed(url, PSI_API_KEY, ANALYSIS_TIMEOUT_MS);

  if (localQueued >= MAX_LOCAL_QUEUE) {
    return Promise.reject(new UpstreamError('Server is busy analyzing other sites. Please try again in a minute.', 503));
  }
  localQueued++;
  const run = localChain.then(() => runLighthouse(url, ANALYSIS_TIMEOUT_MS));
  localChain = run.catch(() => {}).finally(() => localQueued--);
  return run;
};

/** Same URL requested twice at once → one analysis. */
const analyzeOnce = (url: string): Promise<LighthouseReport> => {
  const existing = inFlight.get(url);
  if (existing) return existing;
  const promise = analyze(url).finally(() => inFlight.delete(url));
  inFlight.set(url, promise);
  return promise;
};

const withHistory = async (url: string, summary: ReturnType<typeof buildSummary>, save: boolean) => {
  try {
    if (save) await insertLighthouseRun(url, summary.score);
    const runs = await getRunsByUrl(url);
    const scores = runs.map((r) => r.performance_score);
    return {
      history: formatHistoryFromRecords(runs),
      bestScore: scores.length ? Math.max(...scores) : summary.score,
      worstScore: scores.length ? Math.min(...scores) : summary.score,
      lastChange: runs.length > 1 ? runs[0].performance_score - runs[1].performance_score : 0,
    };
  } catch (error) {
    console.error('Database operation failed:', error instanceof Error ? error.message : error);
    return { history: [], bestScore: summary.score, worstScore: summary.score, lastChange: 0 };
  }
};

// ---------- routes ----------

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mode: MODE, timestamp: new Date().toISOString() });
});

app.get('/api/lighthouse/:url', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const url = await validatePublicUrl(decodeURIComponent(req.params.url || ''));
    const fresh = req.query.fresh === '1';

    const cached = cache.get(url);
    if (cached && cached.expires > Date.now() && !fresh) {
      return res.json({ reportId: randomUUID(), cached: true, ...cached.summary, ...(await withHistory(url, cached.summary, false)) });
    }

    const limit = isRateLimited(req.ip || 'unknown');
    if (limit.limited) {
      res.set('Retry-After', String(limit.retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests',
        details: `You've run ${RATE_LIMIT_MAX} analyses recently. Please wait ${Math.ceil(limit.retryAfterSec / 60)} min and try again.`,
      });
    }

    console.log(`[${MODE}] analyzing ${url}`);
    const lhr = await analyzeOnce(url);
    const summary = buildSummary(lhr);
    cache.set(url, { expires: Date.now() + CACHE_TTL_MS, summary });
    console.log(`[${MODE}] ${url} → ${summary.score} in ${((Date.now() - started) / 1000).toFixed(1)}s`);

    res.json({ reportId: randomUUID(), cached: false, ...summary, ...(await withHistory(url, summary, true)) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Analysis failed:', message);

    if (error instanceof InvalidUrlError) {
      return res.status(400).json({ error: 'Invalid URL', details: message });
    }
    if (error instanceof UpstreamError) {
      return res.status(error.status).json({ error: 'Analysis failed', details: message });
    }
    if (message.includes('timeout')) {
      return res.status(504).json({
        error: 'Analysis timeout',
        details: 'The website took too long to analyze. Please try again or try a simpler page.',
        timeout: true,
      });
    }
    if (message.startsWith('Could not analyze')) {
      return res.status(422).json({ error: 'Analysis failed', details: message });
    }
    res.status(500).json({ error: 'Failed to run Lighthouse', details: message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (mode: ${MODE})`);
  void testConnection();
});
