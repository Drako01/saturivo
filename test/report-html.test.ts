import { test } from "node:test";
import { strict as assert } from "node:assert";
import { runReportHtml } from "../src/ui/report-html";
import { runFixture } from "./support/fixtures";

test("the standalone report is static, private and self-contained", () => {
  const run = runFixture(1, { warnings: ["<b>small</b>"], sloAssessment: { status: "fail", violations: ["P95 too high"] } },
    { target: "http://127.0.0.1:8080/?token=SECRET", name: "<Checkout>" });
  const html = runReportHtml(run, undefined, [run], "en");
  assert.match(html, /^<!doctype html><html lang="en-US">/);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"/);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /SECRET/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1|www\.w3\.org)/, "no remote resources");
  assert.match(html, /&lt;Checkout&gt;/);
  assert.match(html, /&lt;b&gt;small&lt;\/b&gt;/);
  assert(html.includes('class="pill tone-critical">Objective missed</span>'));
  assert.match(html, /<li>P95 too high<\/li>/);
});

test("a baseline adds the comparison and the trend; headers and body show only names and digest", () => {
  const scenario = { method: "POST" as const, headers: [{ name: "Authorization", value: "Bearer {{secret:TOKEN}}" }],
    bodySha256: "a".repeat(64), bodyBytes: 12 };
  const baseline = runFixture(0, {}, scenario);
  const run = runFixture(1, {}, scenario);
  const html = runReportHtml(run, baseline, [run, baseline], "es");
  assert.match(html, /<html lang="es-AR">/);
  assert.match(html, /<polyline class="series"/);
  assert.match(html, /class="multiples"/);
  assert.match(html, /<dd>Authorization<\/dd>/);
  assert.doesNotMatch(html, /Bearer|secret:TOKEN/);
  assert.match(html, /12 B · SHA-256 aaaaaaaaaaaaaaaa…/);
});
