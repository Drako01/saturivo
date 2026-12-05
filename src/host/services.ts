import * as vscode from "vscode";
import { HistoryStore } from "../core/history";
import { translate, type MessageKey } from "../i18n";
import { RunLifecycle, isCancellation } from "../run-lifecycle";
import { errorMessage, recoveryFor, UntrustedWorkspaceError, type Recovery } from "./recovery";
import { SecretVault } from "./secrets";
import { Session, type RunningActivity, type ToolchainState } from "./session";
import { Settings } from "./settings";

const TOOLCHAIN_KEY = "saturivo.toolchain";
const RECOVERY_COMMANDS: Readonly<Record<Recovery, readonly [MessageKey, string, ...unknown[]]>> = {
  manageSecrets: ["actionManageSecrets", "saturivo.manageSecrets"],
  checkSetup: ["errorCheckSetup", "saturivo.checkSetup"],
  openSettings: ["errorOpenSettings", "workbench.action.openSettings", "saturivo"],
  manageTrust: ["errorManageTrust", "workbench.trust.manage"],
};

/** Controls a running task: what the views show while it works. */
export interface TaskControl {
  readonly signal: AbortSignal;
  /** Call after every confirmation, right before work that has an effect starts. */
  begin(activity: RunningActivity): void;
}

/**
 * Everything a command needs, injected once. It owns the run lifecycle, so
 * trust checks, progress, cancellation and error reporting are written once.
 */
export class HostServices implements vscode.Disposable {
  readonly settings = new Settings();
  readonly lifecycle = new RunLifecycle();
  readonly output = vscode.window.createOutputChannel("Saturivo");
  readonly storageDir: string;
  readonly store: HistoryStore;
  readonly secrets: SecretVault;
  readonly session: Session;

  constructor(readonly context: vscode.ExtensionContext, onChange: () => void) {
    this.storageDir = context.storageUri?.fsPath ?? context.globalStorageUri.fsPath;
    this.store = new HistoryStore(this.storageDir, this.settings.historyRetention());
    this.secrets = new SecretVault(context.secrets, context.globalState);
    const saved = context.workspaceState.get<ToolchainState>(TOOLCHAIN_KEY);
    this.session = new Session(saved && ["available", "missing"].includes(saved.k6) ? saved : { k6: "unknown" }, onChange);
    this.session.secretNames = this.secrets.names();
  }

  t(key: MessageKey, ...args: readonly (string | number)[]): string {
    return translate(this.settings.language(), key, ...args);
  }

  get busy(): boolean { return this.lifecycle.busy; }

  requireTrusted(): void {
    if (!vscode.workspace.isTrusted) throw new UntrustedWorkspaceError(this.t("untrusted"));
  }

  async rememberToolchain(toolchain: ToolchainState): Promise<void> {
    this.session.toolchain = toolchain;
    await this.context.workspaceState.update(TOOLCHAIN_KEY, toolchain);
    this.session.changed();
  }

  /**
   * Runs one exclusive task. Confirmation dialogs happen inside it, so two
   * commands can never both pass their checks; failures are reported once,
   * with a recovery action when one applies.
   */
  async task(work: (control: TaskControl) => Promise<void>, options: { readonly trusted?: boolean } = {}): Promise<void> {
    if (this.busy) {
      void vscode.window.showInformationMessage("Saturivo: " + this.t("reasonBusy"));
      return;
    }
    await this.lifecycle.withBusy(async signal => {
      try {
        if (options.trusted !== false) this.requireTrusted();
        await work({
          signal,
          begin: activity => {
            this.session.activity = activity;
            this.session.notice = undefined;
            this.session.changed();
          },
        });
      } catch (error) {
        this.fail(error, signal);
      } finally {
        this.session.activity = undefined;
      }
    }, () => this.session.changed());
  }

  /** Reports a failure in the panel, the log and a notification with its way out. */
  fail(error: unknown, signal?: AbortSignal): void {
    if (signal && isCancellation(error, signal)) {
      this.session.setNotice({ tone: "info", text: this.t("cancelled") });
      return;
    }
    const message = errorMessage(error);
    this.output.appendLine("[error] " + message);
    this.session.setNotice({ tone: "error", text: message });
    const recovery = recoveryFor(error);
    const [label, command, ...args] = recovery ? RECOVERY_COMMANDS[recovery] : [undefined, undefined];
    const actions = [...(label ? [this.t(label)] : []), this.t("errorShowLog")];
    void vscode.window.showErrorMessage("Saturivo: " + message, ...actions).then(choice => {
      if (choice === this.t("errorShowLog")) this.output.show(true);
      else if (choice && command) void vscode.commands.executeCommand(command, ...args);
    });
  }

  succeed(text: string): void {
    this.output.appendLine(text);
    this.session.setNotice({ tone: "success", text });
  }

  async reloadHistory(): Promise<void> {
    this.session.history = await this.store.list();
    this.session.changed();
  }

  async showDocument(content: string, language: "markdown" | "plaintext" = "markdown"): Promise<void> {
    const document = await vscode.workspace.openTextDocument({ content, language });
    await vscode.window.showTextDocument(document, { preview: false });
  }

  /** Asks for a modal confirmation; true only for the explicit approval button. */
  async confirm(message: string, approve: string): Promise<boolean> {
    return (await vscode.window.showWarningMessage(message, { modal: true }, approve)) === approve;
  }

  /** A save location next to the first workspace folder, or in extension storage. */
  async saveLocation(fileName: string, filters: Readonly<Record<string, string[]>>, saveLabel: string): Promise<vscode.Uri | undefined> {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri ?? this.context.globalStorageUri;
    return vscode.window.showSaveDialog({ defaultUri: vscode.Uri.joinPath(folder, fileName), filters: { ...filters }, saveLabel });
  }

  /** The single folder, or the one the user picks in a multi-root workspace. */
  async chooseFolder(title: MessageKey): Promise<string | undefined> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (folders.length <= 1) return folders[0]?.uri.fsPath;
    const picked = await vscode.window.showQuickPick(
      folders.map(folder => ({ label: folder.name, description: folder.uri.fsPath, value: folder.uri.fsPath })),
      { title: this.t(title), placeHolder: this.t(title) });
    return picked?.value;
  }

  dispose(): void { this.lifecycle.cancel(); this.output.dispose(); }
}
