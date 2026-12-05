import { test } from "node:test";
import { strict as assert } from "node:assert";
import { junitReport } from "../src/core/junit";
import { runFixture } from "./support/fixtures";

test("a passing or unassessed run is a passing test case with its metrics", () => {
  const xml = junitReport(runFixture(0, { sloAssessment: { status: "pass", violations: [] } }));
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<testsuites name="saturivo" tests="1" failures="0" errors="0" time="10\.000">/);
  assert.match(xml, /<testcase classname="saturivo\.load" name="Smoke" time="10\.000">/);
  assert.doesNotMatch(xml, /<failure|<error/);
  assert.match(xml, /p95_ms: 25\.00/);
  assert.doesNotMatch(junitReport(runFixture(0)), /<failure|<error/);
});

test("a failed objective is a failure and an inconclusive one is an error", () => {
  const failed = junitReport(runFixture(0, { sloAssessment: { status: "fail", violations: ["P95 25.00 ms exceeds 20 ms"] } }));
  assert.match(failed, /failures="1" errors="0"/);
  assert.match(failed, /<failure message="Service level objective not met" type="slo">P95 25\.00 ms exceeds 20 ms<\/failure>/);
  const unsure = junitReport(runFixture(0, { sloAssessment: { status: "inconclusive", violations: [] } }));
  assert.match(unsure, /failures="0" errors="1"/);
  assert.match(unsure, /<error [^>]*>The result could not be assessed/);
});

test("names, warnings and targets are escaped, invalid XML characters dropped, queries masked", () => {
  const xml = junitReport(runFixture(0, { warnings: ["a < b & \u0001c"] },
    { name: "<x \"q\">", target: "http://127.0.0.1:8080/?token=SECRET" }));
  assert.match(xml, /name="&lt;x &quot;q&quot;&gt;"/);
  assert.match(xml, /warning: a &lt; b &amp; c/);
  assert.doesNotMatch(xml, /SECRET/);
});
