export type LoadModel = "constant-vus" | "constant-arrival-rate" | "ramping-vus";
export interface RampStage { readonly durationSeconds: number; readonly targetVus: number; }
import type { HttpMethod, RequestHeader } from "./http-request";
export type { HttpMethod, RequestHeader } from "./http-request";

export interface SloDefinition {
  readonly maxP95Ms?: number;
  readonly maxP99Ms?: number;
  readonly maxErrorPercent?: number;
  readonly minThroughputRps?: number;
}

export interface SloAssessment {
  readonly status: "pass" | "fail" | "inconclusive" | "not-configured";
  readonly violations: readonly string[];
}

export interface Scenario {
  readonly id: string;
  readonly name: string;
  readonly target: string;
  readonly method: HttpMethod;
  readonly model: LoadModel;
  readonly durationSeconds: number;
  readonly virtualUsers: number;
  readonly arrivalRate?: number;
  readonly maxRequests?: number;
  /** Optional bounded load phases; only the middle window informs measured SLOs. */
  readonly warmupSeconds?: number;
  readonly cooldownSeconds?: number;
  readonly slo?: SloDefinition;
  /** Explicit workload v2 for staged/ramping profiles; omitted for legacy scenarios. */
  readonly workloadVersion?: 2;
  readonly stages?: readonly RampStage[];
  /** Header values may hold {{secret:NAME}} references; resolved only for the k6 process. */
  readonly headers?: readonly RequestHeader[];
  /** Run-time only: stored evidence keeps the digest below, never the body. */
  readonly body?: string;
  readonly bodySha256?: string;
  readonly bodyBytes?: number;
}

export interface Metrics {
  readonly requests: number;
  readonly requestsPerSecond: number;
  readonly failedRate: number;
  readonly avgMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly droppedIterations: number;
  /** For phased tests, measured requests exclude warm-up/cool-down; budget uses total. */
  readonly totalRequests?: number;
  /** Configured vs. observed network request starts, only for open-loop workloads. */
  readonly targetArrivalRate?: number;
  readonly achievedArrivalRate?: number;
  /** Instrumented response status classes, omitted from legacy reports. */
  readonly statusDistribution?: Readonly<Record<"1xx" | "2xx" | "3xx" | "4xx" | "5xx" | "unknown", number>>;
}

export interface RunResult {
  readonly schemaVersion: 1 | 2;
  readonly id: string;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly engine: "k6";
  readonly scenario: Scenario;
  /** Added in the Phase 1 rollout; older schemaVersion 1 reports omit this field. */
  readonly scenarioHash?: string;
  readonly sloAssessment?: SloAssessment;
  readonly metrics: Metrics;
  readonly environment: {
    readonly platform: string;
    readonly arch: string;
    readonly node: string;
    readonly cpuCount: number;
    readonly cpuModel?: string;
    readonly totalMemoryBytes?: number;
    readonly k6Version?: string;
    /** Hash of the local load-generator identity; no raw hostname exported. */
    readonly loadHostFingerprint?: string;
    /** SHA-256 of the comparable host/toolchain environment, independent of Git SHA. */
    readonly environmentHash?: string;
    /** Source revision under test. Changes between baseline/candidate are expected. */
    readonly gitSha?: string;
  };
  readonly warnings: readonly string[];
}

export type ComparisonStatus = "improvement" | "regression" | "stable" | "inconclusive";

export interface Comparison {
  readonly status: ComparisonStatus;
  readonly comparable: boolean;
  readonly reasons: readonly string[];
  readonly deltaP95Percent: number;
  readonly deltaRpsPercent: number;
  readonly deltaFailedPercentagePoints: number;
}
