/** Escaping and number/date formatting shared by every rendered surface. */
export const escapeHtml = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const numeric = (value: number | undefined, decimals = 2): string =>
  value !== undefined && Number.isFinite(value) ? value.toFixed(decimals) : "—";

export function count(value: number | undefined, locale: string): string {
  return value !== undefined && Number.isFinite(value) ? new Intl.NumberFormat(locale).format(value) : "—";
}

export function dateLabel(raw: string, locale: string): string {
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** Relative change in percent, or undefined when the baseline cannot anchor it. */
export function percentChange(baseline: number, latest: number): number | undefined {
  if (!Number.isFinite(baseline) || !Number.isFinite(latest) || baseline === 0) return undefined;
  return (latest - baseline) / baseline * 100;
}
