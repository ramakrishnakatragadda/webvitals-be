import type { LighthouseReport } from './summary.js';

const PSI_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

/**
 * Runs Lighthouse on Google's infrastructure via the PageSpeed Insights API.
 * Returns the same Lighthouse result (LHR) object a local run produces.
 */
export const runPageSpeed = async (
  url: string,
  apiKey: string,
  timeoutMs: number,
): Promise<LighthouseReport> => {
  const params = new URLSearchParams({
    url,
    category: 'performance',
    strategy: 'mobile',
    key: apiKey,
  });

  let response: Response;
  try {
    response = await fetch(`${PSI_ENDPOINT}?${params}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new Error('timeout - PageSpeed Insights took too long');
    }
    throw error;
  }

  const body = (await response.json().catch(() => null)) as any;

  if (!response.ok) {
    const message: string = body?.error?.message || `PageSpeed Insights returned ${response.status}`;
    if (response.status === 429) {
      throw new UpstreamError('Daily analysis quota reached. Please try again later.', 429);
    }
    if (response.status === 400 || response.status === 500) {
      // PSI uses 400/500 for pages it couldn't load (DNS failure, 4xx/5xx from the site, etc.)
      throw new UpstreamError(`Could not analyze this page: ${message}`, 422);
    }
    throw new UpstreamError(message, 502);
  }

  if (!body?.lighthouseResult) {
    throw new UpstreamError('PageSpeed Insights returned no Lighthouse result', 502);
  }

  return body.lighthouseResult as LighthouseReport;
};
