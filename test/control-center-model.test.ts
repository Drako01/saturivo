import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { CONTROL_ACTION_IDS, CONTROL_ACTIONS, isControlAction, nextStep, STAGES, unavailable } from "../src/ui/control-center-model";
import { factsFixture } from "./support/fixtures";

test("every Control Center action is a contributed command", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { contributes: { commands: { command: string }[] } };
  const contributed = new Set(manifest.contributes.commands.map(item => item.command));
  for (const command of Object.values(CONTROL_ACTIONS)) assert(contributed.has(command), command);
  assert.equal(isControlAction("runSmoke"), true);
  assert.equal(isControlAction("constructor"), false);
  assert.equal(isControlAction("saturivo.runSmoke"), false);
});

test("Cancel exists only while busy; help and settings never lock", () => {
  assert.equal(unavailable("cancel", factsFixture()), "busy");
  assert.equal(unavailable("cancel", factsFixture({ busy: true })), undefined);
  const worst = factsFixture({ busy: true, trusted: false, targetValid: false });
  for (const action of ["openSettings", "openWalkthrough", "showLog"] as const) assert.equal(unavailable(action, worst), undefined);
  for (const action of CONTROL_ACTION_IDS.filter(id => !["cancel", "openSettings", "openWalkthrough", "showLog"].includes(id))) {
    assert.equal(unavailable(action, factsFixture({ busy: true })), "busy", action);
  }
});

test("restricted mode allows only actions that read local state or edit settings", () => {
  const restricted = factsFixture({ trusted: false, runs: 2 });
  for (const action of ["runSmoke", "runScenarioFile", "goRace", "captureGoProfile", "newScenarioFile"] as const) {
    assert.equal(unavailable(action, restricted), "restricted", action);
  }
  for (const action of ["compare", "exportHtml", "configureTarget", "manageSecrets"] as const) {
    assert.equal(unavailable(action, restricted), undefined, action);
  }
});

test("specific requirements explain themselves", () => {
  assert.equal(unavailable("runSmoke", factsFixture({ targetValid: false })), "invalidTarget");
  assert.equal(unavailable("compare", factsFixture({ runs: 1 })), "needsTwoRuns");
  assert.equal(unavailable("exportHtml", factsFixture()), "noRuns");
  assert.equal(unavailable("exportSarif", factsFixture()), "noRaceFindings");
  assert.equal(unavailable("capacityPilot", factsFixture()), "needsSlo");
  assert.equal(unavailable("capacityPilot", factsFixture({ sloConfigured: true, targetLoopback: false })), "needsLoopback");
  assert.equal(unavailable("correlateGo", factsFixture({ targetLoopback: false })), "needsLoopback");
  assert.equal(unavailable("capacityPilot", factsFixture({ sloConfigured: true })), undefined);
});

test("the next step walks the stages in order with a single primary action", () => {
  const cases = [
    [factsFixture({ trusted: false }), "restricted", 0],
    [factsFixture({ targetValid: false }), "fixTarget", 0],
    [factsFixture({ k6: "missing" }), "installK6", 1],
    [factsFixture({ k6: "unknown" }), "checkSetup", 1],
    [factsFixture(), "firstRun", 2],
    [factsFixture({ busy: true }), "running", 2],
    [factsFixture({ runs: 1 }), "repeat", 3],
    [factsFixture({ runs: 2, comparable: true }), "compare", 3],
  ] as const;
  for (const [facts, id, stage] of cases) {
    const step = nextStep(facts);
    assert.equal(step.id, id);
    assert.equal(step.stage, stage, id);
    if (step.primary) assert.equal(unavailable(step.primary, facts), undefined, id + " recommends an available action");
    for (const action of step.secondary) assert(!step.primary || action !== step.primary, id);
  }
  assert.equal(nextStep(factsFixture({ busy: true })).primary, undefined, "the live card owns Cancel");
  assert.equal(nextStep(factsFixture({ runs: 2, comparable: true })).done, STAGES.length);
});
