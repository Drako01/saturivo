import type { RunResult, Scenario } from "../../src/core/types";
import type { ControlFacts } from "../../src/ui/control-center-model";
import type { DashboardState } from "../../src/ui/html";

export function scenarioFixture(overrides: Partial<Scenario> = {}): Scenario {
  return { id: "smoke", name: "Smoke", target: "http://127.0.0.1:8080/", method: "GET",
    model: "constant-vus", durationSeconds: 10, virtualUsers: 1, ...overrides };
}

/** A valid stored run; ids are derived from the index so lists stay unique. */
export function runFixture(index = 0, overrides: Partial<RunResult> = {}, scenario: Partial<Scenario> = {}): RunResult {
  const minute = String(10 + index).padStart(2, "0");
  return {
    schemaVersion: 2, id: "11111111-1111-4111-8111-1111111111" + String(index).padStart(2, "0"), engine: "k6",
    startedAt: "2026-11-07T10:" + minute + ":00Z", endedAt: "2026-11-07T10:" + minute + ":10Z",
    scenario: scenarioFixture(scenario),
    metrics: { requests: 120, requestsPerSecond: 12 + index, failedRate: 0, avgMs: 15, p50Ms: 12,
      p95Ms: 25 + index, p99Ms: 29 + index, droppedIterations: 0,
      statusDistribution: { "1xx": 0, "2xx": 118, "3xx": 0, "4xx": 2, "5xx": 0, unknown: 0 } },
    environment: { platform: "linux", arch: "x64", node: "v22", cpuCount: 4 },
    warnings: [],
    ...overrides,
  };
}

export function factsFixture(overrides: Partial<ControlFacts> = {}): ControlFacts {
  return { trusted: true, busy: false, k6: "available", targetValid: true, runs: 0, comparable: false,
    raceFindings: false, sloConfigured: false, targetLoopback: true, ...overrides };
}

export function stateFixture(overrides: Partial<DashboardState> = {}): DashboardState {
  const history = overrides.history ?? [];
  return {
    language: "en", languageChoice: "auto", target: "http://127.0.0.1:8080/",
    facts: factsFixture({ runs: history.length }), history, secretNames: [],
    allowRemoteTargets: false, allowWriteMethods: false, durationSeconds: 10, maxVirtualUsers: 100,
    maxRequests: 10000, sloMaxP95Ms: 0,
    ...(history[0] ? { latest: history[0] } : {}),
    ...overrides,
  };
}
