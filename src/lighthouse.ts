import lighthouse from 'lighthouse';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const getChromeExecutable = async () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const isLinux = process.platform === 'linux';

  if (isProduction || isLinux) {
    console.log('Using @sparticuz/chromium for Linux/production');
    return await chromium.executablePath();
  }

  console.log('Using local Chrome for development');

  const chromePaths: Record<string, string[]> = {
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    ],
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ],
  };

  const paths = chromePaths[process.platform] || [];

  const { existsSync } = await import('fs');
  for (const path of paths) {
    if (existsSync(path)) {
      console.log('Found Chrome at:', path);
      return path;
    }
  }

  throw new Error(
    `Chrome not found for ${process.platform}. Please install Google Chrome or run: npm install puppeteer`,
  );
};

const runLighthouse = async (url: string): Promise<string> => {
  let browser: any = null;

  try {
    console.log(`Starting Lighthouse analysis for: ${url}`);
    console.log(`Platform: ${process.platform}, ENV: ${process.env.NODE_ENV}`);

    const executablePath = await getChromeExecutable();
    console.log(`Chrome path: ${executablePath}`);

    const isProduction = process.env.NODE_ENV === 'production';
    const chromeArgs = isProduction
      ? [
          ...chromium.args,
          '--disable-dev-shm-usage',
          '--disable-setuid-sandbox',
          '--no-sandbox',
          '--disable-gpu',
          '--single-process',
          '--no-zygote',
        ]
      : ['--headless', '--disable-gpu', '--no-sandbox'];

    console.log('Launching Chrome with Puppeteer...');
    console.log('Chrome args:', chromeArgs.join(' '));

    try {
      browser = (await Promise.race([
        puppeteer.launch({
          executablePath,
          args: chromeArgs,
          headless: 'new' as any,
          defaultViewport: null,
          timeout: 45000,
        }) as any,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error('Browser launch timeout after 45s')),
            45000,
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
      maxWaitForLoad: 90000,
      maxWaitForFcp: 30000,
      maxWaitForLcp: 30000,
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
