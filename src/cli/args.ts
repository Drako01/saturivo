/**
 * Command-line contract of `saturivo`. Parsing is pure so the contract is
 * tested without starting k6; anything that widens what is sent (remote
 * hosts, write methods) needs an explicit flag.
 */
import { parseArgs } from "node:util";
import { isLanguageChoice, type Language } from "../i18n";
import { LIMITS } from "../core/limits";
import type { TargetPolicy } from "../core/validation";

export const EXIT = {
  /** The objective passed, or none was configured. */
  ok: 0,
  sloFailed: 1,
  inconclusive: 2,
  usage: 3,
  execution: 4,
  cancelled: 130,
} as const;

export interface Outputs {
  readonly json?: string;
  readonly markdown?: string;
  readonly html?: string;
  readonly junit?: string;
}

export type CliCommand =
  | { readonly kind: "help" }
  | { readonly kind: "version" }
  | { readonly kind: "validate"; readonly file: string; readonly options: RunOptions }
  | { readonly kind: "run"; readonly file: string; readonly options: RunOptions; readonly outputs: Outputs;
      readonly baseline?: string };

export interface RunOptions {
  readonly target: string;
  readonly allowRemoteTargets: boolean;
  readonly allowWriteMethods: boolean;
  readonly maxVirtualUsers: number;
  readonly maxRequests: number;
  readonly k6Path: string;
  readonly language: Language;
}

export class UsageError extends Error {
  constructor(message: string) { super(message); this.name = "UsageError"; }
}

export const DEFAULT_TARGET = "http://127.0.0.1:8080/";
/** Secrets referenced as {{secret:NAME}} are read from SATURIVO_SECRET_NAME. */
export const SECRET_ENV_PREFIX = "SATURIVO_SECRET_";

export const USAGE = `Usage:
  saturivo run <scenario.json> [options]
  saturivo validate <scenario.json> [options]
  saturivo --version | --help

Options:
  --target <url>          Target used when the file has none (default ${DEFAULT_TARGET}).
  --allow-remote          Allow hosts other than localhost, 127.0.0.1 and [::1].
  --allow-write           Allow POST, PUT, PATCH and DELETE.
  --max-vus <n>           Ceiling on virtual users (1-${LIMITS.virtualUsers.max}, default ${LIMITS.virtualUsers.max}).
  --max-requests <n>      Request budget for the run (default ${LIMITS.maxRequests.default}).
  --k6 <path>             k6 executable (default k6).
  --json <file>           Write the run evidence as JSON.
  --markdown <file>       Write a Markdown report (use $GITHUB_STEP_SUMMARY in GitHub Actions).
  --html <file>           Write a standalone HTML report.
  --junit <file>          Write a JUnit XML report.
  --baseline <file>       A previous --json result to compare against.
  --language <en|es|pt-br>  Language of the HTML report (default en).

Secrets: a header or body value {{secret:NAME}} is read from the SATURIVO_SECRET_NAME
environment variable. A missing secret stops the run before any request is sent.

Exit codes: 0 objective passed or not configured, 1 objective failed, 2 inconclusive,
3 invalid usage or scenario, 4 execution error, 130 cancelled.`;

function integer(raw: string | undefined, name: string, min: number, max: number, fallback: number): number {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new UsageError("--" + name + " must be an integer between " + min + " and " + max);
  }
  return value;
}

export function parseCli(argv: readonly string[]): CliCommand {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv], allowPositionals: true, strict: true,
      options: {
        help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" },
        target: { type: "string" }, "allow-remote": { type: "boolean" }, "allow-write": { type: "boolean" },
        "max-vus": { type: "string" }, "max-requests": { type: "string" }, k6: { type: "string" },
        json: { type: "string" }, markdown: { type: "string" }, html: { type: "string" }, junit: { type: "string" },
        baseline: { type: "string" }, language: { type: "string" },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const { values, positionals } = parsed;
  if (values.help) return { kind: "help" };
  if (values.version) return { kind: "version" };
  const [command, file, ...extra] = positionals;
  if (command !== "run" && command !== "validate") throw new UsageError(command ? "Unknown command: " + command : "Missing command");
  if (!file) throw new UsageError("Missing scenario file");
  if (extra.length) throw new UsageError("Unexpected argument: " + extra[0]);
  const language = values.language ?? "en";
  if (!isLanguageChoice(language) || language === "auto") throw new UsageError("--language must be en, es or pt-br");
  const options: RunOptions = {
    target: values.target ?? DEFAULT_TARGET,
    allowRemoteTargets: values["allow-remote"] === true,
    allowWriteMethods: values["allow-write"] === true,
    maxVirtualUsers: integer(values["max-vus"], "max-vus", LIMITS.virtualUsers.min, LIMITS.virtualUsers.max, LIMITS.virtualUsers.max),
    maxRequests: integer(values["max-requests"], "max-requests", LIMITS.maxRequests.min, LIMITS.maxRequests.max, LIMITS.maxRequests.default),
    k6Path: values.k6 ?? "k6",
    language,
  };
  if (command === "validate") {
    const ignored = (["json", "markdown", "html", "junit", "baseline"] as const).find(key => values[key] !== undefined);
    if (ignored) throw new UsageError("--" + ignored + " only applies to run");
    return { kind: "validate", file, options };
  }
  const outputs: Outputs = {
    ...(values.json ? { json: values.json } : {}), ...(values.markdown ? { markdown: values.markdown } : {}),
    ...(values.html ? { html: values.html } : {}), ...(values.junit ? { junit: values.junit } : {}),
  };
  return { kind: "run", file, options, outputs, ...(values.baseline ? { baseline: values.baseline } : {}) };
}

/** Exactly the secrets the scenario names, read from the environment. Missing ones stay missing (fail closed later). */
export function secretsFromEnvironment(names: readonly string[], env: NodeJS.ProcessEnv): ReadonlyMap<string, string> {
  const secrets = new Map<string, string>();
  for (const name of names) {
    const value = env[SECRET_ENV_PREFIX + name];
    if (value !== undefined) secrets.set(name, value);
  }
  return secrets;
}

/** The validation policy the flags select; nothing wider than what was asked for. */
export function targetPolicy(options: RunOptions): TargetPolicy {
  return { allowRemoteTargets: options.allowRemoteTargets, allowWriteMethods: options.allowWriteMethods,
    maxVirtualUsers: options.maxVirtualUsers, maxRequests: options.maxRequests };
}

const EXIT_BY_SLO_STATUS: Partial<Record<string, number>> = { fail: EXIT.sloFailed, inconclusive: EXIT.inconclusive };

/** Pass, no objective or no assessment all exit 0. */
export function exitCodeFor(status: "pass" | "fail" | "inconclusive" | "not-configured" | undefined): number {
  return (status && EXIT_BY_SLO_STATUS[status]) ?? EXIT.ok;
}
