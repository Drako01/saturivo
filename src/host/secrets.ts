import type * as vscode from "vscode";
import { MissingSecretError, SECRET_NAME } from "../core/http-request";

const KEY_PREFIX = "saturivo.secret.";
const INDEX_KEY = "saturivo.secretNames";

/**
 * Named secrets for request headers and bodies. Values live only in VS Code
 * secret storage; the list of names (not values) is kept so the UI can offer
 * them without reading any secret.
 */
export class SecretVault {
  constructor(private readonly storage: vscode.SecretStorage, private readonly index: vscode.Memento) {}

  names(): readonly string[] {
    const stored = this.index.get<unknown>(INDEX_KEY, []);
    return Array.isArray(stored) ? stored.filter((name): name is string => typeof name === "string" && SECRET_NAME.test(name)).sort() : [];
  }

  async store(name: string, value: string): Promise<void> {
    if (!SECRET_NAME.test(name)) throw new Error("Invalid secret name");
    await this.storage.store(KEY_PREFIX + name, value);
    await this.index.update(INDEX_KEY, [...new Set([...this.names(), name])].sort());
  }

  async remove(name: string): Promise<void> {
    await this.storage.delete(KEY_PREFIX + name);
    await this.index.update(INDEX_KEY, this.names().filter(existing => existing !== name));
  }

  /** Values for the given names; fails closed on the first missing one. */
  async resolve(names: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const values = new Map<string, string>();
    for (const name of names) {
      const value = await this.storage.get(KEY_PREFIX + name);
      if (value === undefined) throw new MissingSecretError(name);
      values.set(name, value);
    }
    return values;
  }
}
