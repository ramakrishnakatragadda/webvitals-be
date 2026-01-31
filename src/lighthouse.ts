import lighthouse from 'lighthouse';
import * as ChromeLauncher from "chrome-launcher";
import chromium from '@sparticuz/chromium';

const runLighthouse = async (url: string): Promise<string> => {
  let chrome: any = null;

  try {
    console.log(`Starting Lighthouse analysis for: ${url}`);

    const chromePath = await chromium.executablePath();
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
      ...chromium.args,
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

    console.log('Running Lighthouse...');
    const runnerResult = (await lighthouse(url, options)) as any;
    console.log('Lighthouse completed successfully');

    if (chrome) {
      await chrome.kill();
      console.log('Chrome closed');
    }

    return runnerResult.report as string;
  } catch (error) {
    console.error('Lighthouse error:', error);
    if (chrome) {
      try {
        await chrome.kill();
        console.log('Chrome killed after error');
      } catch (killError) {
        console.error('Failed to kill Chrome:', killError);
      }
    }
    throw error;
  }
};

export default runLighthouse;
