import * as vscode from "vscode";
import { redactTargetForDisplay } from "../../core/display-privacy";
import { escapeMarkdownInline } from "../../core/markdown-safety";
import { checkLocalToolchain, type ToolStatus } from "../../core/preflight";
import { assertAllowedTarget } from "../../core/validation";
import { errorMessage } from "../recovery";
import type { HostServices } from "../services";

export const WALKTHROUGH_ID = "armotusitio.saturivo#saturivo.gettingStarted";
const K6_INSTALL_URL = "https://grafana.com/docs/k6/latest/set-up/install-k6/";

export class SetupCommands {
  constructor(private readonly host: HostServices) {}

  /** Version-only probes and the URL policy; no traffic reaches the target. */
  async checkSetup(): Promise<void> {
    const { host } = this;
    await host.task(async control => {
      control.begin({ kind: "task", label: host.t("preflightRunning") });
      const tools = await checkLocalToolchain(host.settings.k6Path(), host.storageDir, control.signal);
      if (control.signal.aborted) return;
      const target = host.settings.target();
      let targetAllowed = true;
      try { assertAllowedTarget(target, host.settings.policy()); } catch { targetAllowed = false; }
      await host.rememberToolchain({ k6: tools.k6.available ? "available" : "missing",
        ...(tools.k6.version ? { k6Version: tools.k6.version } : {}), ...(tools.go.version ? { goVersion: tools.go.version } : {}) });
      const label = (status: ToolStatus): string => status.available
        ? host.t("preflightAvailable") + (status.version ? " — " + escapeMarkdownInline(status.version) : "")
        : host.t("preflightUnavailable");
      await host.showDocument(["# Saturivo — " + host.t("preflightTitle"), "",
        "- **k6:** " + label(tools.k6),
        "- **Go:** " + label(tools.go) + " (" + host.t("preflightGoOptional") + ")",
        "- **" + host.t("preflightTarget") + ":** " + (targetAllowed ? host.t("targetAllowed") : host.t("targetBlocked")),
        "- **URL:** " + escapeMarkdownInline(redactTargetForDisplay(target)), "",
        host.t("preflightNoTraffic"), "", host.t("preflightInstallHelp"), K6_INSTALL_URL, ""].join("\n"));
      if (tools.k6.available && targetAllowed) host.succeed(host.t("preflightReady"));
      else host.session.setNotice({ tone: "warning", text: host.t("preflightNeedsAttention") });
    });
  }

  async configureTarget(): Promise<void> {
    const { host } = this;
    const policy = host.settings.policy();
    const input = await vscode.window.showInputBox({
      title: host.t("actionConfigureTarget"), prompt: host.t("targetPrompt"), value: host.settings.target(),
      placeHolder: "http://127.0.0.1:8080/health",
      validateInput: value => { try { assertAllowedTarget(value, policy); return undefined; } catch (error) { return errorMessage(error); } },
    });
    if (input === undefined) return;
    assertAllowedTarget(input, policy);
    await host.settings.update("target", input);
    host.session.setNotice(undefined);
  }

  async configureSlo(): Promise<void> {
    const { host } = this;
    const value = await vscode.window.showInputBox({
      title: host.t("actionConfigureSlo"), prompt: host.t("sloPrompt"), value: String(host.settings.sloMaxP95Ms()),
      validateInput: input => {
        const parsed = Number(input);
        return Number.isFinite(parsed) && (parsed === 0 || parsed >= 1 && parsed <= 120_000) ? undefined : host.t("sloInvalid");
      },
    });
    if (value === undefined) return;
    await host.settings.update("sloMaxP95Ms", Number(value));
  }

  openSettings(): Thenable<unknown> {
    return vscode.commands.executeCommand("workbench.action.openSettings", "@ext:armotusitio.saturivo");
  }

  openWalkthrough(): Thenable<unknown> {
    return vscode.commands.executeCommand("workbench.action.openWalkthrough", WALKTHROUGH_ID, false);
  }

  showLog(): void { this.host.output.show(true); }
}
