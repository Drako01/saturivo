/**
 * A standalone HTML report of one run: no scripts, no network, readable in
 * any browser and printable. It reuses the Control Center charts and tokens.
 */
import { compareRuns } from "../core/comparison";
import { redactTargetForDisplay } from "../core/display-privacy";
import { fingerprintScenario } from "../core/fingerprint";
import type { RunResult } from "../core/types";
import { saturivoVersion } from "../core/version";
import { LOCALE_TAGS, translator, type Language, type MessageKey } from "../i18n";
import { RunCharts, runFindings, sloVerdict } from "./run-charts";
import { THEME_TOKENS } from "./control-center-style";
import { count, dateLabel, escapeHtml, numeric } from "./format";

const REPORT_STYLE = `${THEME_TOKENS}
@media (prefers-color-scheme:light) { :root { --fg:#13202B; --bg:#FFFFFF; --muted:#52616E; --line:#D5DDE3; --card:#F6F8FA; --accent:#0F7F86; --accent-2:#B05A0E; --good:#1E7F4F; --danger:#B42318; --warn:#9A6700; } }
body { max-width:980px; margin:0 auto; padding:32px 24px 48px; }
header { display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; align-items:flex-end; padding-bottom:16px; border-bottom:1px solid var(--line); }
h1 { font-size:24px; } h2 { margin:28px 0 8px; font-size:17px; }
section { margin-top:16px; padding:20px; background:var(--card); border:1px solid var(--line); border-radius:12px; break-inside:avoid; }
.meta { color:var(--muted); }
.kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:10px; margin-top:16px; }
.kpi { padding:14px; border:1px solid var(--line); border-radius:10px; }
.kpi span { display:block; color:var(--muted); font-size:.88em; } .kpi strong { font-size:22px; font-variant-numeric:tabular-nums; }
dl.facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:8px; margin:0; }
dl.facts div { padding:8px 10px; border:1px solid var(--line); border-radius:8px; } dt { color:var(--muted); font-size:.86em; } dd { margin:0; overflow-wrap:anywhere; }
ul { margin:8px 0 0; padding-left:20px; }
footer { margin-top:32px; color:var(--muted); font-size:.9em; }
details[open] summary { margin-bottom:6px; }
@media print { body { padding:0; } details { display:block; } section { border-color:#999; } }
`;

export function runReportHtml(run: RunResult, baseline: RunResult | undefined, history: readonly RunResult[], language: Language): string {
  const t = translator(language);
  const locale = LOCALE_TAGS[language];
  const text = (key: MessageKey, ...args: readonly (string | number)[]): string => escapeHtml(t(key, ...args));
  const date = (iso: string): string => dateLabel(iso, locale);
  const charts = new RunCharts(t, locale, date);
  const verdict = sloVerdict(run);
  const print = fingerprintScenario(run.scenario);
  const sameWorkload = history.filter(item => fingerprintScenario(item.scenario) === print);
  const comparison = baseline ? compareRuns(baseline, run) : undefined;
  const facts: readonly [string, string][] = [
    [t("target"), redactTargetForDisplay(run.scenario.target)], [t("fieldMethod"), run.scenario.method],
    [t("fieldModel"), run.scenario.model], [t("fieldVus"), String(run.scenario.virtualUsers)],
    [t("fieldDuration"), String(run.scenario.durationSeconds)],
    [t("fieldMaxRequests"), count(run.scenario.maxRequests, locale)],
    ...(run.scenario.headers?.length ? [[t("fieldHeaders"), run.scenario.headers.map(header => header.name).join(", ")] as [string, string]] : []),
    ...(run.scenario.bodySha256 ? [[t("fieldBody"), (run.scenario.bodyBytes ?? 0) + " B · SHA-256 " + run.scenario.bodySha256.slice(0, 16) + "…"] as [string, string]] : []),
    ["k6", run.environment.k6Version ?? "—"], [t("fingerprint"), print],
    ...(run.environment.gitSha ? [["Git", run.environment.gitSha] as [string, string]] : []),
  ];
  const findings = runFindings(run);
  return '<!doctype html><html lang="' + locale + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">' +
    '<title>Saturivo · ' + escapeHtml(run.scenario.name) + '</title><style>' + REPORT_STYLE + '</style></head><body>' +
    '<header><div><span class="eyebrow">Saturivo · ' + text("latestEyebrow") + '</span><h1>' + escapeHtml(run.scenario.name) +
    '</h1><p class="meta">' + escapeHtml(date(run.startedAt)) + '</p></div><span class="pill tone-' +
    verdict.tone + '">' + text(verdict.key) + '</span></header>' +
    '<div class="kpis"><div class="kpi"><span>' + text("kpiP95") + '</span><strong>' + numeric(run.metrics.p95Ms) + ' ms</strong></div>' +
    '<div class="kpi"><span>' + text("kpiThroughput") + '</span><strong>' + numeric(run.metrics.requestsPerSecond) + ' req/s</strong></div>' +
    '<div class="kpi"><span>' + text("kpiErrors") + '</span><strong>' + numeric(run.metrics.failedRate * 100) + ' %</strong></div>' +
    '<div class="kpi"><span>' + text("kpiRequests") + '</span><strong>' + count(run.metrics.requests, locale) + '</strong></div></div>' +
    '<h2>' + text("chartLatencyTitle") + '</h2><section>' + charts.latency(run) + '</section>' +
    (run.metrics.statusDistribution ? '<h2>' + text("chartStatusTitle") + '</h2><section>' + charts.statuses(run) + '</section>' : '') +
    (baseline && comparison ? '<h2>' + text("comparisonTitle") + '</h2><section><p class="meta">' +
      text(comparison.comparable ? "comparisonHelp" : "comparisonNotComparable") + '</p>' +
      charts.comparison(baseline, run) + '</section>' : '') +
    (sameWorkload.length >= 2 ? '<h2>' + text("chartTrendTitle") + '</h2><section>' +
      charts.trend(sameWorkload, run.scenario.slo?.maxP95Ms) + '</section>' : '') +
    '<h2>' + text("findingsTitle") + '</h2><section>' + (findings.length ? '<ul>' + findings.map(item => '<li>' +
      escapeHtml(item) + '</li>').join('') + '</ul>' : '<p class="meta">' + text("findingsNone") + '</p>') + '</section>' +
    '<h2>' + text("inspectorEyebrow") + '</h2><section><dl class="facts">' + facts.map(([label, value]) =>
      '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>').join('') + '</dl></section>' +
    '<footer><p>' + text("inspectorCaution") + '</p><p>Saturivo ' + escapeHtml(saturivoVersion()) + ' · ' + text("footerLocal") +
    '</p></footer></body></html>';
}
