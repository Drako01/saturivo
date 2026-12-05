/**
 * The localized views of one run that both the Control Center and the
 * standalone HTML report show: the same charts, labels, measures and verdicts.
 */
import type { RunResult, SloAssessment } from "../core/types";
import type { MessageKey, Translator } from "../i18n";
import { comparisonChart, percentileChart, statusChart, trendChart, type StatusClass } from "./charts";
import { numeric } from "./format";

type SloStatus = SloAssessment["status"];
const SLO_KEYS: Readonly<Record<SloStatus, MessageKey>> = {
  pass: "sloPass", fail: "sloFail", inconclusive: "sloInconclusive", "not-configured": "sloNotConfigured",
};
const SLO_TONES: Readonly<Record<SloStatus, string>> = {
  pass: "good", fail: "critical", inconclusive: "warning", "not-configured": "neutral",
};

/** Message key and tone of a run's objective; unknown stored values read as not configured. */
export function sloVerdict(run: RunResult | undefined): { readonly key: MessageKey; readonly tone: string } {
  const raw = run?.sloAssessment?.status;
  const status: SloStatus = raw && raw in SLO_KEYS ? raw : "not-configured";
  return { key: SLO_KEYS[status], tone: SLO_TONES[status] };
}

/** Objective violations first, then measurement warnings. */
export function runFindings(run: RunResult): readonly string[] {
  return [...(run.sloAssessment?.violations ?? []), ...run.warnings];
}

export class RunCharts {
  constructor(
    private readonly t: Translator,
    private readonly locale: string,
    private readonly date: (iso: string) => string,
  ) {}

  latency(run: RunResult): string {
    const t = this.t;
    return percentileChart(run.metrics, run.scenario.slo?.maxP95Ms, {
      title: t("chartLatencyTitle"), summary: t("chartLatencySummary", numeric(run.metrics.p95Ms)),
      tableLabel: t("chartTable"), slo: t("chartSlo"), percentile: t("chartPercentile"), latency: t("chartAverage"),
    });
  }

  statuses(run: RunResult): string {
    const t = this.t;
    const names: Readonly<Record<StatusClass, string>> = {
      "1xx": t("status1xx"), "2xx": t("status2xx"), "3xx": t("status3xx"),
      "4xx": t("status4xx"), "5xx": t("status5xx"), unknown: t("statusUnknown"),
    };
    return statusChart(run.metrics, {
      title: t("chartStatusTitle"), summary: t("chartStatusSummary"), tableLabel: t("chartTable"),
      statusClass: t("chartStatusClass"), responses: t("chartResponses"), share: t("chartShare"), names,
    }, this.locale);
  }

  trend(runs: readonly RunResult[], sloMs: number | undefined): string {
    const t = this.t;
    return trendChart(runs, sloMs, {
      title: t("chartTrendTitle"), summary: t("chartTrendSummary"), tableLabel: t("chartTable"),
      slo: t("chartSlo"), date: t("chartDate"), p95: "P95 (ms)",
    }, this.date);
  }

  comparison(baseline: RunResult, latest: RunResult): string {
    const t = this.t;
    return comparisonChart([
      { label: "P95", unit: "ms", baseline: baseline.metrics.p95Ms, latest: latest.metrics.p95Ms, higherIsBetter: false },
      { label: t("kpiThroughput"), unit: "req/s", baseline: baseline.metrics.requestsPerSecond,
        latest: latest.metrics.requestsPerSecond, higherIsBetter: true },
      { label: t("kpiErrors"), unit: "%", baseline: baseline.metrics.failedRate * 100,
        latest: latest.metrics.failedRate * 100, higherIsBetter: false },
    ], {
      title: t("comparisonTitle"), summary: t("comparisonSummary"), tableLabel: t("chartTable"),
      baseline: t("comparisonBaseline", this.date(baseline.startedAt)), latest: t("comparisonLatest"),
      change: t("comparisonChange"), better: t("deltaBetter"), worse: t("deltaWorse"),
      same: t("deltaSame"), measure: t("comparisonMeasure"),
    });
  }
}
