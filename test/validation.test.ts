import { test } from "node:test";
import { strict as assert } from "node:assert";
import { assertAllowedTarget, isLoopbackHost, validateScenario } from "../src/core/validation";
import type { Scenario } from "../src/core/types";

const policy = { allowRemoteTargets: false, maxVirtualUsers: 30 };
const scenario: Scenario = {
  id: "test", name: "Test", target: "http://127.0.0.1:8080/",
  method: "GET", model: "constant-vus", durationSeconds: 10, virtualUsers: 5,
};
test("loopback parsing", () => {
  for (const host of ["localhost", "LOCALHOST.", "127.0.0.1", "127.1.2.3", "[::1]"]) {
    assert.equal(isLoopbackHost(host), true);
  }
  for (const host of ["example.com", "10.0.0.1", "169.254.169.254", "0.0.0.0"]) {
    assert.equal(isLoopbackHost(host), false);
  }
});
test("safe target defaults", () => {
  assert.equal(assertAllowedTarget(scenario.target, policy).hostname, "127.0.0.1");
  assert.throws(() => assertAllowedTarget("https://example.com", policy), /Remote targets/);
  assert.throws(() => assertAllowedTarget("file:///etc/passwd", policy), /Only http/);
  assert.throws(() => assertAllowedTarget("http://user:pass@localhost", policy), /Credentials/);
  assert.throws(() => assertAllowedTarget("http://localhost/#foo", policy), /fragments/);
});
test("strict bounded workloads", () => {
  assert.equal(validateScenario(scenario, policy).virtualUsers, 5);
  assert.equal(validateScenario(scenario, policy).maxRequests, 10000);
  assert.throws(() => validateScenario({ ...scenario, maxRequests: 100001 }, policy), /Maximum requests/);
  assert.throws(() => validateScenario({ ...scenario, maxRequests: 500 },
    { ...policy, maxRequests: 200 }), /request budget/);
  assert.throws(() => validateScenario({ ...scenario, virtualUsers: 31 }, policy), /ceiling/);
  assert.throws(() => validateScenario({ ...scenario, durationSeconds: 1000 }, policy), /Duration/);
  assert.throws(() => validateScenario({ ...scenario, method: "POST" }, policy), /Write methods are disabled/);
  assert.equal(validateScenario({ ...scenario, method: "POST", body: "{}" }, { ...policy, allowWriteMethods: true }).method, "POST");
  assert.throws(() => validateScenario({ ...scenario, method: "GET", body: "{}" }, policy), /cannot carry a body/);
  assert.throws(() => validateScenario({ ...scenario, model: "constant-arrival-rate", arrivalRate: 501 }, policy), /rate/);
  assert.equal(validateScenario({ ...scenario, model: "constant-arrival-rate", arrivalRate: 25 }, policy).arrivalRate, 25);
});

test("v2 ramp stages are strictly bounded and consistent", () => {
  const ramp: Scenario = {
    ...scenario, model: "ramping-vus", workloadVersion: 2,
    durationSeconds: 20, virtualUsers: 5,
    stages: [{ durationSeconds: 5, targetVus: 2 }, { durationSeconds: 10, targetVus: 5 },
      { durationSeconds: 5, targetVus: 0 }],
  };
  assert.equal(validateScenario(ramp, policy).stages?.length, 3);
  assert.throws(() => validateScenario({ ...ramp, durationSeconds: 25 }, policy), /sum to scenario/);
  assert.throws(() => validateScenario({ ...ramp, stages: [{ durationSeconds: 5, targetVus: 100 }] }, policy),
    /2–8 stages/);
  const { workloadVersion: _ignoredVersion, ...rampWithoutVersion } = ramp;
  assert.throws(() => validateScenario(rampWithoutVersion, policy), /version 2/);
  assert.throws(() => validateScenario({ ...scenario, stages: [
    { durationSeconds: 5, targetVus: 2 }, { durationSeconds: 5, targetVus: 0 },
  ] }, policy), /ramping-vus model/);
});

test("adversarial target authority, credentials, private address and DNS lookalikes", () => {
  for (const raw of [
    "http://localhost.evil.example/", "http://127.0.0.1.evil.example/",
    "http://169.254.169.254/latest/meta-data/", "http://192.168.1.1/",
    "http://10.0.0.10/", "http://[fe80::1]/", "http://[::ffff:169.254.169.254]/",
    "http://127.0.0.1@evil.example/", "gopher://127.0.0.1/",
  ]) assert.throws(() => assertAllowedTarget(raw, policy));
  assert.equal(assertAllowedTarget("http://[::1]:8080/", policy).hostname, "[::1]");
  // Remote URLs are never allowed without both opt-in AND the UI's modal consent.
  assert.equal(assertAllowedTarget("https://example.com/health",
    {...policy, allowRemoteTargets: true}).hostname, "example.com");
});

test("warm-up and cool-down require a bounded v2 measurement window", () => {
  const phased: Scenario = { ...scenario, workloadVersion: 2, warmupSeconds: 2,
    cooldownSeconds: 2 };
  assert.equal(validateScenario(phased, policy).warmupSeconds, 2);
  for (const invalid of [
    { ...phased, warmupSeconds: 5, cooldownSeconds: 1 },
    { ...phased, warmupSeconds: 31 },
    { ...phased, warmupSeconds: -1 },
    { ...scenario, warmupSeconds: 2, cooldownSeconds: 2 },
  ]) assert.throws(() => validateScenario(invalid, policy));
});
