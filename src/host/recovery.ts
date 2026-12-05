import { MissingSecretError } from "../core/http-request";

/** A one-click way out of a failure, offered next to the error message. */
export type Recovery = "manageSecrets" | "checkSetup" | "openSettings" | "manageTrust";

export class UntrustedWorkspaceError extends Error {
  constructor(message: string) { super(message); this.name = "UntrustedWorkspaceError"; }
}

const SETTINGS_ERRORS = [
  /remote targets are disabled/i, /write methods are disabled/i, /invalid target url/i,
  /private or special-use remote ip/i, /only http\(s\) targets/i, /credentials inside target urls/i,
  /exceed(s)? the configured/i, /request budget/i,
];
const TOOL_ERRORS = [/could not determine k6 version/i, /\bENOENT\b/, /k6 exited/i, /spawn .*k6/i];

/** Maps an error to the action most likely to fix it, if there is one. */
export function recoveryFor(error: unknown): Recovery | undefined {
  if (error instanceof MissingSecretError) return "manageSecrets";
  if (error instanceof UntrustedWorkspaceError) return "manageTrust";
  const message = error instanceof Error ? error.message : String(error);
  if (TOOL_ERRORS.some(pattern => pattern.test(message))) return "checkSetup";
  if (SETTINGS_ERRORS.some(pattern => pattern.test(message))) return "openSettings";
  return undefined;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
