/**
 * What the Control Center offers at each moment and what it recommends next.
 * It mirrors the guards of the commands so the page can explain an
 * unavailable action before a click; the commands still enforce every rule.
 */

/** Page action → VS Code command. The only actions the webview can request. */
export const CONTROL_ACTIONS = {
  configureTarget: "saturivo.configureTarget",
  checkSetup: "saturivo.checkSetup",
  configureSlo: "saturivo.configureSlo",
  runSmoke: "saturivo.runSmoke",
  runStress: "saturivo.runStress",
  runArrival: "saturivo.runArrival",
  runRamp: "saturivo.runRamp",
  runScenarioFile: "saturivo.runScenarioFile",
  newScenarioFile: "saturivo.newScenarioFile",
  manageSecrets: "saturivo.manageSecrets",
  capacityPilot: "saturivo.capacityPilot",
  websocketProbe: "saturivo.websocketProbe",
  cancel: "saturivo.cancel",
  compare: "saturivo.compare",
  export: "saturivo.export",
  exportHtml: "saturivo.exportHtml",
  exportJson: "saturivo.exportJson",
  importJson: "saturivo.importJson",
  clearHistory: "saturivo.clearHistory",
  goRace: "saturivo.goRace",
  navigateRace: "saturivo.navigateRace",
  exportSarif: "saturivo.exportSarif",
  goBench: "saturivo.goBench",
  captureGoProfile: "saturivo.captureGoProfile",
  clearProfiles: "saturivo.clearProfiles",
  correlateGo: "saturivo.correlateGo",
  runtimeProbe: "saturivo.runtimeProbe",
  openSettings: "saturivo.openSettings",
  openWalkthrough: "saturivo.openWalkthrough",
  showLog: "saturivo.showLog",
} as const;

export type ControlAction = keyof typeof CONTROL_ACTIONS;
export const CONTROL_ACTION_IDS = Object.keys(CONTROL_ACTIONS) as ControlAction[];

export function isControlAction(value: unknown): value is ControlAction {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CONTROL_ACTIONS, value);
}

export type ToolState = "unknown" | "available" | "missing";

export interface ControlFacts {
  readonly trusted: boolean;
  readonly busy: boolean;
  /** Result of the last explicit setup check; never probed automatically. */
  readonly k6: ToolState;
  readonly targetValid: boolean;
  readonly runs: number;
  /** At least two stored runs share the latest run's workload fingerprint. */
  readonly comparable: boolean;
  readonly raceFindings: boolean;
  readonly sloConfigured: boolean;
  readonly targetLoopback: boolean;
}

export type UnavailableReason =
  | "restricted" | "busy" | "invalidTarget" | "noRuns" | "needsTwoRuns"
  | "noRaceFindings" | "needsSlo" | "needsLoopback";

/** Actions that never start work on the target or the workspace. */
const ALWAYS_AVAILABLE: readonly ControlAction[] = [
  "openSettings", "openWalkthrough", "showLog",
];
/** Allowed without workspace trust: they read local state or edit settings. */
const READ_ONLY: readonly ControlAction[] = [
  ...ALWAYS_AVAILABLE, "configureTarget", "configureSlo", "compare", "export",
  "exportHtml", "exportJson", "importJson", "clearHistory", "manageSecrets",
];
const SENDS_LOAD: readonly ControlAction[] = [
  "runSmoke", "runStress", "runArrival", "runRamp", "runScenarioFile",
  "capacityPilot", "correlateGo",
];

type Requirement = readonly [(facts: ControlFacts) => boolean, UnavailableReason];
const hasRun: Requirement = [facts => facts.runs > 0, "noRuns"];
const REQUIREMENTS: Partial<Record<ControlAction, readonly Requirement[]>> = {
  compare: [[facts => facts.runs >= 2, "needsTwoRuns"]],
  export: [hasRun], exportHtml: [hasRun], exportJson: [hasRun], clearHistory: [hasRun],
  navigateRace: [[facts => facts.raceFindings, "noRaceFindings"]],
  exportSarif: [[facts => facts.raceFindings, "noRaceFindings"]],
  capacityPilot: [[facts => facts.sloConfigured, "needsSlo"],
    [facts => facts.targetLoopback, "needsLoopback"]],
  correlateGo: [[facts => facts.targetLoopback, "needsLoopback"]],
};

/** Why an action cannot be used now, or undefined when it can. */
export function unavailable(action: ControlAction, facts: ControlFacts): UnavailableReason | undefined {
  // Cancel is the one control a running task never blocks.
  if (action === "cancel") return facts.busy ? undefined : "busy";
  if (ALWAYS_AVAILABLE.includes(action)) return undefined;
  if (facts.busy) return "busy";
  if (!facts.trusted && !READ_ONLY.includes(action)) return "restricted";
  if (SENDS_LOAD.includes(action) && !facts.targetValid) return "invalidTarget";
  return REQUIREMENTS[action]?.find(([met]) => !met(facts))?.[1];
}

export type StageId = "target" | "setup" | "firstRun" | "compare";
export const STAGES: readonly StageId[] = ["target", "setup", "firstRun", "compare"];

export type NextStepId =
  | "restricted" | "fixTarget" | "checkSetup" | "installK6" | "firstRun"
  | "running" | "repeat" | "compare";

export interface NextStep {
  readonly id: NextStepId;
  /** Index of the stage being worked on and how many stages are complete. */
  readonly stage: number;
  readonly done: number;
  /** The single recommended action; the only primary button on the card. */
  readonly primary?: ControlAction;
  readonly secondary: readonly ControlAction[];
}

const STAGE_OF: Readonly<Record<NextStepId, number>> = {
  restricted: 0, fixTarget: 0, checkSetup: 1, installK6: 1,
  firstRun: 2, running: 2, repeat: 3, compare: 3,
};

function recommend(facts: ControlFacts): Omit<NextStep, "stage" | "done"> {
  // The live card already carries Cancel; the step card does not repeat it.
  if (facts.busy) return { id: "running", secondary: ["showLog"] };
  if (!facts.trusted) return { id: "restricted", secondary: ["openWalkthrough"] };
  if (!facts.targetValid) return { id: "fixTarget", primary: "configureTarget", secondary: ["openSettings"] };
  if (facts.k6 === "missing") return { id: "installK6", primary: "checkSetup", secondary: ["openSettings"] };
  if (facts.runs === 0 && facts.k6 === "unknown")
    return { id: "checkSetup", primary: "checkSetup", secondary: ["runSmoke"] };
  if (facts.runs === 0) return { id: "firstRun", primary: "runSmoke", secondary: ["configureTarget"] };
  if (!facts.comparable) return { id: "repeat", primary: "runSmoke", secondary: ["exportHtml"] };
  return { id: "compare", primary: "compare", secondary: ["exportHtml", "runSmoke"] };
}

export function nextStep(facts: ControlFacts): NextStep {
  const step = recommend(facts);
  const stage = STAGE_OF[step.id];
  return { ...step, stage, done: step.id === "compare" ? STAGES.length : stage };
}
