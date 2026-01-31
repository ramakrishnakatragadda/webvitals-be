import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import runLighthouse  from './lighthouse';
import { buildSummary, formatHistoryFromRecords } from './summary';
import { insertLighthouseRun, testConnection, getRunsByUrl } from './db';

dotenv.config();

interface LighthouseSummary {
  score: number;
  [key: string]: any;
}

interface PerformanceRecord {
  performance_score: number;
  analyzed_at: string;
  [key: string]: any;
}

interface HistoryItem {
  [key: string]: any;
}

interface LighthouseResponse extends LighthouseSummary {
  reportId: number;
  history: HistoryItem[];
  bestScore: number;
  worstScore: number;
  lastChange: number;
}

const app = express();
const PORT = process.env.PORT || 5000;

const corsOptions = {
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

const normalizeUrl = (urlString: string): string => {
    const url = new URL(urlString);

    if (url.pathname !== '/' && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.slice(0, -1);
    }

    return url.toString();
};

app.use(cors(corsOptions));
app.use(express.json());

testConnection();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

let reportIdCounter = 1;

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
  console.log('Backend is running fine.');
});

app.get('/api/lighthouse/:url', async (req, res) => {
  const url = decodeURIComponent(req.params.url);

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  const normalizedUrl = normalizeUrl(url);

  try {
    const report = await runLighthouse(url);
    const summary = buildSummary(report);
    const reportId = reportIdCounter++;

    try {
      await insertLighthouseRun(normalizedUrl, summary.score);
      console.log('Saved to database');

      const allRuns: PerformanceRecord[] = await getRunsByUrl(normalizedUrl);
      const history: HistoryItem[] = formatHistoryFromRecords(allRuns);

      const scores: number[] = allRuns.map((run: PerformanceRecord) => run.performance_score);
      const bestScore: number = scores.length > 0 ? Math.max(...scores) : summary.score;
      const worstScore: number = scores.length > 0 ? Math.min(...scores) : summary.score;

      const lastChange = allRuns.length > 1
        ? allRuns[0].performance_score - allRuns[1].performance_score
        : 0;

      res.json({
        reportId,
        ...summary,
        history,
        bestScore,
        worstScore,
        lastChange
      });
    } catch (dbError) {
      console.error('Database operation failed:', dbError);
      res.json({
        reportId,
        ...summary,
        history: [],
        bestScore: summary.score,
        worstScore: summary.score,
        lastChange: 0
      });
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: 'Failed to run Lighthouse', details: errorMessage });
  }
});

