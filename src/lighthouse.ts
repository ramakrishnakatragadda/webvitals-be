import lighthouse from 'lighthouse';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const runLighthouse = async (url: string): Promise<string> => {
  let browser: any = null;

  try {
    console.log(`Starting Lighthouse analysis for: ${url}`);

    const executablePath = await chromium.executablePath();
    console.log(`Chrome path: ${executablePath}`);

    const chromeArgs = [
      ...chromium.args,
      '--disable-dev-shm-usage',
      '--disable-setuid-sandbox',
      '--no-sandbox',
      '--disable-gpu',
      '--single-process',
      '--no-zygote',
    ];

    console.log('Launching Chrome with Puppeteer...');
    console.log('Chrome args:', chromeArgs.join(' '));

    try {
      browser = (await Promise.race([
        puppeteer.launch({
          executablePath,
          args: chromeArgs,
          headless: 'new' as any,
          defaultViewport: null,
          timeout: 30000,
        }) as any,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error('Browser launch timeout after 30s')),
            30000,
          ),
        ),
      ])) as any;
    } catch (launchError) {
      console.error('Failed to launch browser:', launchError);
      console.error('Executable path:', executablePath);
      console.error('Args:', chromeArgs);
      throw new Error(
        `Browser launch failed: ${launchError instanceof Error ? launchError.message : String(launchError)}`,
      );
    }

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

    if (error instanceof Error) {
      console.error('Error name:', error.name);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
    }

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
