import * as vscode from "vscode";
import { compareRuns } from "../../core/comparison";
import { fingerprintScenario } from "../../core/fingerprint";
import { isStoredRun, migrateImportedRun } from "../../core/history";
import { markdownReport } from "../../core/report";
import { compareTrialGroups } from "../../core/statistics";
import type { RunResult } from "../../core/types";
import { confirmWhileActive } from "../../consent-gate";
import { runReportHtml } from "../../ui/report-html";
import type { HostServices } from "../services";

const MAX_IMPORT_BYTES = 100_000;

export class EvidenceCommands {
  constructor(private readonly host: HostServices) {}

  private latest(): RunResult | undefined {
    const latest = this.host.session.latest;
    if (!latest) void vscode.window.showInformationMessage("Saturivo: " + this.host.t("runFirst"));
    return latest;
  }

  /** The most recent other run with the same workload, used as the default baseline. */
  private matchingBaseline(latest: RunResult): RunResult | undefined {
    const print = fingerprintScenario(latest.scenario);
    return this.host.session.history.find(run => run.id !== latest.id && fingerprintScenario(run.scenario) === print);
  }

  async compare(): Promise<void> {
    const { host } = this;
    const items = await host.store.list(40);
    const latest = items[0];
    if (!latest || items.length < 2) {
      void vscode.window.showInformationMessage("Saturivo: " + host.t("compareRequiresTwo"));
      return;
    }
    const print = fingerprintScenario(latest.scenario);
    const selection = await vscode.window.showQuickPick(items.slice(1).map(run => ({
      label: run.scenario.name + " · " + new Date(run.startedAt).toLocaleString(),
      description: "P95 " + run.metrics.p95Ms.toFixed(2) + " ms",
      detail: fingerprintScenario(run.scenario) === print ? host.t("compatibleBaseline") : host.t("incompatibleBaseline"),
      run,
    })), { title: host.t("chooseBaseline"), placeHolder: host.t("chooseBaselineHelp"), matchOnDescription: true, matchOnDetail: true });
    if (!selection) return;
    const baseline = selection.run;
    const result = compareRuns(baseline, latest);
    // Statistics only for the latest non-overlapping 3+3 groups with the chosen baseline in the older group.
    const matching = items.filter(item => fingerprintScenario(item.scenario) === print);
    const trials = matching.length >= 6 && matching.slice(3, 6).some(item => item.id === baseline.id)
      ? compareTrialGroups(matching.slice(3, 6), matching.slice(0, 3)) : undefined;
    await host.showDocument(markdownReport(latest, result, trials));
    host.session.setNotice({ tone: "info", text: host.t("compareStatus", result.status) });
  }

  private async writeExport(fileName: string, filters: Record<string, string[]>, label: string, content: string): Promise<void> {
    const uri = await this.host.saveLocation(fileName, filters, label);
    if (!uri) return;
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, "utf8"));
    this.host.succeed(this.host.t("reportExported", vscode.workspace.asRelativePath(uri)));
  }

  async exportMarkdown(): Promise<void> {
    const latest = this.latest();
    if (latest) await this.writeExport("saturivo-report.md", { Markdown: ["md"] }, this.host.t("reportSaveLabel"), markdownReport(latest));
  }

  async exportHtml(): Promise<void> {
    const latest = this.latest();
    if (!latest) return;
    const html = runReportHtml(latest, this.matchingBaseline(latest), this.host.session.history, this.host.settings.language());
    await this.writeExport("saturivo-report.html", { HTML: ["html"] }, this.host.t("htmlSaveLabel"), html);
  }

  async exportJson(): Promise<void> {
    const { host } = this;
    const latest = this.latest();
    if (!latest) return;
    // JSON stays lossless for re-import, so it may disclose query values and host identity.
    if (!await host.confirm(host.t("exportJsonDisclosure"), host.t("exportJsonConfirm"))) return;
    await this.writeExport("saturivo-run.json", { JSON: ["json"] }, host.t("jsonSaveLabel"), JSON.stringify(latest, null, 2));
  }

  async importJson(): Promise<void> {
    const { host } = this;
    if (host.busy) return;
    const uri = (await vscode.window.showOpenDialog({ canSelectMany: false, canSelectFiles: true, canSelectFolders: false,
      openLabel: host.t("actionImportJson"), filters: { JSON: ["json"] } }))?.[0];
    if (!uri) return;
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.size <= 0 || stat.size > MAX_IMPORT_BYTES) throw new Error(host.t("importInvalid"));
    let candidate: unknown;
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      if (bytes.byteLength > MAX_IMPORT_BYTES) throw new Error("too large");
      candidate = JSON.parse(Buffer.from(bytes).toString("utf8"));
    } catch { throw new Error(host.t("importInvalid")); }
    if (!isStoredRun(candidate)) throw new Error(host.t("importInvalid"));
    await host.store.save(migrateImportedRun(candidate));
    await host.reloadHistory();
    host.succeed(host.t("importSuccess"));
  }

  async clearHistory(): Promise<void> {
    const { host } = this;
    await host.task(async ({ signal }) => {
      if (!await confirmWhileActive(signal, () => host.confirm(host.t("historyClearWarning"), host.t("historyClearConfirm")))) return;
      const deleted = await host.store.clear();
      await host.reloadHistory();
      host.succeed(host.t("historyCleared", deleted));
    }, { trusted: false });
  }
}
