/**
 * Control Center renderer. The host renders every region on its side with
 * escaped values; the page only swaps regions that changed, so focus, scroll
 * and form edits survive updates. No network assets, no telemetry.
 */
import { randomBytes } from "node:crypto";
import type { RunResult } from "../core/types";
import { fingerprintScenario } from "../core/fingerprint";
import { compareRuns } from "../core/comparison";
import { redactTargetForDisplay } from "../core/display-privacy";
import { saturivoVersion } from "../core/version";
import { LIMITS } from "../core/limits";
import { PRESETS, presetScenario } from "../core/presets";
import { WRITE_METHODS, HTTP_METHODS } from "../core/http-request";
import { LANGUAGE_CHOICES, LOCALE_TAGS, translator, type Language, type LanguageChoice, type MessageKey, type Translator } from "../i18n";
import { CONTROL_CENTER_CLIENT } from "./control-center-client";
import { CONTROL_CENTER_STYLE } from "./control-center-style";
import {
  nextStep, STAGES, unavailable, type ControlAction, type ControlFacts, type NextStepId, type UnavailableReason,
} from "./control-center-model";
import { RunCharts, runFindings, sloVerdict } from "./run-charts";
import { count, dateLabel, escapeHtml, numeric, percentChange } from "./format";
import { icon, type IconName } from "./icons";

export { escapeHtml } from "./format";

/** What is running now. Load runs know their duration, so progress is determinate. */
export type Activity =
  | { readonly kind: "load"; readonly label: string; readonly durationSeconds: number;
      readonly warmupSeconds: number; readonly cooldownSeconds: number; readonly elapsedMs: number }
  | { readonly kind: "task"; readonly label: string };

export type NoticeTone = "info" | "success" | "warning" | "error";
export interface Notice { readonly tone: NoticeTone; readonly text: string }

export interface DashboardState {
  readonly language: Language;
  readonly languageChoice: LanguageChoice;
  readonly target: string;
  /** VS Code remote extension host identifier; absent for a local workspace. */
  readonly remoteName?: string;
  readonly facts: ControlFacts;
  readonly latest?: RunResult;
  readonly history: readonly RunResult[];
  readonly notice?: Notice;
  readonly activity?: Activity;
  readonly toolchain?: { readonly k6?: string; readonly go?: string };
  readonly secretNames: readonly string[];
  readonly allowRemoteTargets: boolean;
  readonly allowWriteMethods: boolean;
  readonly durationSeconds: number;
  readonly maxVirtualUsers: number;
  readonly maxRequests: number;
  readonly sloMaxP95Ms: number;
}

export const REGION_IDS = ["header", "status", "next", "overview", "load", "history", "diagnostics", "help"] as const;
export type RegionId = (typeof REGION_IDS)[number];
export type Regions = Readonly<Record<RegionId, string>>;

const TABS: readonly { readonly id: Exclude<RegionId, "header" | "status" | "next">; readonly icon: IconName; readonly label: MessageKey }[] = [
  { id: "overview", icon: "gauge", label: "tabOverview" },
  { id: "load", icon: "flask", label: "tabLoad" },
  { id: "history", icon: "history", label: "tabHistory" },
  { id: "diagnostics", icon: "braces", label: "tabDiagnostics" },
  { id: "help", icon: "help", label: "tabHelp" },
];

const REASON_KEYS: Readonly<Record<UnavailableReason, MessageKey>> = {
  restricted: "reasonRestricted", busy: "reasonBusy", invalidTarget: "reasonInvalidTarget",
  noRuns: "reasonNoRuns", needsTwoRuns: "reasonNeedsTwoRuns", noRaceFindings: "reasonNoRaceFindings",
  needsSlo: "reasonNeedsSlo", needsLoopback: "reasonNeedsLoopback",
};

const STEP_KEYS: Readonly<Record<NextStepId, readonly [MessageKey, MessageKey]>> = {
  restricted: ["stepRestrictedTitle", "stepRestrictedBody"],
  fixTarget: ["stepFixTargetTitle", "stepFixTargetBody"],
  checkSetup: ["stepCheckSetupTitle", "stepCheckSetupBody"],
  installK6: ["stepInstallK6Title", "stepInstallK6Body"],
  firstRun: ["stepFirstRunTitle", "stepFirstRunBody"],
  running: ["stepRunningTitle", "stepRunningBody"],
  repeat: ["stepRepeatTitle", "stepRepeatBody"],
  compare: ["stepCompareTitle", "stepCompareBody"],
};

const ACTION_LABELS: Readonly<Record<ControlAction, MessageKey>> = {
  configureTarget: "actionConfigureTarget", checkSetup: "actionCheckSetup", configureSlo: "actionConfigureSlo",
  runSmoke: "actionRunSmoke", runStress: "actionRun", runArrival: "actionRun", runRamp: "actionRun",
  runScenarioFile: "actionRunScenarioFile", newScenarioFile: "actionNewScenarioFile",
  manageSecrets: "actionManageSecrets", capacityPilot: "actionCapacityPilot",
  websocketProbe: "actionWebsocketProbe", cancel: "actionCancel", compare: "actionCompare",
  export: "actionExportMarkdown", exportHtml: "actionExportHtml", exportJson: "actionExportJson",
  importJson: "actionImportJson", clearHistory: "actionClearHistory", goRace: "actionGoRace",
  navigateRace: "actionNavigateRace", exportSarif: "actionExportSarif", goBench: "actionGoBench",
  captureGoProfile: "actionCaptureProfile", clearProfiles: "actionClearProfiles",
  correlateGo: "actionCorrelateGo", runtimeProbe: "actionRuntimeProbe", openSettings: "actionOpenSettings",
  openWalkthrough: "actionOpenWalkthrough", showLog: "actionShowLog",
};

const ACTION_ICONS: Partial<Record<ControlAction, IconName>> = {
  configureTarget: "target", checkSetup: "shield", configureSlo: "gauge", runSmoke: "play", runStress: "play",
  runArrival: "play", runRamp: "play", runScenarioFile: "file", newScenarioFile: "file", manageSecrets: "key",
  capacityPilot: "bolt", websocketProbe: "plug", cancel: "stop", compare: "compare", export: "download",
  exportHtml: "download", exportJson: "download", importJson: "upload", clearHistory: "trash",
  goRace: "route", navigateRace: "external", exportSarif: "download", goBench: "bolt",
  captureGoProfile: "cpu", clearProfiles: "trash", correlateGo: "layers", runtimeProbe: "cpu",
  openSettings: "settings", openWalkthrough: "help", showLog: "log",
};

const MODEL_KEYS: Readonly<Record<string, MessageKey>> = {
  "constant-vus": "modelClosed", "constant-arrival-rate": "modelOpen", "ramping-vus": "modelRamp",
};

/** The Saturivo gauge mark (media/saturivo-logo.svg without the wordmark). */
const SATURIVO_MARK = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 188 188\" aria-hidden=\"true\" focusable=\"false\"><defs><linearGradient id=\"saturivo-mark-cyan\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#55E5E0\"/><stop offset=\"100%\" stop-color=\"#15B9CD\"/></linearGradient><linearGradient id=\"saturivo-mark-orange\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#FFB568\"/><stop offset=\"100%\" stop-color=\"#FF8F43\"/></linearGradient></defs><rect x=\"0\" y=\"0\" width=\"188\" height=\"188\" rx=\"36\" fill=\"#0C1822\" stroke=\"#255D6B\" stroke-width=\"3\"/><path d=\"M39 123a60 60 0 0 1 120 0\" fill=\"none\" stroke=\"url(#saturivo-mark-cyan)\" stroke-width=\"11\" stroke-linecap=\"round\"/><path d=\"M54 119l-10-3M73 82l-7-9M94 71V59M116 82l7-9M134 118l10-3\" fill=\"none\" stroke=\"#D9F5F6\" stroke-width=\"4.8\" stroke-linecap=\"round\"/><rect x=\"77\" y=\"128\" width=\"14\" height=\"26\" rx=\"3\" fill=\"#168A9D\"/><rect x=\"98\" y=\"113\" width=\"14\" height=\"41\" rx=\"3\" fill=\"#19B3C4\"/><rect x=\"119\" y=\"94\" width=\"14\" height=\"60\" rx=\"3\" fill=\"url(#saturivo-mark-cyan)\"/><path d=\"M93 123l49-43\" fill=\"none\" stroke=\"url(#saturivo-mark-orange)\" stroke-width=\"7\" stroke-linecap=\"round\"/><circle cx=\"93\" cy=\"123\" r=\"11\" fill=\"#FFB568\"/><circle cx=\"93\" cy=\"123\" r=\"4.5\" fill=\"#18232E\"/><path d=\"M48 163h92\" stroke=\"#2E5D67\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>";

class View {
  readonly t: Translator;
  readonly charts: RunCharts;
  readonly locale: string;
  constructor(readonly state: DashboardState) {
    this.t = translator(state.language);
    this.locale = LOCALE_TAGS[state.language];
    this.charts = new RunCharts(this.t, this.locale, iso => this.date(iso));
  }
  text(key: MessageKey, ...args: readonly (string | number)[]): string { return escapeHtml(this.t(key, ...args)); }
  date(iso: string): string { return dateLabel(iso, this.locale); }

  /**
   * A command button. When the model says the action is unavailable it is
   * disabled and says why, both as a tooltip and to screen readers.
   */
  button(action: ControlAction, kind: "primary" | "secondary" | "quiet" | "danger" = "secondary",
    label: MessageKey = ACTION_LABELS[action]): string {
    const reason = unavailable(action, this.state.facts);
    const why = reason && !(reason === "busy" && action !== "cancel") ? this.t(REASON_KEYS[reason]) : undefined;
    const glyph = ACTION_ICONS[action];
    return '<button type="button" class="btn btn-' + kind + '" data-action="' + action + '"' +
      (reason ? ' disabled' : '') + (why ? ' title="' + escapeHtml(why) + '"' : '') + '>' +
      (glyph ? icon(glyph) : '') + '<span>' + this.text(label) + '</span>' +
      (why ? '<span class="visually-hidden">. ' + escapeHtml(why) + '</span>' : '') + '</button>';
  }

  /** A visible explanation when the main action of a card cannot run now. */
  lockNote(action: ControlAction): string {
    const reason = unavailable(action, this.state.facts);
    if (!reason || reason === "busy") return "";
    return '<p class="note locked">' + icon("info") + '<span>' + this.text(REASON_KEYS[reason]) + '</span></p>';
  }

  pill(tone: string, label: string): string {
    return '<span class="pill tone-' + tone + '">' + escapeHtml(label) + '</span>';
  }

  sloPill(run: RunResult | undefined): string {
    const verdict = sloVerdict(run);
    return this.pill(verdict.tone, this.t(verdict.key));
  }

  modelLabel(model: string): string { return this.t(MODEL_KEYS[model] ?? "modelClosed"); }

  /** The most recent other run with the same workload fingerprint as the latest. */
  baseline(): RunResult | undefined {
    const latest = this.state.latest;
    if (!latest) return undefined;
    const print = fingerprintScenario(latest.scenario);
    return this.state.history.find(run => run.id !== latest.id && fingerprintScenario(run.scenario) === print);
  }

  header(): string {
    const { state } = this;
    const busy = state.facts.busy;
    const host = state.remoteName
      ? this.text("hostRemote", state.remoteName.slice(0, 80)) : this.text("hostLocal");
    const languages = LANGUAGE_CHOICES.map(choice => '<option value="' + choice + '"' +
      (choice === state.languageChoice ? ' selected' : '') + '>' +
      this.text(choice === "auto" ? "languageAuto" : choice === "en" ? "languageEn" :
        choice === "es" ? "languageEs" : "languagePt") + '</option>').join('');
    return '<div class="brand"><span class="logo">' + SATURIVO_MARK + '</span><div><h1>Saturivo</h1>' +
      '<span class="tagline">' + this.text("tagline") + '</span></div><span class="version">v' +
      escapeHtml(saturivoVersion()) + '</span></div>' +
      '<div class="target-chip"><span class="chip-label">' + this.text("target") + '</span>' +
      '<code>' + escapeHtml(redactTargetForDisplay(state.target)) + '</code>' +
      '<span class="host" title="' + this.text(state.remoteName ? "hostRemoteHint" : "hostLocalHint") + '">' +
      host + '</span>' + this.button("configureTarget", "quiet", "actionEdit") + '</div>' +
      '<div class="header-tools"><label class="language"><span class="visually-hidden">' +
      this.text("languageLabel") + '</span>' + icon("wave") + '<select id="language" aria-label="' +
      this.text("languageLabel") + '">' + languages + '</select></label>' +
      '<span class="state ' + (busy ? 'busy' : 'ready') + '"><span class="dot" aria-hidden="true"></span>' +
      this.text(busy ? "stateBusy" : "stateReady") + '</span></div>';
  }

  status(): string {
    const { activity, notice } = this.state;
    const live = activity ? this.live(activity) : "";
    const message = notice ? '<p class="notice tone-' + notice.tone + '">' +
      icon(notice.tone === "error" ? "alert" : notice.tone === "success" ? "check" : "info") +
      '<span>' + escapeHtml(notice.text) + '</span></p>' : "";
    return live + message;
  }

  live(activity: Activity): string {
    if (activity.kind === "task") {
      return '<div class="live" data-live="task"><div class="live-head"><span class="live-badge">' +
        this.text("liveBadge") + '</span><strong>' + escapeHtml(activity.label) + '</strong>' +
        this.button("cancel", "danger") + '</div><div class="track indeterminate" role="progressbar" aria-label="' +
        this.text("progressIndeterminate") + '"><span></span></div></div>';
    }
    const total = activity.durationSeconds;
    const measured = total - activity.warmupSeconds - activity.cooldownSeconds;
    const phases = [
      ["warmup", activity.warmupSeconds, "phaseWarmup"], ["measurement", measured, "phaseMeasurement"],
      ["cooldown", activity.cooldownSeconds, "phaseCooldown"],
    ] as const;
    const elapsed = Math.min(total, Math.max(0, activity.elapsedMs / 1000));
    const percent = Math.round(elapsed / total * 100);
    return '<div class="live" data-live="load" data-total="' + total + '" data-elapsed-ms="' +
      Math.round(activity.elapsedMs) + '" data-warmup="' + activity.warmupSeconds + '" data-cooldown="' +
      activity.cooldownSeconds + '"><div class="live-head"><span class="live-badge">' + this.text("liveBadge") +
      '</span><strong>' + escapeHtml(activity.label) + '</strong><span class="live-time" data-live-time>' +
      this.text("liveElapsed", Math.round(elapsed), total) + '</span>' + this.button("cancel", "danger") + '</div>' +
      '<div class="track" role="progressbar" aria-label="' + this.text("liveProgress") + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      percent + '" aria-valuetext="' + this.text("liveElapsed", Math.round(elapsed), total) + '">' +
      '<span class="fill" data-live-fill></span>' + phases.filter(([, seconds]) => seconds > 0).map(([id, seconds, key]) =>
        '<span class="phase phase-' + id + '" data-seconds="' + seconds + '" title="' + this.text(key) + ' · ' + seconds +
        ' s"></span>').join('') + '</div><p class="live-phase" data-live-phase data-phase-labels="' +
      escapeHtml(JSON.stringify({ warmup: this.t("phaseWarmup"), measurement: this.t("phaseMeasurement"),
        cooldown: this.t("phaseCooldown") })) + '">' + this.text("phaseMeasurement") + '</p></div>';
  }

  next(): string {
    const step = nextStep(this.state.facts);
    const [title, body] = STEP_KEYS[step.id];
    const actions = (step.primary ? this.button(step.primary, step.primary === "cancel" ? "danger" : "primary") : "") +
      step.secondary.map(action => this.button(action, "secondary")).join('');
    const stages = STAGES.map((stage, index) => {
      const state = index < step.done ? "done" : index === step.stage ? "current" : "todo";
      return '<li class="' + state + '"' + (state === "current" ? ' aria-current="step"' : '') + '><span class="label">' +
        this.text(stage === "target" ? "stageTarget" : stage === "setup" ? "stageSetup" :
          stage === "firstRun" ? "stageFirstRun" : "stageCompare") + '</span>' +
        (state === "done" ? '<span class="visually-hidden"> · ' + this.text("stageDone") + '</span>' : '') + '</li>';
    }).join('');
    const tone = step.id === "installK6" || step.id === "fixTarget" || step.id === "restricted" ? " attention" : "";
    return '<div class="next' + tone + '"><div class="hero"><span class="medal" aria-hidden="true">' +
      icon(step.id === "running" ? "wave" : step.id === "compare" ? "compare" : tone ? "alert" : "gauge") +
      '</span><div class="copy"><span class="eyebrow">' + this.text("nextEyebrow") + '</span><h2>' +
      this.text(title) + '</h2><p>' + this.text(body) + '</p><div class="actions">' + actions + '</div></div></div>' +
      '<ol class="stages" aria-label="' + this.text("stagesLabel") + '">' + stages + '</ol></div>';
  }

  kpis(): string {
    const latest = this.state.latest;
    const baseline = this.baseline();
    const metric = latest?.metrics;
    const tile = (label: MessageKey, value: string, hint: MessageKey, current?: number, previous?: number,
      higherIsBetter = false): string => {
      const change = current !== undefined && previous !== undefined ? percentChange(previous, current) : undefined;
      const delta = change === undefined ? '<span class="kpi-hint">' + this.text(hint) + '</span>' : (() => {
        const direction = Math.abs(change) < 0.5 ? "same" : (change > 0) === higherIsBetter ? "better" : "worse";
        return '<span class="delta delta-' + direction + '">' + (direction === "same" ? "＝" : change > 0 ? "▲" : "▼") +
          ' ' + numeric(Math.abs(change), 1) + '% · ' + this.text(direction === "same" ? "deltaSame" :
            direction === "better" ? "deltaBetter" : "deltaWorse") + '</span>';
      })();
      return '<article class="kpi"><span class="kpi-label">' + this.text(label) + '</span><strong class="kpi-value">' +
        escapeHtml(value) + '</strong>' + delta + '</article>';
    };
    return '<div class="kpis">' +
      tile("kpiP95", metric ? numeric(metric.p95Ms) + " ms" : "—", "kpiP95Hint", metric?.p95Ms, baseline?.metrics.p95Ms) +
      tile("kpiThroughput", metric ? numeric(metric.requestsPerSecond) + " req/s" : "—", "kpiThroughputHint",
        metric?.requestsPerSecond, baseline?.metrics.requestsPerSecond, true) +
      tile("kpiErrors", metric ? numeric(metric.failedRate * 100) + " %" : "—", "kpiErrorsHint",
        metric ? metric.failedRate * 100 : undefined, baseline ? baseline.metrics.failedRate * 100 : undefined) +
      tile("kpiRequests", count(metric?.requests, this.locale), "kpiRequestsHint") + '</div>';
  }

  overview(): string {
    const { state } = this;
    const latest = state.latest;
    if (!latest) {
      return '<div class="empty-state"><span class="empty-mark">' + SATURIVO_MARK + '</span><h2>' +
        this.text("emptyTitle") + '</h2><p>' + this.text("emptyBody") + '</p><div class="actions">' +
        '<button type="button" class="btn btn-secondary" data-tab="load">' + icon("flask") + '<span>' +
        this.text("emptyOpenStudio") + '</span></button>' + this.button("openWalkthrough", "quiet") +
        '</div><p class="note">' + this.text("privacyLocal") + '</p></div>';
    }
    const slo = latest.scenario.slo?.maxP95Ms ?? (state.sloMaxP95Ms > 0 ? state.sloMaxP95Ms : undefined);
    const percentiles = this.charts.latency(latest);
    const statuses = this.charts.statuses(latest);
    const trend = this.charts.trend(state.history, slo);
    const baseline = this.baseline();
    const comparison = baseline ? this.comparison(baseline, latest) : "";
    const warnings = runFindings(latest);
    return '<div class="section-head"><div><span class="eyebrow">' + this.text("latestEyebrow") + '</span><h2>' +
      escapeHtml(latest.scenario.name) + '</h2><p class="meta">' + escapeHtml(this.date(latest.startedAt)) + ' · ' +
      escapeHtml(latest.scenario.method) + ' · ' + escapeHtml(this.modelLabel(latest.scenario.model)) + ' · ' +
      this.text("vusCount", latest.scenario.virtualUsers) + '</p></div>' + this.sloPill(latest) + '</div>' +
      this.kpis() +
      '<div class="grid two">' +
      this.card(this.t("chartLatencyTitle"), this.t("chartLatencyHelp"), percentiles || this.emptyChart()) +
      this.card(this.t("chartStatusTitle"), this.t("chartStatusHelp"), statuses || this.emptyChart("chartStatusMissing")) +
      '</div>' +
      (trend ? this.card(this.t("chartTrendTitle"), this.t("chartTrendHelp"), trend) : "") +
      comparison +
      (warnings.length ? '<section class="card"><h3>' + this.text("findingsTitle") + '</h3><ul class="findings">' +
        warnings.slice(0, 8).map(item => '<li>' + icon("alert") + '<span>' + escapeHtml(item) + '</span></li>').join('') +
        '</ul></section>' : "") +
      '<p class="note">' + this.text("evidenceCaution") + '</p>';
  }

  comparison(baseline: RunResult, latest: RunResult): string {
    const result = compareRuns(baseline, latest);
    const verdict: MessageKey = result.status === "improvement" ? "verdictImprovement" :
      result.status === "regression" ? "verdictRegression" : result.status === "stable" ? "verdictStable" : "verdictInconclusive";
    const tone = result.status === "improvement" ? "good" : result.status === "regression" ? "critical" :
      result.status === "stable" ? "neutral" : "warning";
    const chart = this.charts.comparison(baseline, latest);
    return '<section class="card"><div class="card-head"><div><h3>' + this.text("comparisonTitle") + '</h3><p>' +
      this.text(result.comparable ? "comparisonHelp" : "comparisonNotComparable") + '</p></div>' +
      this.pill(tone, this.t(verdict)) + '</div>' + chart + '<div class="actions">' + this.button("compare") +
      '</div></section>';
  }

  emptyChart(key: MessageKey = "chartEmpty"): string { return '<p class="chart-empty">' + this.text(key) + '</p>'; }

  card(title: string, help: string, body: string, extra = ""): string {
    return '<section class="card"><div class="card-head"><div><h3>' + escapeHtml(title) + '</h3><p>' +
      escapeHtml(help) + '</p></div>' + extra + '</div>' + body + '</section>';
  }

  load(): string {
    const presets = ([
      ["runSmoke", "presetSmoke", "presetSmokeBody", "modelClosed", "smoke"],
      ["runStress", "presetStress", "presetStressBody", "modelClosed", "stress"],
      ["runArrival", "presetArrival", "presetArrivalBody", "modelOpen", "arrival"],
      ["runRamp", "presetRamp", "presetRampBody", "modelRamp", "ramp"],
    ] as const).map(([action, title, body, model, shape]) =>
      '<article class="tile preset"><div class="shape shape-' + shape + '" aria-hidden="true">' +
      '<span></span><span></span><span></span><span></span><span></span><span></span></div>' +
      '<span class="eyebrow">' + this.text(model) + '</span><h3>' + this.text(title) + '</h3><p>' + this.text(body) +
      '</p><div class="tile-actions">' + this.button(action) +
      '<button type="button" class="link" data-preset="' + shape + '"' + (this.state.facts.busy ? ' disabled' : '') + '>' +
      this.text("presetCustomize") + '</button></div></article>').join('');
    return '<div class="section-head"><div><span class="eyebrow">' + this.text("loadEyebrow") + '</span><h2>' +
      this.text("loadTitle") + '</h2><p>' + this.text("loadIntro") + '</p></div></div>' +
      this.lockNote("runSmoke") + '<div class="tiles four">' + presets + '</div>' + this.studio() +
      '<div class="grid two">' + this.scenarioFiles() + this.guardrails() + '</div>' +
      '<div class="grid two">' + this.websocket() + this.capacity() + '</div>';
  }

  studio(): string {
    const { state } = this;
    const field = (name: string, label: MessageKey, value: number, min: number, max: number, hint?: MessageKey): string =>
      '<label class="field"><span>' + this.text(label) + '</span><input type="number" inputmode="numeric" name="' + name +
      '" required min="' + min + '" max="' + max + '" step="1" value="' + value + '"' +
      (hint ? ' aria-describedby="hint-' + name + '"' : '') + '>' +
      (hint ? '<small id="hint-' + name + '">' + this.text(hint) + '</small>' : '') + '</label>';
    const methods = HTTP_METHODS.map(method => '<option value="' + method + '"' +
      (WRITE_METHODS.includes(method) && !state.allowWriteMethods ? ' disabled' : '') + '>' + method +
      (WRITE_METHODS.includes(method) && !state.allowWriteMethods ? ' — ' + this.text("methodDisabled") : '') +
      '</option>').join('');
    const disabled = unavailable("runSmoke", state.facts) !== undefined;
    return '<section class="card studio" aria-labelledby="studio-title"><div class="card-head"><div><h3 id="studio-title">' +
      this.text("studioTitle") + '</h3><p>' + this.text("studioIntro") + '</p></div><span class="pill tone-neutral">' +
      this.text("studioBadge") + '</span></div><div class="studio-grid"><form id="custom-scenario" novalidate>' +
      '<fieldset><legend>' + this.text("studioWorkload") + '</legend><div class="fields">' +
      '<label class="field wide"><span>' + this.text("fieldName") + '</span><input type="text" name="name" maxlength="80" required value="' +
      this.text("studioDefaultName") + '"></label>' +
      '<label class="field"><span>' + this.text("fieldModel") + '</span><select name="model"><option value="constant-vus">' +
      this.text("modelClosed") + '</option><option value="constant-arrival-rate">' + this.text("modelOpen") +
      '</option><option value="ramping-vus">' + this.text("modelRamp") + '</option></select></label>' +
      field("durationSeconds", "fieldDuration", state.durationSeconds, LIMITS.duration.min, LIMITS.duration.max) +
      field("virtualUsers", "fieldVus", Math.min(5, state.maxVirtualUsers), LIMITS.virtualUsers.min, state.maxVirtualUsers) +
      field("arrivalRate", "fieldArrival", 10, LIMITS.arrivalRate.min, LIMITS.arrivalRate.max) +
      '<label class="field wide"><span>' + this.text("fieldStages") + '</span><input type="text" name="stages" maxlength="160" value="5:2,5:0" aria-describedby="hint-stages"><small id="hint-stages">' +
      this.text("fieldStagesHint") + '</small></label>' +
      field("warmupSeconds", "fieldWarmup", 0, LIMITS.phases.min, LIMITS.phases.max) +
      field("cooldownSeconds", "fieldCooldown", 0, LIMITS.phases.min, LIMITS.phases.max) +
      '</div></fieldset><fieldset><legend>' + this.text("studioRequest") + '</legend><div class="fields">' +
      '<label class="field"><span>' + this.text("fieldMethod") + '</span><select name="method">' + methods + '</select></label>' +
      '<p class="field wide target-note"><span>' + this.text("fieldTarget") + '</span><code>' +
      escapeHtml(redactTargetForDisplay(state.target)) + '</code></p>' +
      '<label class="field wide"><span>' + this.text("fieldHeaders") + '</span><textarea name="headers" rows="3" maxlength="4000" spellcheck="false" aria-describedby="hint-headers" placeholder="Accept: application/json"></textarea><small id="hint-headers">' +
      this.text("fieldHeadersHint") + '</small></label>' +
      '<label class="field wide" data-write-only><span>' + this.text("fieldBody") + '</span><textarea name="body" rows="4" maxlength="16384" spellcheck="false" aria-describedby="hint-body"></textarea><small id="hint-body">' +
      this.text("fieldBodyHint") + '</small></label>' +
      '<p class="callout tone-warning wide" data-write-only role="note">' + icon("alert") + '<span>' +
      this.text("writeWarning") + '</span></p>' +
      (state.secretNames.length ? '<p class="field wide secrets-note"><span>' + this.text("secretsAvailable") + '</span><code>' +
        state.secretNames.map(name => escapeHtml("{{secret:" + name + "}}")).join(' ') + '</code></p>' : '') +
      '</div></fieldset><fieldset><legend>' + this.text("studioLimits") + '</legend><div class="fields">' +
      field("maxRequests", "fieldMaxRequests", state.maxRequests, LIMITS.maxRequests.min, state.maxRequests) +
      field("maxP95Ms", "fieldP95", state.sloMaxP95Ms, LIMITS.maxP95Ms.min, LIMITS.maxP95Ms.max, "fieldP95Hint") +
      '</div></fieldset><div class="actions"><button type="submit" class="btn btn-primary"' + (disabled ? ' disabled' : '') + '>' +
      icon("play") + '<span>' + this.text("studioRun") + '</span></button>' +
      '<button type="button" class="btn btn-secondary" data-save-scenario' + (state.facts.busy ? ' disabled' : '') + '>' +
      icon("file") + '<span>' + this.text("studioSave") + '</span></button></div>' +
      '<p class="note">' + this.text("studioDisclaimer") + '</p></form>' +
      '<aside class="preview" aria-labelledby="preview-title"><span class="eyebrow">' + this.text("previewEyebrow") +
      '</span><h4 id="preview-title">' + this.text("previewTitle") + '</h4>' +
      '<dl class="preview-facts"><div><dt>' + this.text("previewModel") + '</dt><dd id="preview-model">—</dd></div>' +
      '<div><dt>' + this.text("previewDuration") + '</dt><dd id="preview-duration">—</dd></div>' +
      '<div><dt>' + this.text("previewVus") + '</dt><dd id="preview-vus">—</dd></div>' +
      '<div><dt>' + this.text("previewBudget") + '</dt><dd id="preview-budget">—</dd></div></dl>' +
      '<div id="preview-stage-chart" class="stage-chart" role="img" aria-label="' + this.text("previewShapeA11y") + '"></div>' +
      '<div id="preview-phase-track" class="phase-track" role="img" aria-label="' + this.text("previewPhasesA11y") + '">' +
      '<span data-phase="warmup"></span><span data-phase="measurement"></span><span data-phase="cooldown"></span></div>' +
      '<p class="note" id="preview-phase-summary"></p>' +
      '<p class="callout" id="preview-warning" role="status" aria-live="polite">' + this.text("previewReady") + '</p>' +
      '<p class="note">' + icon("shield") + ' ' + this.text("previewSafety") + '</p></aside></div></section>';
  }

  scenarioFiles(): string {
    return '<section class="card"><div class="card-head"><div><h3>' + this.text("filesTitle") + '</h3><p>' +
      this.text("filesIntro") + '</p></div><span class="pill tone-neutral">.saturivo/scenarios</span></div>' +
      '<div class="actions">' + this.button("runScenarioFile", "secondary") + this.button("newScenarioFile", "quiet") +
      this.button("manageSecrets", "quiet") + '</div>' + this.lockNote("runScenarioFile") + '</section>';
  }

  guardrails(): string {
    const { state } = this;
    const row = (label: MessageKey, value: string): string =>
      '<div><dt>' + this.text(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>';
    return '<section class="card"><div class="card-head"><div><h3>' + this.text("guardrailsTitle") + '</h3><p>' +
      this.text("guardrailsIntro") + '</p></div></div><dl class="facts">' +
      row("fieldDuration", state.durationSeconds + " s") + row("fieldVus", String(state.maxVirtualUsers)) +
      row("fieldMaxRequests", count(state.maxRequests, this.locale)) +
      row("guardrailSlo", state.sloMaxP95Ms > 0 ? state.sloMaxP95Ms + " ms" : this.t("sloNotConfigured")) +
      row("guardrailRemote", this.t(state.allowRemoteTargets ? "enabled" : "disabled")) +
      row("guardrailWrite", this.t(state.allowWriteMethods ? "enabled" : "disabled")) +
      '</dl><div class="actions">' + this.button("configureSlo", "secondary") + this.button("openSettings", "quiet") +
      '</div></section>';
  }

  websocket(): string {
    return '<section class="card"><div class="card-head"><div><h3>' + this.text("websocketTitle") + '</h3><p>' +
      this.text("websocketIntro") + '</p></div><span class="pill tone-neutral">WebSocket</span></div><div class="actions">' +
      this.button("websocketProbe") + '</div>' + this.lockNote("websocketProbe") + '</section>';
  }

  capacity(): string {
    return '<section class="card"><div class="card-head"><div><h3>' + this.text("capacityTitle") + '</h3><p>' +
      this.text("capacityIntro") + '</p></div><span class="pill tone-warning">' + this.text("experimental") +
      '</span></div><div class="actions">' + this.button("capacityPilot") + '</div>' + this.lockNote("capacityPilot") +
      '<p class="note">' + this.text("capacityCaution") + '</p></section>';
  }

  history(): string {
    const { state } = this;
    const toolbar = '<div class="actions">' + this.button("importJson", "quiet") + this.button("exportHtml", "quiet") +
      this.button("export", "quiet") + this.button("exportJson", "quiet") + this.button("compare", "secondary") + '</div>';
    const head = '<div class="section-head"><div><span class="eyebrow">' + this.text("historyEyebrow") + '</span><h2>' +
      this.text("historyTitle") + '</h2><p>' + this.text("historyIntro") + '</p></div>' + toolbar + '</div>';
    if (!state.history.length) {
      return head + '<div class="empty-state compact"><h3>' + this.text("historyEmptyTitle") + '</h3><p>' +
        this.text("historyEmptyBody") + '</p><button type="button" class="btn btn-secondary" data-tab="load">' +
        icon("flask") + '<span>' + this.text("emptyOpenStudio") + '</span></button></div>';
    }
    const items = state.history.slice(0, 30);
    const rows = items.map((run, index) => '<tr><th scope="row"><strong>' + escapeHtml(run.scenario.name) +
      '</strong><small>' + escapeHtml(this.date(run.startedAt)) + '</small></th><td>' + escapeHtml(run.scenario.method) +
      ' · ' + escapeHtml(this.modelLabel(run.scenario.model)) + '</td><td class="num">' + numeric(run.metrics.p95Ms) +
      '</td><td class="num">' + numeric(run.metrics.requestsPerSecond) + '</td><td class="num">' +
      numeric(run.metrics.failedRate * 100) + '</td><td>' + this.sloPill(run) + '</td><td><button type="button" class="link" data-inspect-run="' +
      escapeHtml(run.id) + '" aria-controls="run-detail-' + index + '" aria-expanded="' + (index === 0) + '">' +
      this.text("inspect") + '</button></td></tr>').join('');
    const table = '<div class="card flush"><div class="table-wrap"><table><caption class="visually-hidden">' +
      this.text("historyTitle") + '</caption><thead><tr><th scope="col">' + this.text("colScenario") + '</th><th scope="col">' +
      this.text("colWorkload") + '</th><th scope="col" class="num">P95 (ms)</th><th scope="col" class="num">req/s</th>' +
      '<th scope="col" class="num">' + this.text("colErrors") + '</th><th scope="col">SLO</th><th scope="col"><span class="visually-hidden">' +
      this.text("inspect") + '</span></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    const details = items.map((run, index) => this.runDetail(run, index)).join('');
    return head + table + details + '<div class="foot"><p class="note">' + this.text("privacyLocal") + '</p>' +
      this.button("clearHistory", "danger") + '</div>';
  }

  runDetail(run: RunResult, index: number): string {
    const measurements: readonly [string, string][] = [
      ["P50", numeric(run.metrics.p50Ms) + " ms"], ["P95", numeric(run.metrics.p95Ms) + " ms"],
      ["P99", numeric(run.metrics.p99Ms) + " ms"], [this.t("chartAverage"), numeric(run.metrics.avgMs) + " ms"],
      [this.t("kpiThroughput"), numeric(run.metrics.requestsPerSecond) + " req/s"],
      [this.t("kpiRequests"), count(run.metrics.requests, this.locale)],
      ...(run.metrics.totalRequests !== undefined ? [[this.t("totalRequests"), count(run.metrics.totalRequests, this.locale)] as [string, string]] : []),
      [this.t("kpiErrors"), numeric(run.metrics.failedRate * 100) + " %"],
      [this.t("droppedIterations"), count(run.metrics.droppedIterations, this.locale)],
    ];
    const observations = runFindings(run);
    const statuses = this.charts.statuses(run);
    const phased = run.scenario.warmupSeconds || run.scenario.cooldownSeconds;
    return '<section class="card run-detail" id="run-detail-' + index + '" aria-labelledby="run-detail-heading-' + index + '"' +
      (index > 0 ? ' hidden' : '') + '><div class="card-head"><div><span class="eyebrow">' + this.text("inspectorEyebrow") +
      '</span><h3 id="run-detail-heading-' + index + '" tabindex="-1">' + escapeHtml(run.scenario.name) + '</h3><p>' +
      escapeHtml(this.date(run.startedAt)) + ' · ' + escapeHtml(run.scenario.method) + ' · ' +
      escapeHtml(this.modelLabel(run.scenario.model)) + '</p></div>' + this.sloPill(run) + '</div>' +
      '<dl class="facts metrics">' + measurements.map(([label, value]) => '<div><dt>' + escapeHtml(label) + '</dt><dd>' +
        escapeHtml(value) + '</dd></div>').join('') + '</dl>' +
      (phased ? '<p class="note">' + this.text("phasesRecorded", run.scenario.warmupSeconds ?? 0,
        run.scenario.durationSeconds - (run.scenario.warmupSeconds ?? 0) - (run.scenario.cooldownSeconds ?? 0),
        run.scenario.cooldownSeconds ?? 0) + '</p>' : '') +
      (statuses ? '<h4>' + this.text("chartStatusTitle") + '</h4>' + statuses : '') +
      '<h4>' + this.text("findingsTitle") + '</h4>' + (observations.length ? '<ul class="findings">' +
        observations.map(item => '<li>' + icon("alert") + '<span>' + escapeHtml(item) + '</span></li>').join('') + '</ul>' :
        '<p class="note">' + this.text("findingsNone") + '</p>') +
      '<p class="fingerprint"><span>' + this.text("fingerprint") + '</span><code>' +
      escapeHtml(run.scenarioHash ?? fingerprintScenario(run.scenario)) + '</code></p>' +
      '<p class="note">' + this.text("inspectorCaution") + '</p></section>';
  }

  diagnostics(): string {
    const tool = (glyph: IconName, title: MessageKey, body: MessageKey, primary: ControlAction,
      ...secondary: readonly ControlAction[]): string =>
      '<article class="tile tool"><span class="chip" aria-hidden="true">' + icon(glyph) + '</span><h3>' + this.text(title) +
      '</h3><p>' + this.text(body) + '</p><div class="tile-actions">' + this.button(primary) +
      secondary.map(action => this.button(action, "quiet")).join('') + '</div>' + this.lockNote(primary) + '</article>';
    return '<div class="section-head"><div><span class="eyebrow">' + this.text("diagnosticsEyebrow") + '</span><h2>' +
      this.text("diagnosticsTitle") + '</h2><p>' + this.text("diagnosticsIntro") + '</p></div></div>' +
      '<div class="tiles three">' +
      tool("route", "raceTitle", "raceBody", "goRace", "navigateRace", "exportSarif") +
      tool("cpu", "profileTitle", "profileBody", "captureGoProfile", "clearProfiles") +
      tool("layers", "correlateTitle", "correlateBody", "correlateGo") +
      tool("bolt", "benchTitle", "benchBody", "goBench") +
      tool("cpu", "runtimeTitle", "runtimeBody", "runtimeProbe") + '</div>' +
      '<p class="note">' + this.text("diagnosticsCaution") + '</p>';
  }

  help(): string {
    const { state } = this;
    const k6 = state.facts.k6;
    const tool = (name: string, status: string, tone: string, detail?: string): string =>
      '<li class="check"><span class="dot tone-' + tone + '" aria-hidden="true"></span><div><strong>' + escapeHtml(name) +
      '</strong><span>' + escapeHtml(status) + (detail ? ' · <code>' + escapeHtml(detail) + '</code>' : '') + '</span></div></li>';
    const checks = '<ul class="checks">' +
      tool("k6", this.t(k6 === "available" ? "toolAvailable" : k6 === "missing" ? "toolMissing" : "toolUnknown"),
        k6 === "available" ? "good" : k6 === "missing" ? "critical" : "neutral", state.toolchain?.k6) +
      tool("Go", this.t(state.toolchain?.go ? "toolAvailable" : "toolOptional"), state.toolchain?.go ? "good" : "neutral",
        state.toolchain?.go) +
      tool(this.t("target"), this.t(state.facts.targetValid ? "targetAllowed" : "targetBlocked"),
        state.facts.targetValid ? "good" : "critical", redactTargetForDisplay(state.target)) +
      tool(this.t("workspaceTrust"), this.t(state.facts.trusted ? "trustGranted" : "trustMissing"),
        state.facts.trusted ? "good" : "warning") + '</ul>';
    const shortcuts: readonly [string, MessageKey][] = [
      ["← →", "shortcutTabs"], ["Home / End", "shortcutEnds"], ["Esc", "shortcutEscape"],
      ["Ctrl/Cmd+Shift+P → Saturivo", "shortcutPalette"],
    ];
    return '<div class="section-head"><div><span class="eyebrow">' + this.text("helpEyebrow") + '</span><h2>' +
      this.text("helpTitle") + '</h2><p>' + this.text("helpIntro") + '</p></div></div><div class="grid two">' +
      '<section class="card"><div class="card-head"><div><h3>' + this.text("setupTitle") + '</h3><p>' +
      this.text("setupIntro") + '</p></div></div>' + checks + '<div class="actions">' + this.button("checkSetup") +
      '<a class="btn btn-quiet" href="https://grafana.com/docs/k6/latest/set-up/install-k6/">' + icon("external") +
      '<span>' + this.text("installK6") + '</span></a></div></section>' +
      '<section class="card"><div class="card-head"><div><h3>' + this.text("learnTitle") + '</h3><p>' + this.text("learnIntro") +
      '</p></div></div><div class="actions">' + this.button("openWalkthrough", "secondary") + this.button("openSettings", "quiet") +
      this.button("showLog", "quiet") + '</div><h4>' + this.text("shortcutsTitle") + '</h4><dl class="facts">' +
      shortcuts.map(([keys, label]) => '<div><dt><kbd>' + escapeHtml(keys) + '</kbd></dt><dd>' + this.text(label) +
        '</dd></div>').join('') + '</dl></section></div>' +
      '<section class="card"><h3>' + icon("shield") + ' ' + this.text("safetyTitle") + '</h3><ul class="bullets">' +
      (["safetyNoTraffic", "safetyLoopback", "safetyConsent", "safetyLimits", "safetySecrets", "safetyLocal"] as const)
        .map(key => '<li>' + this.text(key) + '</li>').join('') + '</ul></section>';
  }

  regions(): Regions {
    return {
      header: this.header(), status: this.status(), next: this.next(), overview: this.overview(),
      load: this.load(), history: this.history(), diagnostics: this.diagnostics(), help: this.help(),
    };
  }
}

/** Every region of the page, rendered and escaped on the host. */
export function dashboardRegions(state: DashboardState): Regions {
  return new View(state).regions();
}

/** JSON embedded in the page script; `<` is escaped so no value can close the script element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Copy the page script needs, already resolved to the user's language. */
function clientCopy(view: View): string {
  const { t } = view;
  return scriptJson({
    closed: t("modelClosed"), open: t("modelOpen"), ramp: t("modelRamp"), invalid: t("previewInvalid"),
    ready: t("previewReady"), seconds: t("unitSeconds"), measured: t("phaseMeasurement"),
    warmup: t("phaseWarmup"), cooldown: t("phaseCooldown"), writeMethods: WRITE_METHODS,
    elapsed: t("liveElapsed"),
  });
}

/** Studio presets mirror the one-click tests exactly; both come from core/presets. */
function clientPresets(state: DashboardState): string {
  const limits = { durationSeconds: state.durationSeconds, maxVirtualUsers: state.maxVirtualUsers, sloMaxP95Ms: 0 };
  return scriptJson(Object.fromEntries(PRESETS.map(preset => {
    const scenario = presetScenario(preset, state.target, limits);
    return [preset, {
      model: scenario.model, durationSeconds: scenario.durationSeconds, virtualUsers: scenario.virtualUsers,
      ...(scenario.arrivalRate !== undefined ? { arrivalRate: scenario.arrivalRate } : {}),
      ...(scenario.stages ? { stages: scenario.stages.map(stage => stage.durationSeconds + ":" + stage.targetVus).join(",") } : {}),
    }];
  })));
}

export function dashboard(state: DashboardState): string {
  const view = new View(state);
  const regions = view.regions();
  const nonce = randomBytes(16).toString("hex");
  const tabs = TABS.map((tab, index) => '<button type="button" role="tab" id="tab-' + tab.id + '" aria-controls="view-' +
    tab.id + '" aria-selected="' + (index === 0) + '" tabindex="' + (index === 0 ? 0 : -1) + '" data-tab="' + tab.id + '">' +
    icon(tab.icon) + '<span>' + view.text(tab.label) + '</span></button>').join('');
  const panels = TABS.map((tab, index) => '<section role="tabpanel" id="view-' + tab.id + '" aria-labelledby="tab-' + tab.id +
    '" tabindex="0" data-view="' + tab.id + '"' + (index ? ' hidden' : '') + '><div data-region="' + tab.id + '">' +
    regions[tab.id] + '</div></section>').join('');
  return '<!doctype html><html lang="' + LOCALE_TAGS[state.language] + '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'nonce-' + nonce +
    '\'; script-src \'nonce-' + nonce + '\';">' +
    '<title>Saturivo Control Center</title><style nonce="' + nonce + '">' + CONTROL_CENTER_STYLE + '</style></head><body>' +
    '<a class="skip-link" href="#workspace">' + view.text("skipToContent") + '</a><main class="shell">' +
    '<header class="topbar" data-region="header">' + regions.header + '</header>' +
    '<div class="status" data-region="status" role="status" aria-live="polite">' + regions.status + '</div>' +
    '<section class="next-region" data-region="next" aria-label="' + view.text("nextEyebrow") + '">' + regions.next + '</section>' +
    '<nav class="tabs" role="tablist" aria-label="' + view.text("navigation") + '">' + tabs + '</nav>' +
    '<div id="workspace" tabindex="-1">' + panels + '</div>' +
    '<footer class="footer"><span>' + view.text("footerLocal") + '</span><span>' + view.text("footerDisclaimer") +
    '</span></footer></main><script nonce="' + nonce + '">const COPY=' + clientCopy(view) + ';const LIMITS=' +
    JSON.stringify(LIMITS) + ';const PRESETS=' + clientPresets(state) + ';' + CONTROL_CENTER_CLIENT + '</script></body></html>';
}
