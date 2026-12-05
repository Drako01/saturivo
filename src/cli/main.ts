#!/usr/bin/env node
/**
 * `saturivo` for terminals and CI: runs a scenario file with the same
 * validation, limits and evidence as the extension, and maps the objective
 * to an exit code a pipeline can gate on.
 */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { readBoundedRegularTextFile } from "../core/bounded-file";
import { CancelledError } from "../core/cancelled-error";
import { compareRuns } from "../core/comparison";
import { migrateImportedRun } from "../core/history";
import { MissingSecretError, requestSecretNames } from "../core/http-request";
import { junitReport } from "../core/junit";
import { runK6 } from "../core/k6";
import { markdownReport } from "../core/report";
import { MAX_SCENARIO_FILE_BYTES, parseScenarioFile } from "../core/scenario-file";
import type { RunResult, Scenario } from "../core/types";
import { saturivoVersion } from "../core/version";
import { runReportHtml } from "../ui/report-html";
import {
  EXIT, exitCodeFor, parseCli, secretsFromEnvironment, SECRET_ENV_PREFIX, USAGE, UsageError,
  targetPolicy, type CliCommand, type RunOptions,
} from "./args";

interface Io {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  readonly env: NodeJS.ProcessEnv;
  readonly signal: AbortSignal;
}

async function loadScenario(file: string, options: RunOptions): Promise<Scenario> {
  const text = await readBoundedRegularTextFile(resolve(file), MAX_SCENARIO_FILE_BYTES);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new UsageError(file + " is not valid JSON"); }
  try {
    return parseScenarioFile(raw, options.target, targetPolicy(options));
  } catch (error) {
    throw new UsageError(file + ": " + (error instanceof Error ? error.message : String(error)));
  }
}

async function readBaseline(file: string): Promise<RunResult> {
  try {
    return migrateImportedRun(JSON.parse(await readBoundedRegularTextFile(resolve(file), 4_000_000)) as unknown);
  } catch (error) {
    throw new UsageError("--baseline " + file + ": " + (error instanceof Error ? error.message : String(error)));
  }
}

async function write(file: string, content: string): Promise<void> {
  await mkdir(dirname(resolve(file)), { recursive: true });
  await writeFile(resolve(file), content, "utf8");
}

async function run(command: Extract<CliCommand, { kind: "run" }>, io: Io): Promise<number> {
  const scenario = await loadScenario(command.file, command.options);
  const baseline = command.baseline ? await readBaseline(command.baseline) : undefined;
  const names = requestSecretNames(scenario);
  const secrets = secretsFromEnvironment(names, io.env);
  const missing = names.find(name => !secrets.has(name));
  if (missing) throw new UsageError("Set " + SECRET_ENV_PREFIX + missing + ": the scenario references {{secret:" + missing + "}}");
  io.err("saturivo: running " + scenario.name + " (" + scenario.method + ", " + scenario.virtualUsers + " VUs, " +
    scenario.durationSeconds + " s)");
  const storage = await mkdtemp(join(tmpdir(), "saturivo-"));
  let result: RunResult;
  try {
    result = await runK6(scenario, targetPolicy(command.options), command.options.k6Path, storage, io.signal,
      process.cwd(), secrets);
  } finally {
    await rm(storage, { recursive: true, force: true });
  }
  const comparison = baseline ? compareRuns(baseline, result) : undefined;
  const { outputs } = command;
  if (outputs.json) await write(outputs.json, JSON.stringify(result, null, 2) + "\n");
  if (outputs.markdown) await write(outputs.markdown, markdownReport(result, comparison));
  if (outputs.html) await write(outputs.html, runReportHtml(result, baseline, baseline ? [result, baseline] : [result], command.options.language));
  if (outputs.junit) await write(outputs.junit, junitReport(result));
  const status = result.sloAssessment?.status ?? "not-configured";
  const m = result.metrics;
  io.out("P95 " + m.p95Ms.toFixed(2) + " ms · P99 " + m.p99Ms.toFixed(2) + " ms · " + m.requestsPerSecond.toFixed(2) +
    " req/s · errors " + (m.failedRate * 100).toFixed(2) + "% · " + m.requests + " requests");
  if (comparison) io.out("Baseline: " + (comparison.comparable ? "comparable" : "not comparable") + " · " + comparison.status);
  io.out("Objective: " + status);
  for (const violation of result.sloAssessment?.violations ?? []) io.out("  - " + violation);
  for (const warning of result.warnings) io.err("warning: " + warning);
  return exitCodeFor(status);
}

export async function main(argv: readonly string[], io: Io): Promise<number> {
  try {
    const command = parseCli(argv);
    switch (command.kind) {
      case "help": io.out(USAGE); return EXIT.ok;
      case "version": io.out(saturivoVersion()); return EXIT.ok;
      case "validate": {
        const scenario = await loadScenario(command.file, command.options);
        io.out("valid: " + scenario.name + " (" + scenario.method + " " + scenario.model + ", " + scenario.virtualUsers +
          " VUs, " + scenario.durationSeconds + " s)");
        return EXIT.ok;
      }
      case "run": return await run(command, io);
    }
  } catch (error) {
    if (error instanceof CancelledError) { io.err("saturivo: cancelled"); return EXIT.cancelled; }
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof UsageError || error instanceof MissingSecretError) {
      io.err("saturivo: " + message);
      if (error instanceof UsageError && /command|argument|option/i.test(message)) io.err("Run saturivo --help for usage.");
      return EXIT.usage;
    }
    io.err("saturivo: " + message);
    return EXIT.execution;
  }
}

if (require.main === module) {
  const controller = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => controller.abort());
  void main(process.argv.slice(2), {
    out: line => process.stdout.write(line + "\n"),
    err: line => process.stderr.write(line + "\n"),
    env: process.env,
    signal: controller.signal,
  }).then(code => { process.exitCode = code; });
}
