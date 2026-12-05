import * as vscode from "vscode";
import { SECRET_NAME } from "../../core/http-request";
import { parseScenarioEditorInput } from "../../core/scenario-editor";
import {
  MAX_SCENARIO_FILE_BYTES, SCENARIO_DIRECTORY, parseScenarioFile, scenarioFileName, scenarioTemplate, serializeScenarioFile,
} from "../../core/scenario-file";
import type { Scenario } from "../../core/types";
import { errorMessage } from "../recovery";
import type { HostServices } from "../services";

/** Scenario files in .saturivo/scenarios and the secrets they reference. */
export class ScenarioFiles {
  constructor(private readonly host: HostServices) {}

  private async list(): Promise<vscode.Uri[]> {
    const found = await vscode.workspace.findFiles(SCENARIO_DIRECTORY + "/*.json", undefined, 200);
    return found.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
  }

  private async read(uri: vscode.Uri): Promise<Scenario> {
    const name = vscode.workspace.asRelativePath(uri);
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.size > MAX_SCENARIO_FILE_BYTES) throw new Error("larger than " + MAX_SCENARIO_FILE_BYTES + " bytes");
      const raw: unknown = JSON.parse(Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8"));
      return parseScenarioFile(raw, this.host.settings.target(), this.host.settings.policy());
    } catch (error) {
      throw new Error(this.host.t("scenarioFileInvalid", name, errorMessage(error)), { cause: error });
    }
  }

  /** The file open in the editor when it is a scenario, otherwise a pick from the folder. */
  async pickAndParse(): Promise<Scenario | undefined> {
    const active = vscode.window.activeTextEditor?.document.uri;
    const files = await this.list();
    let uri = active && files.some(file => file.toString() === active.toString()) ? active : undefined;
    if (!uri) {
      if (!files.length) {
        const create = this.host.t("scenarioFileCreate");
        if (await vscode.window.showInformationMessage(this.host.t("scenarioFileNone"), create) === create) await this.create();
        return undefined;
      }
      const picked = await vscode.window.showQuickPick(files.map(file => ({
        label: vscode.workspace.asRelativePath(file), file })), { title: this.host.t("scenarioFilePick") });
      uri = picked?.file;
    }
    if (!uri) return undefined;
    try { return await this.read(uri); } catch (error) { this.host.fail(error); return undefined; }
  }

  private folder(): vscode.Uri {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!root) throw new Error(this.host.t("scenarioNeedsFolder"));
    return vscode.Uri.joinPath(root, ...SCENARIO_DIRECTORY.split("/"));
  }

  /** Writes a scenario file after asking before replacing an existing one. */
  private async write(fileName: string, content: string): Promise<vscode.Uri | undefined> {
    const folder = this.folder();
    const uri = vscode.Uri.joinPath(folder, fileName);
    const exists = await vscode.workspace.fs.stat(uri).then(() => true, () => false);
    if (exists && !await this.host.confirm(this.host.t("scenarioExists", vscode.workspace.asRelativePath(uri)),
      this.host.t("scenarioReplace"))) return undefined;
    await vscode.workspace.fs.createDirectory(folder);
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, "utf8"));
    await vscode.window.showTextDocument(uri, { preview: false });
    this.host.succeed(this.host.t("scenarioSaved", vscode.workspace.asRelativePath(uri)));
    return uri;
  }

  async create(): Promise<void> {
    const name = await vscode.window.showInputBox({ title: this.host.t("actionNewScenarioFile"),
      prompt: this.host.t("scenarioNamePrompt"), value: "Checkout API",
      validateInput: value => value.trim() && value.length <= 80 ? undefined : this.host.t("scenarioNamePrompt") });
    if (!name) return;
    await this.write(scenarioFileName(name.trim()), scenarioTemplate(name.trim()));
  }

  /** Saves the studio form as a file; it is validated exactly like a run. */
  async saveFromStudio(payload: unknown): Promise<void> {
    const target = this.host.settings.target();
    const scenario = parseScenarioEditorInput(payload, target, this.host.settings.policy());
    await this.write(scenarioFileName(scenario.name), serializeScenarioFile(scenario, target));
  }

  async manageSecrets(): Promise<void> {
    const { host } = this;
    const add = { label: "$(add) " + host.t("secretAdd"), name: undefined as string | undefined };
    const picked = await vscode.window.showQuickPick([add, ...host.secrets.names().map(name => ({
      label: "$(trash) " + host.t("secretRemove", name), description: "{{secret:" + name + "}}", name }))],
    { title: host.t("secretsTitle"), placeHolder: host.t("secretsHelp") });
    if (!picked) return;
    if (picked.name) {
      await host.secrets.remove(picked.name);
      host.succeed(host.t("secretRemoved", picked.name));
    } else {
      const name = await vscode.window.showInputBox({ title: host.t("secretsTitle"), prompt: host.t("secretNamePrompt"),
        validateInput: value => SECRET_NAME.test(value) ? undefined : host.t("secretNameInvalid") });
      if (!name) return;
      const value = await vscode.window.showInputBox({ title: host.t("secretsTitle"), prompt: host.t("secretValuePrompt", name),
        password: true, ignoreFocusOut: true });
      if (value === undefined || value === "") return;
      await host.secrets.store(name, value);
      host.succeed(host.t("secretSaved", name));
    }
    host.session.secretNames = host.secrets.names();
    host.session.changed();
  }
}
