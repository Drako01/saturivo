import { test } from "node:test";
import { strict as assert } from "node:assert";
import { fingerprintScenario } from "../src/core/fingerprint";
import { isStoredRun } from "../src/core/history";
import { BODY_ENV, evidenceScenario, HEADER_ENV_PREFIX, renderK6Script, requestEnvironment } from "../src/core/k6";
import { MissingSecretError } from "../src/core/http-request";
import { runFixture, scenarioFixture } from "./support/fixtures";

const write = scenarioFixture({ method: "POST",
  headers: [{ name: "Content-Type", value: "application/json" }, { name: "Authorization", value: "Bearer {{secret:TOKEN}}" }],
  body: "{\"token\":\"{{secret:TOKEN}}\"}" });

test("header values and the body reach k6 only through its environment", () => {
  const script = renderK6Script(write, "summary.json");
  assert.doesNotMatch(script, /application\/json|Bearer|\{\{secret|token/);
  assert.match(script, new RegExp('headers\\["Authorization"\\] = __ENV\\.' + HEADER_ENV_PREFIX + "1;"));
  assert.match(script, new RegExp('http\\.request\\("POST", [^,]+, __ENV\\.' + BODY_ENV));
  assert.match(renderK6Script(scenarioFixture(), "summary.json"), /http\.request\("GET", [^,]+, null/);
});

test("the run environment resolves secrets and fails closed when one is missing", () => {
  assert.deepEqual(requestEnvironment(write, new Map([["TOKEN", "s3cr3t"]])), {
    [HEADER_ENV_PREFIX + "0"]: "application/json",
    [HEADER_ENV_PREFIX + "1"]: "Bearer s3cr3t",
    [BODY_ENV]: "{\"token\":\"s3cr3t\"}",
  });
  assert.deepEqual(requestEnvironment(scenarioFixture()), {});
  assert.throws(() => requestEnvironment(write), MissingSecretError);
});

test("stored evidence keeps the body digest, never the body or a resolved secret", () => {
  const stored = evidenceScenario(write);
  assert.equal(stored.body, undefined);
  assert.equal(stored.bodyBytes, Buffer.byteLength(write.body ?? ""));
  assert.match(stored.bodySha256 ?? "", /^[a-f0-9]{64}$/);
  const plain = scenarioFixture();
  assert.equal(evidenceScenario(plain), plain, "GET runs are stored unchanged");
  assert.equal(isStoredRun(runFixture(0, {}, stored)), true);
});

test("history rejects stored bodies, inline credentials and digests on read methods", () => {
  assert.equal(isStoredRun(runFixture(0, {}, write)), false, "a raw body is never accepted from disk");
  assert.equal(isStoredRun(runFixture(0, {}, { headers: [{ name: "Authorization", value: "Bearer abc" }] })), false);
  assert.equal(isStoredRun(runFixture(0, {}, { bodySha256: "a".repeat(64), bodyBytes: 2 })), false);
  assert.equal(isStoredRun(runFixture(0, {}, { method: "PATCH", bodySha256: "nothex", bodyBytes: 2 })), false);
  assert.equal(isStoredRun(runFixture(0, {}, { method: "DELETE" })), true);
});

test("request identity changes the fingerprint only when present, and the body counts by digest", () => {
  const plain = scenarioFixture();
  assert.equal(fingerprintScenario(plain), fingerprintScenario({ ...plain, headers: [] }),
    "GET workloads keep the fingerprint they had before headers existed");
  assert.notEqual(fingerprintScenario(write), fingerprintScenario({ ...write, body: "{}" }));
  assert.equal(fingerprintScenario(write), fingerprintScenario(evidenceScenario(write)), "live and stored runs compare");
  assert.equal(fingerprintScenario({ ...write, headers: [...(write.headers ?? [])].reverse() }), fingerprintScenario(write),
    "header order is not identity");
});
