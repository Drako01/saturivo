import * as vscode from "vscode";
import { LIMITS } from "../core/limits";
import type { TargetPolicy } from "../core/validation";
import { resolveLanguage, type Language, type LanguageChoice, isLanguageChoice } from "../i18n";

/** Typed access to the saturivo.* settings; defaults mirror package.json. */
export class Settings {
  private get config(): vscode.WorkspaceConfiguration { return vscode.workspace.getConfiguration("saturivo"); }
  private value<T>(key: string, fallback: T): T { return this.config.get<T>(key, fallback); }

  target(): string { return this.value("target", "http://127.0.0.1:8080/"); }
  allowRemoteTargets(): boolean { return this.value("allowRemoteTargets", false); }
  allowWriteMethods(): boolean { return this.value("allowWriteMethods", false); }
  k6Path(): string { return this.value("k6Path", "k6"); }
  durationSeconds(): number { return this.value("durationSeconds", 10); }
  maxVirtualUsers(): number { return this.value("maxVirtualUsers", 100); }
  maxRequests(): number { return this.value("maxRequests", LIMITS.maxRequests.default); }
  sloMaxP95Ms(): number { return this.value("sloMaxP95Ms", 0); }
  goProfilerOrigin(): string { return this.value("goProfilerOrigin", "http://127.0.0.1:6060/"); }
  historyRetention(): number { return this.value("historyRetention", 100); }
  languageChoice(): LanguageChoice {
    const choice = this.value<unknown>("language", "auto");
    return isLanguageChoice(choice) ? choice : "auto";
  }
  language(): Language { return resolveLanguage(this.languageChoice(), vscode.env.language); }

  /** The safety policy every scenario is validated against. */
  policy(): TargetPolicy {
    return { allowRemoteTargets: this.allowRemoteTargets(), maxVirtualUsers: this.maxVirtualUsers(),
      maxRequests: this.maxRequests(), allowWriteMethods: this.allowWriteMethods() };
  }

  /** Loopback-only policy for tools that must never reach a remote host. */
  loopbackPolicy(): TargetPolicy { return { ...this.policy(), allowRemoteTargets: false, allowWriteMethods: false }; }

  async update(key: "target" | "sloMaxP95Ms", value: string | number): Promise<void> {
    await this.config.update(key, value, vscode.ConfigurationTarget.Workspace);
  }

  async updateLanguage(choice: LanguageChoice): Promise<void> {
    await this.config.update("language", choice, vscode.ConfigurationTarget.Global);
  }
}
