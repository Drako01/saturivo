import { test } from "node:test";
import { strict as assert } from "node:assert";
import { presetScenario } from "../src/core/presets";
import { validateScenario } from "../src/core/validation";

const TARGET = "http://127.0.0.1:8080/";

test("every preset is a valid scenario within the configured limits", () => {
  for (const max of [1, 5, 100]) {
    for (const preset of ["smoke", "stress", "arrival", "ramp"] as const) {
      const scenario = presetScenario(preset, TARGET, { durationSeconds: 10, maxVirtualUsers: max, sloMaxP95Ms: 0 });
      assert.doesNotThrow(() => validateScenario(scenario, { allowRemoteTargets: false, maxVirtualUsers: max }), preset + "@" + max);
      assert(scenario.virtualUsers <= max, preset);
      assert.equal(scenario.method, "GET");
    }
  }
});

test("a configured P95 objective is attached; zero means no objective", () => {
  assert.deepEqual(presetScenario("smoke", TARGET, { durationSeconds: 10, maxVirtualUsers: 5, sloMaxP95Ms: 250 }).slo, { maxP95Ms: 250 });
  assert.equal(presetScenario("smoke", TARGET, { durationSeconds: 10, maxVirtualUsers: 5, sloMaxP95Ms: 0 }).slo, undefined);
});
