import * as vscode from "vscode";
import { EvidenceCommands } from "./host/commands/evidence";
import { GoCommands } from "./host/commands/go";
import { LoadCommands } from "./host/commands/load";
import { ScenarioFiles } from "./host/commands/scenarios";
import { SetupCommands } from "./host/commands/setup";
import { ControlCenter } from "./host/control-center";
import { HostServices } from "./host/services";
import { StatusBar } from "./host/status-bar";

export function activate(context: vscode.ExtensionContext): void {
  // Views are created after the services they observe; the callback reaches them once they exist.
  let views: { refresh(): void } | undefined;
  const host = new HostServices(context, () => views?.refresh());
  const files = new ScenarioFiles(host);
  const load = new LoadCommands(host, files);
  const evidence = new EvidenceCommands(host);
  const go = new GoCommands(host);
  const setup = new SetupCommands(host);
  const controlCenter = new ControlCenter(host, {
    runCustom: payload => load.runCustom(payload),
    saveScenario: payload => files.saveFromStudio(payload),
  });
  const statusBar = new StatusBar(host);
  views = { refresh: () => { controlCenter.refresh(); statusBar.update(); } };

  const commands: Readonly<Record<string, () => unknown>> = {
    openHome: () => controlCenter.open(),
    configureTarget: () => setup.configureTarget(),
    checkSetup: () => setup.checkSetup(),
    configureSlo: () => setup.configureSlo(),
    openSettings: () => setup.openSettings(),
    openWalkthrough: () => setup.openWalkthrough(),
    showLog: () => setup.showLog(),
    runSmoke: () => load.runPreset("smoke"),
    runStress: () => load.runPreset("stress"),
    runArrival: () => load.runPreset("arrival"),
    runRamp: () => load.runPreset("ramp"),
    runScenarioFile: () => load.runScenarioFile(),
    newScenarioFile: () => files.create(),
    manageSecrets: () => files.manageSecrets(),
    capacityPilot: () => load.capacityPilot(),
    websocketProbe: () => load.websocketProbe(),
    cancel: () => host.lifecycle.cancel(),
    compare: () => evidence.compare(),
    export: () => evidence.exportMarkdown(),
    exportHtml: () => evidence.exportHtml(),
    exportJson: () => evidence.exportJson(),
    importJson: () => evidence.importJson(),
    clearHistory: () => evidence.clearHistory(),
    goRace: () => go.runTask("race"),
    goBench: () => go.runTask("benchmark"),
    navigateRace: () => go.navigateRace(),
    exportSarif: () => go.exportSarif(),
    captureGoProfile: () => go.captureProfile(),
    clearProfiles: () => go.clearProfiles(),
    correlateGo: () => go.correlate(),
    runtimeProbe: () => go.runtimeProbe(),
  };
  for (const [name, run] of Object.entries(commands)) {
    context.subscriptions.push(vscode.commands.registerCommand("saturivo." + name, async () => {
      try { await run(); } catch (error) { host.fail(error); }
    }));
  }

  context.subscriptions.push(host, go, controlCenter, statusBar,
    vscode.window.registerWebviewViewProvider("saturivo.control", controlCenter, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.workspace.onDidChangeConfiguration(change => {
      if (!change.affectsConfiguration("saturivo")) return;
      try {
        host.store.setRetention(host.settings.historyRetention());
        void host.store.prune(host.settings.historyRetention()).then(() => host.reloadHistory(), error => host.fail(error));
      } catch (error) { host.fail(error); }
      views?.refresh();
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => views?.refresh()));
  void host.reloadHistory().catch(error => host.output.appendLine("History read failed: " + String(error)));
}

export function deactivate(): void { /* Every resource is owned by the extension context. */ }
