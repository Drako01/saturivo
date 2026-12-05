/** Built-in workloads offered as one-click tests; limits come from the user's settings. */
import type { Scenario } from "./types";

export const PRESETS = ["smoke", "stress", "arrival", "ramp"] as const;
export type Preset = (typeof PRESETS)[number];

/** Built-in workloads, capped by the user's ceiling on virtual users. */
export function presetScenario(preset: Preset, target: string, limits: {
  readonly durationSeconds: number; readonly maxVirtualUsers: number; readonly sloMaxP95Ms: number;
}): Scenario {
  const max = limits.maxVirtualUsers;
  const common = { target, method: "GET" as const, durationSeconds: limits.durationSeconds,
    ...(limits.sloMaxP95Ms > 0 ? { slo: { maxP95Ms: limits.sloMaxP95Ms } } : {}) };
  switch (preset) {
    case "smoke":
      return { ...common, id: "smoke", name: "Smoke", model: "constant-vus", virtualUsers: 1 };
    case "stress":
      return { ...common, id: "stress", name: "Bounded stress", model: "constant-vus", virtualUsers: Math.min(20, max) };
    case "ramp":
      return { ...common, id: "ramp", name: "Ramp · 5/10/5 seconds", workloadVersion: 2, model: "ramping-vus",
        durationSeconds: 20, virtualUsers: Math.min(10, max), stages: [
          { durationSeconds: 5, targetVus: Math.min(2, max) },
          { durationSeconds: 10, targetVus: Math.min(10, max) },
          { durationSeconds: 5, targetVus: 0 },
        ] };
    case "arrival":
      return { ...common, id: "arrival", name: "Arrival-rate", model: "constant-arrival-rate",
        virtualUsers: Math.min(20, max), arrivalRate: 25 };
  }
}
