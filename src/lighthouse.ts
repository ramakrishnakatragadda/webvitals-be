import lighthouse from 'lighthouse';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const runLighthouse = async (url: string): Promise<string> => {
  let browser: any = null;

  try {
    console.log(`Starting Lighthouse analysis for: ${url}`);

    const executablePath = await chromium.executablePath();
    console.log(`Chrome path: ${executablePath}`);

    console.log('Launching Chrome with Puppeteer...');
    browser = await puppeteer.launch({
      executablePath,
      args: chromium.args,
      headless: true,
      defaultViewport: null,
    });

    const browserWSEndpoint = browser.wsEndpoint();
    const port = new URL(browserWSEndpoint).port;
    console.log(`Chrome launched successfully on port ${port}`);

    await new Promise((resolve) => setTimeout(resolve, 1000));

    const options = {
      logLevel: 'error' as const,
      output: 'json' as const,
      port: parseInt(port),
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

    if (browser) {
      await browser.close();
      console.log('Chrome closed');
    }

    return runnerResult.report as string;
  } catch (error) {
    console.error('Lighthouse error:', error);
    if (browser) {
      try {
        await browser.close();
        console.log('Chrome killed after error');
      } catch (killError) {
        console.error('Failed to kill Chrome:', killError);
      }
    }
    throw error;
  }
};

export default runLighthouse;
