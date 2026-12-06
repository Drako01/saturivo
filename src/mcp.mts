// MCP server of Saturivo: reviews scenario files, compares saved run evidence and checks the local toolchain, offered as
// read-only tools to Lola (ArmotuSitio IDE) and any MCP client. Load tests send traffic, so they stay in the Control
// Center and the command line, where the person starts them.
import { readdir } from 'node:fs/promises';
import { defineServer, defineTool, serveStdio, ToolError, type ServerDefinition } from '@armotusitio/mcp-kit';
import { DEFAULT_TARGET } from './cli/args';
import { compareRuns } from './core/comparison';
import { redactTargetForDisplay } from './core/display-privacy';
import { readRunFile } from './core/history';
import { isWriteMethod, requestSecretNames } from './core/http-request';
import { LIMITS } from './core/limits';
import { probeLocalBinary } from './core/preflight';
import { markdownReport } from './core/report';
import { InvalidScenarioFileError, readScenarioFile, SCENARIO_DIRECTORY } from './core/scenario-file';
import type { RunResult } from './core/types';
import { isRemoteTarget, type TargetPolicy } from './core/validation';

/** The extension's version, set by the build from package.json. */
declare const __SATURIVO_VERSION__: string;

const MAX_SCENARIOS = 50;
/** Keeps the Markdown report under the kit's data budget; the result says when it was cut. */
const MAX_REPORT_CHARS = 200_000;
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
/**
 * The command line's defaults with --allow-remote and --allow-write: every other limit still applies, and the result
 * says which of the two flags a scenario needs.
 */
const WIDEST_POLICY: TargetPolicy = {
  allowRemoteTargets: true, allowWriteMethods: true,
  maxVirtualUsers: LIMITS.virtualUsers.max, maxRequests: LIMITS.maxRequests.default,
};
const PATH_PROPERTY = { type: 'string', minLength: 1, maxLength: 512 } as const;

/** A read failure without the absolute path that system errors carry. */
function readProblem(error: unknown): string {
  if (error instanceof InvalidScenarioFileError) { return error.message; }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? 'could not be read (' + code + ')' : error instanceof Error ? error.message : String(error);
}

/** What a scenario does, without header values, body or secret values. */
async function describeScenario(file: string, absolute: string) {
  try {
    const scenario = await readScenarioFile(absolute, DEFAULT_TARGET, WIDEST_POLICY);
    return {
      file, valid: true as const, name: scenario.name, method: scenario.method, model: scenario.model,
      virtualUsers: scenario.virtualUsers, durationSeconds: scenario.durationSeconds, maxRequests: scenario.maxRequests,
      target: redactTargetForDisplay(scenario.target),
      ...(scenario.slo ? { slo: scenario.slo } : {}),
      headerNames: (scenario.headers ?? []).map(header => header.name),
      secretNames: requestSecretNames(scenario),
      needs: { allowRemote: isRemoteTarget(scenario.target), allowWrite: isWriteMethod(scenario.method) },
    };
  } catch (error) {
    return { file, valid: false as const, problem: readProblem(error) };
  }
}

async function scenarioFiles(directory: string): Promise<string[]> {
  try {
    return (await readdir(directory, { withFileTypes: true }))
      .filter(entry => entry.isFile() && entry.name.endsWith('.json')).map(entry => entry.name).sort();
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') { return []; }
    throw error;
  }
}

async function readRun(file: string, absolute: string): Promise<RunResult> {
  try {
    return await readRunFile(absolute);
  } catch (error) {
    if (error instanceof SyntaxError) { throw new ToolError('EXT_SATURIVO_NOT_JSON', file + ' is not valid JSON.'); }
    if (error instanceof Error && error.message === 'File exceeds size limit') {
      throw new ToolError('EXT_SATURIVO_FILE_TOO_LARGE', file + ' is larger than 4 MB.');
    }
    throw new ToolError('EXT_SATURIVO_RESULT_INVALID', file + ' is not Saturivo run evidence (' + readProblem(error) + ').');
  }
}

const percent = (value: number): string => (value > 0 ? '+' : '') + value.toFixed(1) + '%';

interface ScenariosInput { file?: string }
interface CompareInput { baseline: string; candidate: string }

const server = defineServer({
  name: 'saturivo',
  version: __SATURIVO_VERSION__,
  // Widened until @armotusitio/mcp-kit 0.1.2, which types tool outputs for exactOptionalPropertyTypes.
  tools: [
    defineTool<ScenariosInput, Record<string, unknown>>({
      name: 'saturivo_check_scenarios',
      description:
        'Validates the load test scenario files of the project (.saturivo/scenarios/*.json, or one file) with the same rules as the Saturivo command line, and returns for each one its method, model, virtual users, duration, target (query redacted), objectives, the names of the headers and secrets it uses, and whether it needs --allow-remote or --allow-write. Header values, bodies and secrets are never returned. Nothing is run and no request is sent.',
      annotations: READ_ONLY,
      inputSchema: {
        type: 'object',
        properties: { file: { ...PATH_PROPERTY, description: 'Project-relative scenario file. Omit to check every file in .saturivo/scenarios.' } },
        additionalProperties: false,
      },
      run: async (input, context) => {
        let files: string[];
        let directory = '';
        if (input.file !== undefined) {
          files = [input.file];
        } else {
          directory = SCENARIO_DIRECTORY + '/';
          files = await scenarioFiles(await context.resolvePath(SCENARIO_DIRECTORY));
        }
        const scenarios = [];
        for (const name of files.slice(0, MAX_SCENARIOS)) {
          context.signal.throwIfAborted();
          const file = directory + name;
          scenarios.push(await describeScenario(file, await context.resolvePath(file)));
        }
        const invalid = scenarios.filter(scenario => !scenario.valid).length;
        const summary = files.length === 0
          ? 'No scenario files in ' + SCENARIO_DIRECTORY + '. Create one from the Saturivo Control Center.'
          : [
            scenarios.length + ' scenario file(s)' + (files.length > MAX_SCENARIOS ? ' (the first ' + MAX_SCENARIOS + ' of ' + files.length + ')' : '') +
              ', ' + invalid + ' invalid. Nothing was run.',
            ...scenarios.map(scenario => scenario.valid
              ? '- ' + scenario.file + ': ' + scenario.name + ', ' + scenario.method + ' ' + scenario.target + ', ' + scenario.virtualUsers +
                ' VUs, ' + scenario.durationSeconds + ' s' + (scenario.needs.allowRemote ? ', needs --allow-remote' : '') +
                (scenario.needs.allowWrite ? ', needs --allow-write' : '')
              : '- ' + scenario.file + ': invalid, ' + scenario.problem),
          ].join('\n');
        return { summary, data: { directory: SCENARIO_DIRECTORY, total: files.length, scenarios } };
      },
    }),
    defineTool<CompareInput, Record<string, unknown>>({
      name: 'saturivo_compare_results',
      description:
        'Compares two saved Saturivo runs of the project (JSON written by `saturivo run --json` or exported from the Control Center) and says whether the candidate is an improvement, a regression, stable or inconclusive, with the p95, throughput and error changes and a Markdown report. Nothing is run and no request is sent.',
      annotations: READ_ONLY,
      inputSchema: {
        type: 'object',
        properties: {
          baseline: { ...PATH_PROPERTY, description: 'Project-relative JSON of the earlier run.' },
          candidate: { ...PATH_PROPERTY, description: 'Project-relative JSON of the run to judge.' },
        },
        required: ['baseline', 'candidate'],
        additionalProperties: false,
      },
      run: async (input, context) => {
        const baseline = await readRun(input.baseline, await context.resolvePath(input.baseline));
        const candidate = await readRun(input.candidate, await context.resolvePath(input.candidate));
        const comparison = compareRuns(baseline, candidate);
        const full = markdownReport(candidate, comparison);
        const report = full.length > MAX_REPORT_CHARS ? full.slice(0, MAX_REPORT_CHARS) + '\n\n[report cut]' : full;
        const summary = [
          'Comparison of ' + candidate.scenario.name + ': ' + comparison.status + (comparison.comparable ? '' : ' (not comparable)') + '.',
          'p95 ' + baseline.metrics.p95Ms.toFixed(1) + ' -> ' + candidate.metrics.p95Ms.toFixed(1) + ' ms (' + percent(comparison.deltaP95Percent) + '), ' +
            'p99 ' + baseline.metrics.p99Ms.toFixed(1) + ' -> ' + candidate.metrics.p99Ms.toFixed(1) + ' ms, ' +
            'throughput ' + percent(comparison.deltaRpsPercent) + ', failed requests ' +
            (comparison.deltaFailedPercentagePoints > 0 ? '+' : '') + comparison.deltaFailedPercentagePoints.toFixed(2) + ' points.',
          ...comparison.reasons.map(reason => '- ' + reason),
        ].join('\n');
        return {
          summary,
          data: {
            comparison,
            baseline: { file: input.baseline, startedAt: baseline.startedAt, metrics: baseline.metrics },
            candidate: { file: input.candidate, startedAt: candidate.startedAt, metrics: candidate.metrics,
              ...(candidate.sloAssessment ? { sloAssessment: candidate.sloAssessment } : {}) },
            report,
          },
        };
      },
    }),
    defineTool<Record<string, never>, Record<string, unknown>>({
      name: 'saturivo_check_setup',
      description:
        'Checks whether k6 (needed for load tests) and Go (needed for the Go diagnostics) are installed, with their versions. It only runs `k6 version` and `go version` from the PATH; the saturivo.k6Path setting of the editor is not visible here.',
      annotations: READ_ONLY,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      run: async (_input, context) => {
        const k6 = await probeLocalBinary('k6', ['version'], context.root, context.signal);
        const go = await probeLocalBinary('go', ['version'], context.root, context.signal);
        const line = (name: string, status: { available: boolean; version?: string }) =>
          name + ': ' + (status.available ? 'installed' + (status.version ? ' (' + status.version + ')' : '') : 'not found on the PATH');
        return {
          summary: [line('k6', k6), line('Go', go), 'A k6 set in the saturivo.k6Path setting is not checked here.'].join('\n'),
          data: { k6, go },
        };
      },
    }),
  ] as unknown as ServerDefinition['tools'],
});

export default server;

if (process.argv[2] === 'mcp') {
  void serveStdio(server);
}
