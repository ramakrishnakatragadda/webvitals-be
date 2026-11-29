import { existsSync } from 'node:fs';
import lighthouse from 'lighthouse';
import chromium from '@sparticuz/chromium';
import puppeteer, { type Browser } from 'puppeteer-core';
import type { LighthouseReport } from './summary.js';

const isProduction = () => process.env.NODE_ENV === 'production';

const LOCAL_CHROME_PATHS: Record<string, string[]> = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ],
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
};

const getChromeExecutable = async (): Promise<string> => {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (isProduction()) return chromium.executablePath();

  const found = (LOCAL_CHROME_PATHS[process.platform] || []).find((p) => existsSync(p));
  if (found) return found;

  throw new Error(
    `Chrome not found for ${process.platform}. Install Google Chrome or set CHROME_PATH.`,
  );
};

/**
 * Runs Lighthouse with a locally launched Chrome. Memory hungry (~1 GB),
 * so callers must run at most one of these at a time.
 * Chrome is always closed, including when the run times out.
 */
const runLighthouse = async (url: string, timeoutMs: number): Promise<LighthouseReport> => {
  let browser: Browser | null = null;
  let timer: NodeJS.Timeout | undefined;
  let settled = false;

  const run = async (): Promise<LighthouseReport> => {
    const executablePath = await getChromeExecutable();
    const args = isProduction()
      ? [...chromium.args, '--disable-dev-shm-usage', '--no-sandbox', '--disable-gpu', '--no-zygote']
      : ['--disable-gpu', '--no-sandbox'];

    browser = await puppeteer.launch({
      executablePath,
      args,
      headless: true,
      defaultViewport: null,
      timeout: 45000,
    });

    // The overall timeout may have fired while Chrome was still starting.
    if (settled) {
      await browser.close().catch(() => {});
      throw new Error('timeout - analysis taking too long');
    }

    const port = Number(new URL(browser.wsEndpoint()).port);

    const result = await lighthouse(url, {
      port,
      logLevel: 'error',
      output: 'json',
      onlyCategories: ['performance'],
      skipAudits: ['screenshot-thumbnails', 'final-screenshot', 'full-page-screenshot'],
      maxWaitForLoad: 60000,
    });

    if (!result?.lhr) throw new Error('Lighthouse returned no result');
    if (result.lhr.runtimeError) {
      throw new Error(`Could not analyze this page: ${result.lhr.runtimeError.message}`);
    }
    return result.lhr as unknown as LighthouseReport;
  };

  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout - analysis taking too long')), timeoutMs);
      }),
    ]);
  } finally {
    settled = true;
    clearTimeout(timer);
    const b = browser as Browser | null;
    if (b) await b.close().catch((err) => console.error('Failed to close Chrome:', err));
  }
};

export default runLighthouse;
