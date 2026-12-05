import * as vscode from "vscode";
import type { HostServices } from "./services";

/**
 * Keeps the state visible when the Control Center is not: idle, or the
 * running task with its progress. Clicking always opens the Control Center.
 */
export class StatusBar implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem("saturivo.status", vscode.StatusBarAlignment.Left, 50);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly host: HostServices) {
    this.item.name = "Saturivo";
    this.item.command = "saturivo.openHome";
    this.update();
    this.item.show();
  }

  update(): void {
    const activity = this.host.session.activity;
    if (!activity) {
      this.stopTimer();
      this.item.text = "$(pulse) " + this.host.t("statusIdle");
      this.item.tooltip = this.host.t("statusIdleTooltip");
      this.item.backgroundColor = undefined;
      return;
    }
    let label = activity.label;
    if (activity.kind === "load") {
      const percent = Math.min(100, Math.round((Date.now() - activity.startedAt) / 10 / activity.durationSeconds));
      label += " · " + percent + "%";
      if (!this.timer) this.timer = setInterval(() => this.update(), 1000);
    }
    this.item.text = "$(sync~spin) " + this.host.t("statusRunning", label);
    const tooltip = new vscode.MarkdownString(this.host.t("statusRunningTooltip", activity.label) +
      "\n\n[$(debug-stop) " + this.host.t("actionCancel") + "](command:saturivo.cancel)");
    tooltip.isTrusted = { enabledCommands: ["saturivo.cancel"] };
    tooltip.supportThemeIcons = true;
    this.item.tooltip = tooltip;
    this.item.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  dispose(): void { this.stopTimer(); this.item.dispose(); }
}
