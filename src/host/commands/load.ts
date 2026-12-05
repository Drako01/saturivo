import * as vscode from "vscode";
import { assertLiteralLoopback, discoverLocalCapacity } from "../../core/capacity";
import { redactTargetForDisplay } from "../../core/display-privacy";
import { isWriteMethod, requestSecretNames } from "../../core/http-request";
import { runK6 } from "../../core/k6";
import { parseScenarioEditorInput } from "../../core/scenario-editor";
import { presetScenario, type Preset } from "../../core/presets";
import type { Scenario } from "../../core/types";
import { isRemoteTarget, validateScenario } from "../../core/validation";
import { runWebSocketProbe, validateWebSocketTarget, webSocketReport } from "../../core/websocket";
import type { HostServices, TaskControl } from "../services";
import type { ScenarioFiles } from "./scenarios";

export class LoadCommands {
  constructor(private readonly host: HostServices, private readonly files: ScenarioFiles) {}

  runPreset(preset: Preset): Promise<void> {
    const { settings } = this.host;
    return this.execute(() => presetScenario(preset, settings.target(), {
      durationSeconds: settings.durationSeconds(), maxVirtualUsers: settings.maxVirtualUsers(),
      sloMaxP95Ms: settings.sloMaxP95Ms(),
    }));
  }

  runCustom(payload: unknown): Promise<void> {
    return this.execute(() => parseScenarioEditorInput(payload, this.host.settings.target(), this.host.settings.policy()));
  }

  async runScenarioFile(): Promise<void> {
    if (this.host.busy) return;
    const scenario = await this.files.pickAndParse();
    if (scenario) await this.execute(() => scenario);
  }

  /**
   * The one path every HTTP load run takes: validate, confirm what needs
   * confirming, resolve secrets, run k6, store the evidence.
   */
  private async execute(build: () => Scenario): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const policy = host.settings.policy();
      const scenario = validateScenario(build(), policy);
      const sourceRoot = await host.chooseFolder("chooseLoadFolder");
      if ((vscode.workspace.workspaceFolders?.length ?? 0) > 1 && !sourceRoot) return;
      if (!await this.confirmScenario(scenario)) return;
      const secrets = await host.secrets.resolve(requestSecretNames(scenario));
      this.begin(control, scenario);
      const run = await runK6(scenario, policy, host.settings.k6Path(), host.storageDir, control.signal, sourceRoot, secrets);
      await host.store.save(run);
      await host.reloadHistory();
      host.succeed(host.t("runCompleted", scenario.name, run.metrics.p95Ms.toFixed(2), run.metrics.requestsPerSecond.toFixed(2)));
    });
  }

  private async confirmScenario(scenario: Scenario): Promise<boolean> {
    const { host } = this;
    if (isRemoteTarget(scenario.target)) {
      const remote = vscode.env.remoteName ? " " + host.t("remoteLoadHost", vscode.env.remoteName.slice(0, 80)) : "";
      if (!await host.confirm(host.t("remoteLoadConsent", redactTargetForDisplay(scenario.target)) + remote,
        host.t("remoteLoadAuthorize"))) return false;
    }
    if (isWriteMethod(scenario.method)) {
      return host.confirm(host.t("writeConsent", scenario.method, redactTargetForDisplay(scenario.target),
        scenario.maxRequests ?? host.settings.maxRequests()), host.t("writeAuthorize"));
    }
    return true;
  }

  private begin(control: TaskControl, scenario: Scenario): void {
    control.begin({ kind: "load", label: scenario.name, durationSeconds: scenario.durationSeconds,
      warmupSeconds: scenario.warmupSeconds ?? 0, cooldownSeconds: scenario.cooldownSeconds ?? 0, startedAt: Date.now() });
    this.host.output.appendLine(this.host.t("runningScenario", scenario.name));
  }

  async capacityPilot(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const maxP95Ms = host.settings.sloMaxP95Ms();
      if (!Number.isFinite(maxP95Ms) || maxP95Ms < 1) {
        void vscode.window.showWarningMessage(host.t("capacityRequiresSlo"));
        return;
      }
      const policy = host.settings.loopbackPolicy();
      const requestsLimit = host.settings.maxRequests();
      const target = host.settings.target();
      assertLiteralLoopback(target);
      const budget = Math.min(20_000, requestsLimit * 3);
      if (!await host.confirm(host.t("capacityConsent", redactTargetForDisplay(target), budget), host.t("capacityAuthorize"))) return;
      control.begin({ kind: "task", label: host.t("capacityRunning") });
      const result = await discoverLocalCapacity({
        target, durationSeconds: 10, virtualUsers: Math.min(20, host.settings.maxVirtualUsers()),
        startRate: 10, maxRate: 40, maxSteps: 3, maxRequestsPerStep: Math.min(5000, requestsLimit),
        totalRequestBudget: budget, slo: { maxP95Ms, maxErrorPercent: 1 },
      }, policy, async (scenario, signal) => {
        const run = await runK6(scenario, policy, host.settings.k6Path(), host.storageDir, signal);
        await host.store.save(run);
        await host.reloadHistory();
        return run;
      }, control.signal, (rate, step) => {
        control.begin({ kind: "load", label: host.t("capacityStep", step, rate), durationSeconds: 10,
          warmupSeconds: 0, cooldownSeconds: 0, startedAt: Date.now() });
      });
      host.output.appendLine("Capacity pilot: " + JSON.stringify(result, null, 2));
      host.succeed(host.t("capacityResult", result.highestPassingArrivalRate === null ? host.t("capacityNone") :
        result.highestPassingArrivalRate + " arrivals/s", result.stopReason));
    });
  }

  async websocketProbe(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const entered = await vscode.window.showInputBox({
        title: host.t("websocketTitle"), prompt: host.t("websocketPrompt"),
        value: host.settings.target().replace(/^https?:/i, "ws:"),
        validateInput: value => {
          try { validateWebSocketTarget(value); return undefined; } catch (error) { return error instanceof Error ? error.message : String(error); }
        },
      });
      if (entered === undefined) return;
      validateWebSocketTarget(entered);
      if (!await host.confirm(host.t("websocketConsent", redactTargetForDisplay(entered)), host.t("websocketAuthorize"))) return;
      control.begin({ kind: "load", label: host.t("websocketRunning"), durationSeconds: 5, warmupSeconds: 0,
        cooldownSeconds: 0, startedAt: Date.now() });
      const evidence = await runWebSocketProbe(entered, host.settings.k6Path(), host.storageDir, control.signal);
      host.output.appendLine("WebSocket probe: " + JSON.stringify({ ...evidence, target: redactTargetForDisplay(evidence.target) }));
      await host.showDocument(webSocketReport(evidence));
      host.succeed(host.t("websocketComplete"));
    });
  }
}
