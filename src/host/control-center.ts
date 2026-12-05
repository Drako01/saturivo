import * as vscode from "vscode";
import { fingerprintScenario } from "../core/fingerprint";
import { assertLiteralLoopback } from "../core/capacity";
import { assertAllowedTarget } from "../core/validation";
import { isLanguageChoice, type Language } from "../i18n";
import { CONTROL_ACTIONS, isControlAction, type ControlFacts } from "../ui/control-center-model";
import { dashboard, dashboardRegions, REGION_IDS, type DashboardState, type Regions } from "../ui/html";
import type { HostServices } from "./services";

/** A webview request with exactly the given properties, or undefined. */
function request(value: unknown, ...keys: readonly string[]): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every(key => own.includes(key)) ? value as Record<string, unknown> : undefined;
}

export interface StudioHandlers {
  runCustom(payload: unknown): Promise<void>;
  saveScenario(payload: unknown): Promise<void>;
}

/**
 * The Control Center editor tab. The Activity Bar view is only a launcher;
 * the dashboard lives in a full editor tab. Updates send only the regions
 * whose HTML changed.
 */
export class ControlCenter implements vscode.WebviewViewProvider, vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private launcher: vscode.WebviewView | undefined;
  private rendered: Regions | undefined;
  private renderedLanguage: Language | undefined;

  constructor(private readonly host: HostServices, private readonly studio: StudioHandlers) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.launcher = view;
    view.webview.options = { enableScripts: false };
    view.webview.html = "<!doctype html><html><head><meta charset='UTF-8'><meta http-equiv='Content-Security-Policy' content=\"default-src 'none'\"></head><body><p>" +
      this.host.t("editorLauncher").replace(/[<>&]/g, "") + "</p></body></html>";
    view.onDidChangeVisibility(() => { if (view.visible) void this.open(); }, undefined, this.host.context.subscriptions);
    if (view.visible) void this.open();
  }

  async open(): Promise<void> {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Active);
    } else {
      const panel = vscode.window.createWebviewPanel("saturivo.dashboard", this.host.t("title"), vscode.ViewColumn.Active,
        { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [] });
      panel.iconPath = vscode.Uri.joinPath(this.host.context.extensionUri, "media", "saturivo-icon.png");
      this.panel = panel;
      panel.webview.onDidReceiveMessage(raw => this.receive(raw), undefined, this.host.context.subscriptions);
      panel.onDidDispose(() => {
        if (this.panel === panel) { this.panel = undefined; this.rendered = undefined; }
      }, undefined, this.host.context.subscriptions);
      this.refresh();
    }
    // Close only the transient launcher sidebar, never the user's Explorer or Search.
    if (this.launcher?.visible) await vscode.commands.executeCommand("workbench.action.closeSidebar");
  }

  facts(): ControlFacts {
    const { host } = this;
    const target = host.settings.target();
    let targetValid = true;
    try { assertAllowedTarget(target, host.settings.policy()); } catch { targetValid = false; }
    let targetLoopback = false;
    try { assertLiteralLoopback(target); targetLoopback = true; } catch { /* not a literal loopback URL */ }
    const history = host.session.history;
    const latest = history[0];
    const print = latest ? fingerprintScenario(latest.scenario) : undefined;
    return {
      trusted: vscode.workspace.isTrusted, busy: host.busy, k6: host.session.toolchain.k6, targetValid,
      runs: history.length, comparable: !!print && history.slice(1).some(run => fingerprintScenario(run.scenario) === print),
      raceFindings: host.session.raceFindings.length > 0, sloConfigured: host.settings.sloMaxP95Ms() > 0, targetLoopback,
    };
  }

  private state(): DashboardState {
    const { host } = this;
    const { session, settings } = host;
    const activity = session.activity;
    return {
      language: settings.language(), languageChoice: settings.languageChoice(), target: settings.target(),
      ...(vscode.env.remoteName ? { remoteName: vscode.env.remoteName } : {}),
      facts: this.facts(), history: session.history,
      ...(session.latest ? { latest: session.latest } : {}),
      ...(session.notice ? { notice: session.notice } : {}),
      ...(activity ? { activity: activity.kind === "load" ? { ...activity, elapsedMs: Date.now() - activity.startedAt } : activity } : {}),
      toolchain: { ...(session.toolchain.k6Version ? { k6: session.toolchain.k6Version } : {}),
        ...(session.toolchain.goVersion ? { go: session.toolchain.goVersion } : {}) },
      secretNames: session.secretNames, allowRemoteTargets: settings.allowRemoteTargets(),
      allowWriteMethods: settings.allowWriteMethods(), durationSeconds: settings.durationSeconds(),
      maxVirtualUsers: settings.maxVirtualUsers(), maxRequests: settings.maxRequests(), sloMaxP95Ms: settings.sloMaxP95Ms(),
    };
  }

  refresh(): void {
    void vscode.commands.executeCommand("setContext", "saturivo.busy", this.host.busy);
    const panel = this.panel;
    if (!panel) return;
    const state = this.state();
    // A language change rewrites static text too (tabs, footer), so it reloads the page.
    if (!this.rendered || this.renderedLanguage !== state.language) {
      panel.title = this.host.t("title");
      panel.webview.html = dashboard(state);
      this.rendered = dashboardRegions(state);
      this.renderedLanguage = state.language;
      return;
    }
    const next = dashboardRegions(state);
    const changed = Object.fromEntries(REGION_IDS.filter(id => next[id] !== this.rendered?.[id]).map(id => [id, next[id]]));
    this.rendered = next;
    if (Object.keys(changed).length) void panel.webview.postMessage({ type: "regions", regions: changed });
  }

  private receive(raw: unknown): void {
    const action = request(raw, "action")?.action;
    if (isControlAction(action)) {
      void vscode.commands.executeCommand(CONTROL_ACTIONS[action]);
      return;
    }
    const language = request(raw, "language")?.language;
    if (isLanguageChoice(language)) {
      void this.host.settings.updateLanguage(language).then(undefined, error => this.host.fail(error));
      return;
    }
    const studio = request(raw, "action", "payload");
    if (studio?.action === "runCustom") void this.studio.runCustom(studio.payload).catch(error => this.host.fail(error));
    else if (studio?.action === "saveScenario") void this.studio.saveScenario(studio.payload).catch(error => this.host.fail(error));
  }

  dispose(): void { this.panel?.dispose(); }
}
