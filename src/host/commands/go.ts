import * as vscode from "vscode";
import { readFile, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { assertLiteralLoopback } from "../../core/capacity";
import { redactTargetForDisplay } from "../../core/display-privacy";
import { runGo, type GoTask } from "../../core/go";
import { captureGoLoadTimeline, goCorrelationMarkdown } from "../../core/go-correlation";
import { readGoGcMetrics } from "../../core/go-gc";
import { analyzeGoroutineStacks, summarizeGoPprof } from "../../core/go-profile-analysis";
import { captureGoProfile, localPprofEndpoint, type GoProfileKind } from "../../core/go-profiler";
import { runK6 } from "../../core/k6";
import { parseGoRaceOutput, validatedGoRaceSourcePath } from "../../core/race";
import { readRuntimeSnapshot, type RuntimeKind } from "../../core/runtime-adapters";
import { raceFindingsToSarif } from "../../core/sarif";
import { validateScenario } from "../../core/validation";
import { confirmWhileActive } from "../../consent-gate";
import type { HostServices } from "../services";
import { presetScenario } from "../../core/presets";

const PROFILE_KINDS: readonly GoProfileKind[] = ["goroutine", "cpu", "heap", "mutex", "block", "trace"];
const RUNTIMES: readonly RuntimeKind[] = ["node", "java", "python"];

export class GoCommands implements vscode.Disposable {
  private readonly diagnostics = vscode.languages.createDiagnosticCollection("saturivo");

  constructor(private readonly host: HostServices) {}

  async runTask(task: GoTask): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const folder = await host.chooseFolder("chooseGoFolder");
      if (!folder) {
        if ((vscode.workspace.workspaceFolders?.length ?? 0) > 1) return;
        throw new Error(host.t("goProjectRequired"));
      }
      if (!await host.confirm(host.t("goTaskConsent", task, folder), host.t("goTaskAuthorize"))) return;
      if (task === "race") this.resetRace();
      control.begin({ kind: "task", label: host.t("runningGo", task) });
      const result = await runGo(task, folder, control.signal);
      if (task === "race") this.publishRace(parseGoRaceOutput(result.output, folder), folder);
      host.output.appendLine(result.output);
      await host.showDocument(result.output + (result.truncated ? "\n[Output truncated]" : ""), "plaintext");
      host.succeed(host.t("goTaskDone", task, result.exitCode));
    });
  }

  private resetRace(): void {
    this.diagnostics.clear();
    this.host.session.raceFindings = [];
    this.host.session.raceWorkspace = undefined;
  }

  /** Verified findings become editor diagnostics grouped by file. */
  private publishRace(findings: ReturnType<typeof parseGoRaceOutput>, folder: string): void {
    this.host.session.raceFindings = findings;
    this.host.session.raceWorkspace = folder;
    const grouped = new Map<string, vscode.Diagnostic[]>();
    for (const finding of findings) {
      const diagnostic = new vscode.Diagnostic(new vscode.Range(finding.line - 1, 0, finding.line - 1, 0),
        finding.description, vscode.DiagnosticSeverity.Warning);
      diagnostic.source = "Saturivo · go test -race";
      diagnostic.code = "GO_RACE_EVIDENCE";
      grouped.set(finding.file, [...(grouped.get(finding.file) ?? []), diagnostic]);
    }
    for (const [file, list] of grouped) this.diagnostics.set(vscode.Uri.file(file), list);
  }

  async navigateRace(): Promise<void> {
    const { host } = this;
    if (host.busy) return;
    host.requireTrusted();
    const { raceFindings, raceWorkspace: workspace } = host.session;
    if (!workspace || !raceFindings.length) {
      void vscode.window.showInformationMessage(host.t("reasonNoRaceFindings"));
      return;
    }
    if (!(vscode.workspace.workspaceFolders ?? []).some(folder => folder.uri.fsPath === workspace)) {
      throw new Error(host.t("raceWorkspaceClosed"));
    }
    const selection = await vscode.window.showQuickPick(raceFindings.slice(0, 200).map(finding => ({
      label: relative(workspace, finding.file) + ":" + finding.line, description: finding.access.toUpperCase(),
      detail: finding.description, finding,
    })), { title: host.t("raceNavigateTitle"), placeHolder: host.t("raceNavigateHelp"), matchOnDescription: true });
    if (!selection) return;
    // The file may have become a symlink or moved since the run: verify it against the trusted root.
    const file = await validatedGoRaceSourcePath(workspace, selection.finding.file);
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    const position = new vscode.Position(Math.min(selection.finding.line - 1, document.lineCount - 1), 0);
    await vscode.window.showTextDocument(document, { preview: false, selection: new vscode.Range(position, position) });
  }

  async exportSarif(): Promise<void> {
    const { host } = this;
    if (!host.session.raceFindings.length) {
      void vscode.window.showInformationMessage("Saturivo: " + host.t("raceRunFirst"));
      return;
    }
    const uri = await host.saveLocation("saturivo-race.sarif", { SARIF: ["sarif"], JSON: ["json"] }, host.t("sarifSaveLabel"));
    if (!uri) return;
    await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(raceFindingsToSarif(host.session.raceFindings), null, 2), "utf8"));
    host.succeed(host.t("reportExported", vscode.workspace.asRelativePath(uri)));
  }

  async captureProfile(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const kind = await vscode.window.showQuickPick(PROFILE_KINDS, { title: host.t("actionCaptureProfile"), placeHolder: host.t("profileChoose") });
      if (!kind || !PROFILE_KINDS.includes(kind as GoProfileKind)) return;
      const origin = host.settings.goProfilerOrigin();
      localPprofEndpoint(origin, kind as GoProfileKind);
      if (!await host.confirm(host.t("profileConsent", origin, kind), host.t("profileAuthorize"))) return;
      control.begin({ kind: "task", label: host.t("profileRunning") });
      const evidence = await captureGoProfile(origin, kind as GoProfileKind, host.storageDir, control.signal);
      host.output.appendLine("Go pprof " + evidence.kind + ": " + evidence.localPath + " (" + evidence.bytes + " bytes)");
      await this.showProfile(kind as GoProfileKind, evidence.localPath, control.signal);
      host.succeed(host.t("profileSaved", evidence.bytes));
    });
  }

  private async showProfile(kind: GoProfileKind, path: string, signal: AbortSignal): Promise<void> {
    const { host } = this;
    if (kind === "trace") {
      await host.showDocument(host.t("traceSaved") + "\n" + path + "\n\n" + host.t("traceCaution"), "plaintext");
    } else if (kind === "goroutine") {
      const text = await readFile(path, "utf8");
      const snapshot = analyzeGoroutineStacks(text);
      await host.showDocument(["Go goroutine snapshot · observed stacks: " + snapshot.observedStacks,
        ...Object.entries(snapshot.states).map(([state, count]) => state + ": " + count), "",
        host.t("goroutineCaution"), "", text].join("\n"), "plaintext");
    } else {
      try {
        const workspace = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? host.storageDir;
        const top = await summarizeGoPprof(path, workspace, signal);
        await host.showDocument("Saturivo · Go " + kind + " profile\n" + path + "\n\n" + top, "plaintext");
      } catch (error) {
        host.output.appendLine("pprof summary unavailable: " + String(error));
        void vscode.window.showWarningMessage(host.t("profileSummaryUnavailable", path));
      }
    }
  }

  async clearProfiles(): Promise<void> {
    const { host } = this;
    await host.task(async ({ signal }) => {
      if (!await confirmWhileActive(signal, () => host.confirm(host.t("clearProfilesWarning"), host.t("clearProfilesConfirm")))) return;
      await rm(join(host.storageDir, "go-profiles"), { recursive: true, force: true });
      host.succeed(host.t("clearProfilesSuccess"));
    }, { trusted: false });
  }

  async correlate(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const origin = host.settings.goProfilerOrigin();
      const target = host.settings.target();
      assertLiteralLoopback(target);
      localPprofEndpoint(origin, "goroutine");
      if (!await host.confirm(host.t("correlateConsent", redactTargetForDisplay(target), origin), host.t("correlateAuthorize"))) return;
      const policy = host.settings.loopbackPolicy();
      const scenario = validateScenario(presetScenario("smoke", target, { durationSeconds: host.settings.durationSeconds(),
        maxVirtualUsers: host.settings.maxVirtualUsers(), sloMaxP95Ms: host.settings.sloMaxP95Ms() }), policy);
      control.begin({ kind: "task", label: host.t("correlateRunning", "…") });
      const evidence = await captureGoLoadTimeline(
        async (_phase, signal) => captureGoProfile(origin, "goroutine", host.storageDir, signal),
        async signal => runK6(scenario, policy, host.settings.k6Path(), host.storageDir, signal),
        control.signal,
        phase => control.begin({ kind: "task", label: host.t("correlateRunning", phase) }),
        async (_phase, signal) => readGoGcMetrics(origin, signal));
      await host.store.save(evidence.run);
      await host.reloadHistory();
      await host.showDocument(goCorrelationMarkdown(evidence));
      host.succeed(host.t("correlateComplete"));
    });
  }

  async runtimeProbe(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      const runtime = (await vscode.window.showQuickPick(RUNTIMES.map(value => ({ label: value, value })),
        { title: host.t("runtimeProbeTitle"), placeHolder: host.t("runtimeProbeChoose") }))?.value;
      if (!runtime) return;
      const entered = await vscode.window.showInputBox({ title: host.t("runtimeProbePid"), prompt: host.t("runtimeProbePidHelp"),
        validateInput: raw => /^[1-9][0-9]{0,6}$/.test(raw) && Number(raw) <= 4194304 ? undefined : host.t("runtimeProbeInvalidPid") });
      if (!entered) return;
      const pid = Number(entered);
      if (!await host.confirm(host.t("runtimeProbeConsent", runtime, pid), host.t("runtimeProbeConfirm"))) return;
      control.begin({ kind: "task", label: host.t("runtimeProbeTitle") });
      const observed = await readRuntimeSnapshot(runtime, pid);
      await host.showDocument(["# Saturivo — " + host.t("runtimeProbeTitle"), "", "Runtime: " + runtime, "PID: " + pid,
        "Status: " + observed.status, ...(observed.status === "SUPPORTED" ? [
          "Observed RSS: " + observed.rssBytes + " bytes", "Observed OS threads: " + observed.threads, host.t("runtimeProbeCaution"),
        ] : [host.t("runtimeNotSupported") + ": " + observed.reason]), "", host.t("runtimeProbeNoSecrets")].join("\n"));
      host.output.appendLine("Runtime adapter " + runtime + " status: " + observed.status);
    });
  }

  dispose(): void { this.diagnostics.dispose(); }
}
