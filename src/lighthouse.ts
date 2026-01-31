import lighthouse from 'lighthouse';
import * as ChromeLauncher from "chrome-launcher";
import puppeteer from 'puppeteer';

const runLighthouse = async (url: string): Promise<string> => {
  let chrome: any = null;

  try {
    console.log(`Starting Lighthouse analysis for: ${url}`);
    const chromePath = puppeteer.executablePath();
    console.log(`Chrome path: ${chromePath}`);

    const chromeFlags = [
      '--headless',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-zygote',
      '--single-process',
      '--disable-software-rasterizer',
    ];

    console.log('Launching Chrome...');
    chrome = await ChromeLauncher.launch({
      chromePath,
      chromeFlags,
    });
    console.log(`Chrome launched on port ${chrome.port}`);

    const options = {
      logLevel: 'error' as const,
      output: 'json' as const,
      port: chrome.port,
      onlyCategories: ['performance'],
      throttling: {
        rttMs: 40,
        throughputKbps: 10 * 1024,
        cpuSlowdownMultiplier: 1,
      },
      skipAudits: ['screenshot-thumbnails', 'final-screenshot'],
      maxWaitForLoad: 45000,
    };

    const runnerResult = (await lighthouse(url, options)) as any;

    if (chrome) {
      await chrome.kill();
      console.log('Chrome closed');
    }

    return runnerResult.report as string;
  } catch (error) {
    console.error('Lighthouse error:', error);
    throw error;
  }
};

export default runLighthouse;
