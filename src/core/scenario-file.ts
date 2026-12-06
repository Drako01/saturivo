/**
 * Scenario files: workloads kept in the repository as reviewable JSON
 * (`.saturivo/scenarios/*.json`). The schema in schemas/scenario.schema.json
 * describes the same keys; a test keeps both in step.
 */
import { createHash } from "node:crypto";
import { readBoundedRegularTextFile } from "./bounded-file";
import type { RequestHeader } from "./http-request";
import type { Scenario, SloDefinition } from "./types";
import { validateScenario, type TargetPolicy } from "./validation";

export const SCENARIO_FILE_VERSION = 1;
export const SCENARIO_DIRECTORY = ".saturivo/scenarios";
export const SCENARIO_SCHEMA_URL = "https://raw.githubusercontent.com/Drako01/saturivo/main/schemas/scenario.schema.json";
export const MAX_SCENARIO_FILE_BYTES = 64_000;

/** The file was read, but its content is not a valid scenario. */
export class InvalidScenarioFileError extends Error {
  constructor(message: string, readonly notJson = false) {
    super(message);
    this.name = "InvalidScenarioFileError";
  }
}

/**
 * Reads and validates one scenario file (the command line and the MCP server).
 * Read failures keep their own error; content problems are InvalidScenarioFileError.
 */
export async function readScenarioFile(file: string, defaultTarget: string, policy: TargetPolicy): Promise<Scenario> {
  const text = await readBoundedRegularTextFile(file, MAX_SCENARIO_FILE_BYTES);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new InvalidScenarioFileError("not valid JSON", true); }
  try {
    return parseScenarioFile(raw, defaultTarget, policy);
  } catch (error) {
    throw new InvalidScenarioFileError(error instanceof Error ? error.message : String(error));
  }
}

export const SCENARIO_FILE_KEYS = [
  "$schema", "version", "name", "target", "method", "model", "durationSeconds", "virtualUsers",
  "arrivalRate", "stages", "warmupSeconds", "cooldownSeconds", "maxRequests", "slo", "headers", "body",
] as const;
const SLO_KEYS = ["maxP95Ms", "maxP99Ms", "maxErrorPercent", "minThroughputRps"] as const;

type Json = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function onlyKeys(value: Json, allowed: readonly string[], where: string): void {
  const unknown = Object.keys(value).filter(key => !allowed.includes(key));
  if (unknown.length) throw new Error(where + ": unknown field " + unknown.map(key => JSON.stringify(key)).join(", "));
}

function optionalInteger(value: Json, key: string): number | undefined {
  const raw = value[key];
  if (raw === undefined) return undefined;
  if (!Number.isSafeInteger(raw)) throw new Error("\"" + key + "\" must be an integer");
  return raw as number;
}

function slug(name: string): string {
  const base = name.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-").slice(0, 60);
  return base || "scenario";
}

/** A stable scenario id from its name, so history groups runs of the same file. */
export function scenarioFileId(name: string): string {
  return "file-" + slug(name) + "-" + createHash("sha256").update(name, "utf8").digest("hex").slice(0, 8);
}

export function scenarioFileName(name: string): string { return slug(name) + ".json"; }

/**
 * Parses untrusted file content. Unknown keys are errors so a typo never
 * silently drops a limit; the target falls back to the configured one.
 */
export function parseScenarioFile(raw: unknown, defaultTarget: string, policy: TargetPolicy): Scenario {
  if (!isObject(raw)) throw new Error("A scenario file must contain a JSON object");
  onlyKeys(raw, SCENARIO_FILE_KEYS, "Scenario");
  if (raw.version !== SCENARIO_FILE_VERSION) throw new Error("\"version\" must be " + SCENARIO_FILE_VERSION);
  if (typeof raw.name !== "string" || !raw.name.trim() || raw.name.length > 80) {
    throw new Error("\"name\" must be 1–80 characters");
  }
  if (raw.target !== undefined && typeof raw.target !== "string") throw new Error("\"target\" must be a URL");
  const stages = raw.stages === undefined ? undefined : (() => {
    if (!Array.isArray(raw.stages)) throw new Error("\"stages\" must be a list");
    return raw.stages.map((stage: unknown) => {
      if (!isObject(stage)) throw new Error("Each stage must be an object");
      onlyKeys(stage, ["durationSeconds", "targetVus"], "Stage");
      return { durationSeconds: optionalInteger(stage, "durationSeconds") ?? NaN,
        targetVus: optionalInteger(stage, "targetVus") ?? NaN };
    });
  })();
  const slo = raw.slo === undefined ? undefined : (() => {
    if (!isObject(raw.slo)) throw new Error("\"slo\" must be an object");
    onlyKeys(raw.slo, SLO_KEYS, "SLO");
    const result: Record<string, number> = {};
    for (const key of SLO_KEYS) {
      const value = raw.slo[key];
      if (value === undefined) continue;
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("\"slo." + key + "\" must be a number");
      result[key] = value;
    }
    return result as SloDefinition;
  })();
  const headers = raw.headers === undefined ? undefined : (() => {
    if (!isObject(raw.headers)) throw new Error("\"headers\" must map header names to values");
    return Object.entries(raw.headers).map(([name, value]): RequestHeader => {
      if (typeof value !== "string") throw new Error("Header " + name + " must be text");
      return { name, value };
    });
  })();
  if (raw.body !== undefined && typeof raw.body !== "string") throw new Error("\"body\" must be text");
  const warmupSeconds = optionalInteger(raw, "warmupSeconds");
  const cooldownSeconds = optionalInteger(raw, "cooldownSeconds");
  const arrivalRate = optionalInteger(raw, "arrivalRate");
  const maxRequests = optionalInteger(raw, "maxRequests");
  const scenario: Scenario = {
    id: scenarioFileId(raw.name.trim()),
    name: raw.name.trim(),
    target: typeof raw.target === "string" ? raw.target : defaultTarget,
    method: (raw.method ?? "GET") as Scenario["method"],
    model: (raw.model ?? "constant-vus") as Scenario["model"],
    durationSeconds: optionalInteger(raw, "durationSeconds") ?? NaN,
    virtualUsers: optionalInteger(raw, "virtualUsers") ?? NaN,
    // Version 2 workloads carry stages and phases; plain files stay comparable with presets.
    ...(stages || warmupSeconds || cooldownSeconds ? { workloadVersion: 2 as const } : {}),
    ...(arrivalRate !== undefined ? { arrivalRate } : {}),
    ...(stages ? { stages } : {}),
    ...(warmupSeconds ? { warmupSeconds } : {}),
    ...(cooldownSeconds ? { cooldownSeconds } : {}),
    ...(maxRequests !== undefined ? { maxRequests } : {}),
    ...(slo ? { slo } : {}),
    ...(headers?.length ? { headers } : {}),
    ...(typeof raw.body === "string" ? { body: raw.body } : {}),
  };
  return validateScenario(scenario, policy);
}

/** The file form of a scenario; the configured target is omitted unless it differs. */
export function serializeScenarioFile(scenario: Scenario, configuredTarget: string): string {
  const file: Record<string, unknown> = {
    $schema: SCENARIO_SCHEMA_URL,
    version: SCENARIO_FILE_VERSION,
    name: scenario.name,
    ...(scenario.target !== configuredTarget ? { target: scenario.target } : {}),
    method: scenario.method,
    model: scenario.model,
    durationSeconds: scenario.durationSeconds,
    virtualUsers: scenario.virtualUsers,
    ...(scenario.arrivalRate !== undefined ? { arrivalRate: scenario.arrivalRate } : {}),
    ...(scenario.stages ? { stages: scenario.stages } : {}),
    ...(scenario.warmupSeconds ? { warmupSeconds: scenario.warmupSeconds } : {}),
    ...(scenario.cooldownSeconds ? { cooldownSeconds: scenario.cooldownSeconds } : {}),
    ...(scenario.maxRequests !== undefined ? { maxRequests: scenario.maxRequests } : {}),
    ...(scenario.slo ? { slo: scenario.slo } : {}),
    ...(scenario.headers?.length ? { headers: Object.fromEntries(scenario.headers.map(h => [h.name, h.value])) } : {}),
    ...(scenario.body !== undefined ? { body: scenario.body } : {}),
  };
  return JSON.stringify(file, null, 2) + "\n";
}

/** A ready-to-edit starter file for the configured target. */
export function scenarioTemplate(name: string): string {
  return JSON.stringify({
    $schema: SCENARIO_SCHEMA_URL, version: SCENARIO_FILE_VERSION, name,
    method: "GET", model: "constant-vus", durationSeconds: 10, virtualUsers: 5, maxRequests: 5000,
    slo: { maxP95Ms: 300, maxErrorPercent: 1 },
    headers: { Accept: "application/json" },
  }, null, 2) + "\n";
}
