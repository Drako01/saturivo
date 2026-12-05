import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { presetScenario } from "../src/core/presets";
import {
  parseScenarioFile, SCENARIO_FILE_KEYS, SCENARIO_SCHEMA_URL, scenarioFileId, scenarioFileName, scenarioTemplate,
  serializeScenarioFile,
} from "../src/core/scenario-file";
import { fingerprintScenario } from "../src/core/fingerprint";
import { validateScenario } from "../src/core/validation";

const TARGET = "http://127.0.0.1:8080/";
const policy = { allowRemoteTargets: false, maxVirtualUsers: 50, maxRequests: 10000 };
const writePolicy = { ...policy, allowWriteMethods: true };
const minimal = { version: 1, name: "Checkout", durationSeconds: 10, virtualUsers: 2 };

test("the JSON schema and the parser accept exactly the same keys", () => {
  const schema = JSON.parse(readFileSync("schemas/scenario.schema.json", "utf8")) as {
    $id: string; additionalProperties: boolean; properties: Record<string, { properties?: Record<string, unknown> }>;
  };
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.$id, SCENARIO_SCHEMA_URL);
  assert.deepEqual(Object.keys(schema.properties).sort(), [...SCENARIO_FILE_KEYS].sort());
  assert.deepEqual(Object.keys(schema.properties.slo?.properties ?? {}).sort(),
    ["maxErrorPercent", "maxP95Ms", "maxP99Ms", "minThroughputRps"]);
});

test("a minimal file inherits the configured target and validates like any scenario", () => {
  const scenario = parseScenarioFile(minimal, TARGET, policy);
  assert.equal(scenario.target, TARGET);
  assert.equal(scenario.method, "GET");
  assert.equal(scenario.model, "constant-vus");
  assert.equal(scenario.id, scenarioFileId("Checkout"));
  assert.equal(scenario.workloadVersion, undefined, "plain files stay comparable with presets");
});

test("unknown keys, wrong versions and wrong types are rejected instead of ignored", () => {
  assert.throws(() => parseScenarioFile([], TARGET, policy), /JSON object/);
  assert.throws(() => parseScenarioFile({ ...minimal, maxVus: 3 }, TARGET, policy), /unknown field "maxVus"/);
  assert.throws(() => parseScenarioFile({ ...minimal, version: 2 }, TARGET, policy), /"version" must be 1/);
  assert.throws(() => parseScenarioFile({ ...minimal, name: " " }, TARGET, policy), /"name"/);
  assert.throws(() => parseScenarioFile({ ...minimal, target: 3 }, TARGET, policy), /"target"/);
  assert.throws(() => parseScenarioFile({ ...minimal, durationSeconds: 10.5 }, TARGET, policy), /integer/);
  assert.throws(() => parseScenarioFile({ ...minimal, slo: { maxP95: 1 } }, TARGET, policy), /SLO: unknown field/);
  assert.throws(() => parseScenarioFile({ ...minimal, slo: { maxP95Ms: "1" } }, TARGET, policy), /slo\.maxP95Ms/);
  assert.throws(() => parseScenarioFile({ ...minimal, slo: [] }, TARGET, policy), /"slo" must be an object/);
  assert.throws(() => parseScenarioFile({ ...minimal, headers: [] }, TARGET, policy), /"headers" must map/);
  assert.throws(() => parseScenarioFile({ ...minimal, headers: { Accept: 1 } }, TARGET, policy), /must be text/);
  assert.throws(() => parseScenarioFile({ ...minimal, body: {} }, TARGET, policy), /"body" must be text/);
  assert.throws(() => parseScenarioFile({ ...minimal, stages: {} }, TARGET, policy), /"stages" must be a list/);
  assert.throws(() => parseScenarioFile({ ...minimal, stages: [1] }, TARGET, policy), /stage must be an object/);
  assert.throws(() => parseScenarioFile({ ...minimal, stages: [{ durationSeconds: 5, vus: 1 }] }, TARGET, policy), /Stage: unknown field/);
});

test("safety policy still applies to files: remote targets, write methods and limits", () => {
  assert.throws(() => parseScenarioFile({ ...minimal, target: "https://example.com/" }, TARGET, policy), /[Rr]emote targets are disabled/);
  assert.throws(() => parseScenarioFile({ ...minimal, method: "POST", body: "{}" }, TARGET, policy), /Write methods are disabled/);
  assert.throws(() => parseScenarioFile({ ...minimal, virtualUsers: 500 }, TARGET, policy));
  assert.throws(() => parseScenarioFile({ ...minimal, headers: { Authorization: "Bearer x" } }, TARGET, policy), /secret:NAME/);
});

test("a full file round-trips through serialize and parse with the same fingerprint", () => {
  const scenario = parseScenarioFile({
    ...minimal, method: "POST", model: "ramping-vus", durationSeconds: 20, virtualUsers: 10,
    stages: [{ durationSeconds: 10, targetVus: 10 }, { durationSeconds: 10, targetVus: 0 }],
    warmupSeconds: 2, cooldownSeconds: 2, maxRequests: 5000, slo: { maxP95Ms: 300, maxErrorPercent: 1 },
    headers: { Accept: "application/json", Authorization: "Bearer {{secret:API_TOKEN}}" }, body: "{\"sku\":1}",
    target: "http://localhost:9000/cart",
  }, TARGET, writePolicy);
  assert.equal(scenario.workloadVersion, 2);
  const text = serializeScenarioFile(scenario, TARGET);
  assert.match(text, /"target": "http:\/\/localhost:9000\/cart"/);
  const again = parseScenarioFile(JSON.parse(text), TARGET, writePolicy);
  assert.equal(fingerprintScenario(again), fingerprintScenario(scenario));
  assert.doesNotMatch(serializeScenarioFile(parseScenarioFile(minimal, TARGET, policy), TARGET), /"target"/,
    "the configured target is not copied into the file");
});

test("the arrival-rate preset survives a file round trip", () => {
  const preset = validateScenario(presetScenario("arrival", TARGET, { durationSeconds: 10, maxVirtualUsers: 50, sloMaxP95Ms: 0 }), policy);
  const parsed = parseScenarioFile(JSON.parse(serializeScenarioFile(preset, TARGET)), TARGET, policy);
  assert.equal(parsed.arrivalRate, preset.arrivalRate);
  assert.equal(parsed.model, "constant-arrival-rate");
});

test("names map to safe file names and stable ids; the template is a valid file", () => {
  assert.equal(scenarioFileName("Checkout · POST /cart!"), "checkout-post-cart.json");
  assert.equal(scenarioFileName("***"), "scenario.json");
  assert.equal(scenarioFileId("A"), scenarioFileId("A"));
  assert.notEqual(scenarioFileId("A"), scenarioFileId("B"));
  const template = parseScenarioFile(JSON.parse(scenarioTemplate("Starter")), TARGET, policy);
  assert.equal(template.name, "Starter");
  assert.deepEqual(template.headers, [{ name: "Accept", value: "application/json" }]);
});
