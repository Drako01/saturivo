/**
 * JUnit XML for CI systems (GitHub, GitLab, Jenkins, Azure DevOps) that show
 * test reports natively. One run is one test case: a failed objective is a
 * failure, an inconclusive assessment is an error, anything else passes.
 */
import { redactTargetForDisplay } from "./display-privacy";
import type { RunResult } from "./types";

function xml(value: string): string {
  // Characters outside the XML 1.0 range are dropped rather than escaped.
  return value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function junitReport(run: RunResult): string {
  const status = run.sloAssessment?.status ?? "not-configured";
  const seconds = Math.max(0, (Date.parse(run.endedAt) - Date.parse(run.startedAt)) / 1000).toFixed(3);
  const violations = run.sloAssessment?.violations ?? [];
  const failures = status === "fail" ? 1 : 0;
  const errors = status === "inconclusive" ? 1 : 0;
  const metrics = run.metrics;
  const summary = [
    "target: " + redactTargetForDisplay(run.scenario.target),
    "method: " + run.scenario.method,
    "objective: " + status,
    "requests: " + metrics.requests,
    "p95_ms: " + metrics.p95Ms.toFixed(2),
    "p99_ms: " + metrics.p99Ms.toFixed(2),
    "throughput_rps: " + metrics.requestsPerSecond.toFixed(2),
    "error_rate_percent: " + (metrics.failedRate * 100).toFixed(2),
    ...run.warnings.map(warning => "warning: " + warning),
  ].join("\n");
  const detail = violations.join("\n") || "The result could not be assessed against the objective.";
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<testsuites name="saturivo" tests="1" failures="' + failures + '" errors="' + errors + '" time="' + seconds + '">\n' +
    '  <testsuite name="saturivo" tests="1" failures="' + failures + '" errors="' + errors + '" time="' + seconds +
    '" timestamp="' + xml(run.startedAt) + '">\n' +
    '    <testcase classname="saturivo.load" name="' + xml(run.scenario.name) + '" time="' + seconds + '">\n' +
    (failures ? '      <failure message="Service level objective not met" type="slo">' + xml(detail) + '</failure>\n' : '') +
    (errors ? '      <error message="Service level objective inconclusive" type="inconclusive">' + xml(detail) + '</error>\n' : '') +
    '      <system-out>' + xml(summary) + '</system-out>\n' +
    '    </testcase>\n  </testsuite>\n</testsuites>\n';
}
