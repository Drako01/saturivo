/**
 * Pure SVG charts shared by the Control Center and the standalone HTML report.
 * Every chart: one value axis, thin marks, a <title> tooltip per mark, a
 * text alternative and an exact-values table. Text never wears a series color.
 */
import type { Metrics, RunResult } from "../core/types";
import { escapeHtml } from "./format";

export interface ChartText {
  readonly title: string;
  /** Accessible summary of what the chart shows. */
  readonly summary: string;
  readonly tableLabel: string;
}

const round = (value: number): string => (Math.round(value * 10) / 10).toString();
const fixed = (value: number, decimals = 2): string =>
  Number.isFinite(value) ? value.toFixed(decimals) : "—";

/** A "nice" axis ceiling so gridlines land on round numbers. */
export function niceCeiling(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find(candidate => candidate * magnitude >= max) ?? 10;
  return step * magnitude;
}

function table(caption: string, head: readonly string[], rows: readonly (readonly string[])[]): string {
  return '<details class="chart-data"><summary>' + escapeHtml(caption) + '</summary>' +
    '<div class="table-wrap"><table><thead><tr>' +
    head.map((cell, index) => '<th scope="col"' + (index ? ' class="num"' : '') + '>' +
      escapeHtml(cell) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map((cell, index) => index === 0
      ? '<th scope="row">' + escapeHtml(cell) + '</th>'
      : '<td class="num">' + escapeHtml(cell) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div></details>';
}

export interface PercentileLabels extends ChartText {
  readonly slo: string;
  readonly percentile: string;
  readonly latency: string;
}

/** Latency percentiles as horizontal bars on one millisecond axis. */
export function percentileChart(metrics: Metrics, sloMs: number | undefined, text: PercentileLabels): string {
  const rows: readonly [string, number][] = [
    ["P50", metrics.p50Ms], ["avg", metrics.avgMs], ["P95", metrics.p95Ms], ["P99", metrics.p99Ms],
  ];
  const finite = rows.filter(([, value]) => Number.isFinite(value) && value >= 0);
  if (!finite.length) return "";
  const ceiling = niceCeiling(Math.max(...finite.map(([, value]) => value), sloMs ?? 0));
  const left = 52, width = 520, rowHeight = 30, top = 8;
  const x = (value: number): number => left + (Math.max(0, value) / ceiling) * width;
  const height = top + finite.length * rowHeight + 26;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(fraction => fraction * ceiling);
  const bars = finite.map(([label, value], index) => {
    const y = top + index * rowHeight + 7;
    const end = x(value);
    const emphasis = label === "P95" ? " emphasis" : "";
    return '<g class="mark"><title>' + escapeHtml(label) + ': ' + fixed(value) + ' ms</title>' +
      '<text class="axis-label" x="' + (left - 10) + '" y="' + (y + 11) + '" text-anchor="end">' +
      escapeHtml(label === "avg" ? text.latency : label) + '</text>' +
      '<rect class="hit" x="' + left + '" y="' + (y - 5) + '" width="' + width + '" height="' + (rowHeight - 2) + '"/>' +
      '<rect class="bar' + emphasis + '" x="' + left + '" y="' + y + '" width="' + round(Math.max(2, end - left)) +
      '" height="16" rx="4"/>' +
      '<text class="value-label" x="' + round(Math.min(end + 8, left + width - 4)) + '" y="' + (y + 12) + '"' +
      (end + 8 > left + width - 60 ? ' text-anchor="end" dx="-12"' : '') + '>' + fixed(value) + ' ms</text></g>';
  }).join('');
  const grid = ticks.map(tick => '<line class="gridline" x1="' + round(x(tick)) + '" x2="' + round(x(tick)) +
    '" y1="' + top + '" y2="' + (height - 22) + '"/><text class="tick" x="' + round(x(tick)) + '" y="' + (height - 6) +
    '" text-anchor="middle">' + round(tick) + '</text>').join('');
  const slo = sloMs && sloMs > 0 ? '<g class="reference"><title>' + escapeHtml(text.slo) + ': ' + sloMs + ' ms</title>' +
    '<line x1="' + round(x(sloMs)) + '" x2="' + round(x(sloMs)) + '" y1="' + (top - 4) + '" y2="' + (height - 22) + '"/>' +
    '<text x="' + round(x(sloMs)) + '" y="' + (top + 2) + '" dx="4">' + escapeHtml(text.slo) + '</text></g>' : '';
  return '<figure class="chart"><svg viewBox="0 0 600 ' + height + '" role="img" aria-label="' +
    escapeHtml(text.summary) + '">' + grid + bars + slo + '</svg>' +
    table(text.tableLabel, [text.percentile, "ms"], finite.map(([label, value]) =>
      [label === "avg" ? text.latency : label, fixed(value)])) + '</figure>';
}

export type StatusClass = "2xx" | "3xx" | "4xx" | "5xx" | "1xx" | "unknown";
const STATUS_ORDER: readonly StatusClass[] = ["2xx", "3xx", "1xx", "4xx", "5xx", "unknown"];

export interface StatusLabels extends ChartText {
  readonly statusClass: string;
  readonly responses: string;
  readonly share: string;
  readonly names: Readonly<Record<StatusClass, string>>;
}

/** HTTP status classes as one stacked bar; legend carries name, count and share. */
export function statusChart(metrics: Metrics, text: StatusLabels, locale: string): string {
  const distribution = metrics.statusDistribution;
  if (!distribution) return "";
  const entries = STATUS_ORDER.map(key => [key, distribution[key] ?? 0] as const).filter(([, value]) => value > 0);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  if (!total) return "";
  const number = new Intl.NumberFormat(locale);
  const width = 580, gap = 2;
  let cursor = 10;
  const usable = width - gap * Math.max(0, entries.length - 1);
  const segments = entries.map(([key, value]) => {
    const size = Math.max(3, (value / total) * usable);
    const segment = '<rect class="status-fill status-' + key + '" x="' + round(cursor) + '" y="6" width="' +
      round(size) + '" height="20" rx="4"><title>' + escapeHtml(text.names[key]) + ': ' +
      number.format(value) + ' (' + fixed(value / total * 100, 1) + '%)</title></rect>';
    cursor += size + gap;
    return segment;
  }).join('');
  const legend = '<ul class="legend">' + entries.map(([key, value]) =>
    '<li><span class="swatch status-' + key + '" aria-hidden="true"></span><span>' +
    escapeHtml(text.names[key]) + '</span><strong>' + number.format(value) + '</strong><small>' +
    fixed(value / total * 100, 1) + '%</small></li>').join('') + '</ul>';
  return '<figure class="chart"><svg viewBox="0 0 600 32" role="img" aria-label="' + escapeHtml(text.summary) +
    '">' + segments + '</svg>' + legend +
    table(text.tableLabel, [text.statusClass, text.responses, text.share], entries.map(([key, value]) =>
      [text.names[key], number.format(value), fixed(value / total * 100, 1) + '%'])) + '</figure>';
}

export interface TrendLabels extends ChartText {
  readonly slo: string;
  readonly date: string;
  readonly p95: string;
}

/** P95 across recent runs in chronological order, with the SLO as a reference line. */
export function trendChart(
  runs: readonly RunResult[], sloMs: number | undefined, text: TrendLabels,
  dateLabel: (iso: string) => string
): string {
  const data = runs.slice(0, 12).reverse().filter(run => Number.isFinite(run.metrics.p95Ms));
  if (data.length < 2) return "";
  const ceiling = niceCeiling(Math.max(...data.map(run => run.metrics.p95Ms), sloMs ?? 0));
  const left = 48, right = 584, top = 12, bottom = 150;
  const x = (index: number): number => left + (right - left) * index / (data.length - 1);
  const y = (value: number): number => bottom - (Math.max(0, value) / ceiling) * (bottom - top);
  const ticks = [0, 0.5, 1].map(fraction => fraction * ceiling);
  const grid = ticks.map(tick => '<line class="gridline" x1="' + left + '" x2="' + right + '" y1="' + round(y(tick)) +
    '" y2="' + round(y(tick)) + '"/><text class="tick" x="' + (left - 8) + '" y="' + round(y(tick) + 4) +
    '" text-anchor="end">' + round(tick) + '</text>').join('');
  const line = '<polyline class="series" points="' + data.map((run, index) =>
    round(x(index)) + ',' + round(y(run.metrics.p95Ms))).join(' ') + '"/>';
  const points = data.map((run, index) => '<g class="mark"><title>' + escapeHtml(dateLabel(run.startedAt)) +
    ' · ' + escapeHtml(run.scenario.name) + ': P95 ' + fixed(run.metrics.p95Ms) + ' ms</title>' +
    '<circle class="hit" cx="' + round(x(index)) + '" cy="' + round(y(run.metrics.p95Ms)) + '" r="12"/>' +
    '<circle class="point" cx="' + round(x(index)) + '" cy="' + round(y(run.metrics.p95Ms)) + '" r="4.5"/></g>').join('');
  const last = data[data.length - 1]!;
  const label = '<text class="value-label" x="' + round(x(data.length - 1)) + '" y="' +
    round(y(last.metrics.p95Ms) - 12) + '" text-anchor="end">' + fixed(last.metrics.p95Ms) + ' ms</text>';
  const slo = sloMs && sloMs > 0 ? '<g class="reference"><title>' + escapeHtml(text.slo) + ': ' + sloMs +
    ' ms</title><line x1="' + left + '" x2="' + right + '" y1="' + round(y(sloMs)) + '" y2="' + round(y(sloMs)) +
    '"/><text x="' + right + '" y="' + round(y(sloMs) - 5) + '" text-anchor="end">' + escapeHtml(text.slo) +
    '</text></g>' : '';
  return '<figure class="chart"><svg viewBox="0 0 600 160" role="img" aria-label="' + escapeHtml(text.summary) +
    '">' + grid + slo + line + points + label + '</svg>' +
    table(text.tableLabel, [text.date, text.p95], data.map(run =>
      [dateLabel(run.startedAt), fixed(run.metrics.p95Ms)])) + '</figure>';
}

export interface ComparisonMeasure {
  readonly label: string;
  readonly unit: string;
  readonly baseline: number;
  readonly latest: number;
  /** Whether a higher value is better (throughput) or worse (latency, errors). */
  readonly higherIsBetter: boolean;
}

export interface ComparisonLabels extends ChartText {
  readonly baseline: string;
  readonly latest: string;
  readonly change: string;
  readonly better: string;
  readonly worse: string;
  readonly same: string;
  readonly measure: string;
}

/** Small multiples: each measure keeps its own scale, so there is never a second axis. */
export function comparisonChart(measures: readonly ComparisonMeasure[], text: ComparisonLabels): string {
  const panels = measures.map(measure => {
    const ceiling = niceCeiling(Math.max(measure.baseline, measure.latest));
    const bar = (value: number, kind: "baseline" | "latest", y: number, label: string): string =>
      '<g class="mark"><title>' + escapeHtml(label) + ': ' + fixed(value) + ' ' + escapeHtml(measure.unit) +
      '</title><rect class="bar ' + kind + '" x="0" y="' + y + '" width="' +
      round(Math.max(2, value / ceiling * 200)) + '" height="14" rx="4"/></g>';
    const delta = measure.baseline === 0 ? 0 : (measure.latest - measure.baseline) / measure.baseline * 100;
    const direction = Math.abs(delta) < 0.5 ? "same" :
      (delta > 0) === measure.higherIsBetter ? "better" : "worse";
    const arrow = direction === "same" ? "＝" : delta > 0 ? "▲" : "▼";
    return '<div class="multiple"><div class="multiple-head"><span>' + escapeHtml(measure.label) +
      '</span><span class="delta delta-' + direction + '">' + arrow + ' ' + fixed(Math.abs(delta), 1) + '% · ' +
      escapeHtml(text[direction]) + '</span></div><svg viewBox="0 0 200 36" preserveAspectRatio="none" role="img" aria-label="' +
      escapeHtml(measure.label + ': ' + text.baseline + ' ' + fixed(measure.baseline) + ', ' + text.latest + ' ' +
        fixed(measure.latest) + ' ' + measure.unit) + '">' +
      bar(measure.baseline, "baseline", 2, text.baseline) + bar(measure.latest, "latest", 20, text.latest) +
      '</svg><div class="multiple-values"><span>' + fixed(measure.baseline) + '</span><strong>' +
      fixed(measure.latest) + ' ' + escapeHtml(measure.unit) + '</strong></div></div>';
  }).join('');
  const legend = '<ul class="legend compact"><li><span class="swatch baseline" aria-hidden="true"></span>' +
    escapeHtml(text.baseline) + '</li><li><span class="swatch latest" aria-hidden="true"></span>' +
    escapeHtml(text.latest) + '</li></ul>';
  return '<figure class="chart" aria-label="' + escapeHtml(text.summary) + '">' + legend +
    '<div class="multiples">' + panels + '</div>' +
    table(text.tableLabel, [text.measure, text.baseline, text.latest, text.change], measures.map(measure => [
      measure.label + ' (' + measure.unit + ')', fixed(measure.baseline), fixed(measure.latest),
      measure.baseline === 0 ? "—" : fixed((measure.latest - measure.baseline) / measure.baseline * 100, 1) + '%',
    ])) + '</figure>';
}
