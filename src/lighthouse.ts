import lighthouse from 'lighthouse';
import * as ChromeLauncher from "chrome-launcher";

const runLighthouse = async (url: string) => {
  const chrome = await ChromeLauncher.launch({ chromeFlags: ['--headless'] });
  const options = { logLevel: 'info', output: 'json', port: chrome.port, onlyCategories: ['performance'] };
  const runnerResult = await lighthouse(url, options);

  await chrome.kill();
  return runnerResult.report;
}

export default runLighthouse;
