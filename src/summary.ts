type Status = "good" | "needs-improvement" | "poor";

interface MetricData {
  title: string;
  subtitle: string;
  value: string;
  status: Status;
  description: string;
}

interface Insight {
  title: string;
  description: string;
  suggestions: string[];
  severity: "high" | "medium";
}

interface TimelineEntry {
  phase: string;
  time: number;
  color: string;
}

interface Opportunity {
  title: string;
  savings: string;
  type: "Critical" | "High" | "Medium" | "Low";
}

interface AuditDetails {
  overallSavingsMs?: number;
  overallSavingsBytes?: number;
}

interface MetricSavings {
  LCP?: number;
  FCP?: number;
  TBT?: number;
}

interface Audit {
  title: string;
  displayValue?: string;
  numericValue?: number;
  score?: number | null;
  details?: AuditDetails;
  metricSavings?: MetricSavings;
}

interface AuditRef {
  id: string;
  weight: number;
  group?: string;
}

export interface LighthouseReport {
  finalUrl?: string;
  finalDisplayedUrl?: string;
  requestedUrl?: string;
  fetchTime: string;
  audits: Record<string, Audit>;
  categories: {
    performance: {
      score: number;
      auditRefs: AuditRef[];
    };
  };
}

const getStatus = (metric: string, value: number): Status => {
  switch (metric) {
    case "lcp":
      if (value <= 2500) return "good";
      if (value <= 4000) return "needs-improvement";
      return "poor";
    case "cls":
      if (value < 0.1) return "good";
      if (value < 0.25) return "needs-improvement";
      return "poor";
    case "tbt":
      if (value < 200) return "good";
      if (value < 600) return "needs-improvement";
      return "poor";
    case "fcp":
      if (value <= 1800) return "good";
      if (value <= 3000) return "needs-improvement";
      return "poor";
    default:
      return "needs-improvement";
  }
};

const metrics = (lhr: LighthouseReport): MetricData[] => {
  const audits = lhr.audits;

  return [
    {
      title: "LCP",
      subtitle: audits["largest-contentful-paint"].title,
      value: audits["largest-contentful-paint"].displayValue || "",
      status: getStatus("lcp", audits["largest-contentful-paint"].numericValue || 0),
      description:
        "LCP measures loading performance. To provide a good user experience, LCP should occur within 2.5 seconds.",
    },
    {
      title: "CLS",
      subtitle: audits["cumulative-layout-shift"].title,
      value: audits["cumulative-layout-shift"].displayValue || "",
      status: getStatus("cls", audits["cumulative-layout-shift"].numericValue || 0),
      description:
        "CLS measures visual stability. Pages should maintain a CLS of less than 0.1.",
    },
    {
      title: "TBT",
      subtitle: audits["total-blocking-time"].title,
      value: audits["total-blocking-time"].displayValue || "",
      status: getStatus("tbt", audits["total-blocking-time"].numericValue || 0),
      description:
        "TBT measures the total time that the main thread was blocked from responding to user input.",
    },
    {
      title: "FCP",
      subtitle: audits["first-contentful-paint"].title,
      value: audits["first-contentful-paint"].displayValue || "",
      status: getStatus("fcp", audits["first-contentful-paint"].numericValue || 0),
      description:
        "FCP measures how long it takes the browser to render the first piece of content.",
    },
  ];
}

const generateInsights = (metricsData: MetricData[]): Insight[] => {
  const insights: Insight[] = [];

  const lcp = metricsData.find((m) => m.title === "LCP");
  if (lcp && lcp.status !== "good") {
    insights.push({
      title: "Main content loads slowly",
      description:
        "Large images or slow server response may be delaying the main content from appearing. This is affecting your Largest Contentful Paint (LCP) metric.",
      suggestions: [
        "Optimize hero images using modern formats like WebP or AVIF",
        "Implement lazy loading for below-the-fold images",
        "Reduce server response time with caching strategies",
        "Use a CDN to serve static assets",
      ],
      severity: lcp.status === "poor" ? "high" : "medium",
    });
  }

  const cls = metricsData.find((m) => m.title === "CLS");
  if (cls && cls.status !== "good") {
    insights.push({
      title: "Layout shifts during page load",
      description:
        "Elements are moving around as the page loads, creating a poor user experience. This typically happens when images or ads load without reserved space.",
      suggestions: [
        "Set explicit width and height on images and video elements",
        "Reserve space for dynamic content and ads",
        "Avoid inserting content above existing content",
      ],
      severity: cls.status === "poor" ? "high" : "medium",
    });
  }

  const tbt = metricsData.find((m) => m.title === "TBT");
  if (tbt && tbt.status !== "good") {
    insights.push({
      title: "JavaScript execution blocking interactivity",
      description:
        "Heavy JavaScript tasks are preventing the page from becoming interactive quickly. This impacts user experience on slower devices.",
      suggestions: [
        "Break up long tasks into smaller, asynchronous tasks",
        "Use code splitting to reduce initial bundle size",
        "Defer non-critical JavaScript",
        "Remove unused JavaScript code",
      ],
      severity: tbt.status === "poor" ? "high" : "medium",
    });
  }

  const fcp = metricsData.find((m) => m.title === "FCP");
  if (fcp && fcp.status !== "good") {
    insights.push({
      title: "First paint is delayed",
      description:
        "The browser is taking too long to render the first piece of content. This affects perceived loading speed.",
      suggestions: [
        "Reduce render-blocking resources",
        "Minimize CSS and JavaScript",
        "Use resource hints like preconnect and preload",
        "Optimize web fonts loading",
      ],
      severity: fcp.status === "poor" ? "high" : "medium",
    });
  }

  return insights;
}

const buildTimeline = (lhr: LighthouseReport): TimelineEntry[] => {
  const audits = lhr.audits;

  return [
    {
      phase: "Server Response",
      time: Number.parseFloat(((audits["server-response-time"]?.numericValue ?? 0) / 1000).toFixed(2)),
      color: "#3b82f6",
    },
    {
      phase: "First Paint",
      time: Number.parseFloat(((audits["first-contentful-paint"]?.numericValue ?? 0) / 1000).toFixed(2)),
      color: "#8b5cf6",
    },
    {
      phase: "Largest Paint",
      time: Number.parseFloat(((audits["largest-contentful-paint"]?.numericValue ?? 0) / 1000).toFixed(2)),
      color: "#ef4444",
    },
    {
      phase: "Interactive",
      time: Number.parseFloat(((audits["interactive"]?.numericValue ?? 0) / 1000).toFixed(2)),
      color: "#22c55e",
    },
  ];
}


interface OpportunityWithSavings extends Opportunity {
  savingsValue: number;
}

interface PerformanceRecord {
  analyzed_at: string | Date;
  performance_score: number;
}

interface HistoryEntry {
  date: string;
  analyzedAt: string;
  score: number;
}

export const formatHistoryFromRecords = (records: PerformanceRecord[] | null | undefined): HistoryEntry[] => {
  if (!records || records.length === 0) {
    return [];
  }

  // Records arrive newest first; keep the latest 10 and plot them oldest → newest.
  return records
    .slice(0, 10)
    .reverse()
    .map((record) => ({
      date: new Date(record.analyzed_at).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
      }),
      analyzedAt: new Date(record.analyzed_at).toISOString(),
      score: record.performance_score,
    }));
}

const extractOpportunities = (lhr: LighthouseReport): Opportunity[] => {
  const opportunities: OpportunityWithSavings[] = [];

  const allAuditRefs: AuditRef[] = lhr.categories.performance.auditRefs;

  allAuditRefs.forEach((ref: AuditRef) => {
    // Metric audits (LCP, TBT, Speed Index...) are measurements, not fixes.
    if (ref.group === 'metrics' || ref.weight > 0) return;

    const audit: Audit | undefined = lhr.audits[ref.id];
    if (!audit || audit.score === 1 || audit.score === null) return;

    const savingsMs = Math.max(
      audit.details?.overallSavingsMs ?? 0,
      audit.metricSavings?.LCP ?? 0,
      audit.metricSavings?.FCP ?? 0,
      audit.metricSavings?.TBT ?? 0,
    );
    const savingsBytes = audit.details?.overallSavingsBytes ?? 0;

    if (savingsMs >= 50) {
      opportunities.push({
        title: audit.title,
        savings: `${Math.round(savingsMs).toLocaleString('en-US')} ms`,
        savingsValue: savingsMs,
        type: savingsMs >= 1500 ? 'Critical' : savingsMs >= 600 ? 'High' : savingsMs >= 150 ? 'Medium' : 'Low',
      });
    } else if (savingsBytes >= 10 * 1024) {
      // Byte-only savings rank below any time savings
      opportunities.push({
        title: audit.title,
        savings: `${Math.round(savingsBytes / 1024).toLocaleString('en-US')} KiB`,
        savingsValue: savingsBytes / 1_000_000,
        type: savingsBytes >= 500 * 1024 ? 'Medium' : 'Low',
      });
    }
  });

  const sortedOpportunities = opportunities
    .slice()
    .sort((a: OpportunityWithSavings, b: OpportunityWithSavings) => b.savingsValue - a.savingsValue)
    .slice(0, 10)
    .map(({ savingsValue, ...opp }: OpportunityWithSavings) => opp);

  return sortedOpportunities;
}

export const buildSummary = (lhr: LighthouseReport) => {
  const score = Math.round(lhr.categories.performance.score * 100);
  const metricsData = metrics(lhr);
  const insightsData = generateInsights(metricsData);
  const opportunitiesData = extractOpportunities(lhr);

  return {
    url: lhr.finalDisplayedUrl || lhr.finalUrl || lhr.requestedUrl || '',
    timestamp: new Date(lhr.fetchTime).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    analyzedAt: lhr.fetchTime,
    score,
    metrics: metricsData,
    insights: insightsData,
    opportunities: opportunitiesData,
    timeline: buildTimeline(lhr),
  }
};
