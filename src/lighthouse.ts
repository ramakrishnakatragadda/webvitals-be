import lighthouse from 'lighthouse';
import * as ChromeLauncher from "chrome-launcher";
import puppeteer from 'puppeteer';

const runLighthouse = async (url: string): Promise<string> => {
  const chromePath = puppeteer.executablePath();

  const chromeFlags = [
    '--headless',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--no-first-run',
    '--no-zygote',
    '--single-process',
  ];

  const chrome = await ChromeLauncher.launch({
    chromePath,
    chromeFlags,
  });

  const options = {
    logLevel: 'info' as const,
    output: 'json' as const,
    port: chrome.port,
    onlyCategories: ['performance'],
  };

  const runnerResult = (await lighthouse(url, options)) as any;

  await chrome.kill();
  return runnerResult.report as string;
};

export default runLighthouse;
