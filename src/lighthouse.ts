import lighthouse from 'lighthouse';
import * as ChromeLauncher from "chrome-launcher";

const runLighthouse = async (url: string): Promise<string> => {
  const chrome = await ChromeLauncher.launch({ chromeFlags: ['--headless'] });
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
