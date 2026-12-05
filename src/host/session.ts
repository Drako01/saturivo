import type { GoRaceFinding } from "../core/race";
import type { RunResult } from "../core/types";
import type { ToolState } from "../ui/control-center-model";
import type { Notice } from "../ui/html";

/** What is running: load runs know their timing, other tasks only a label. */
export type RunningActivity =
  | { readonly kind: "load"; readonly label: string; readonly durationSeconds: number;
      readonly warmupSeconds: number; readonly cooldownSeconds: number; readonly startedAt: number }
  | { readonly kind: "task"; readonly label: string };

export interface ToolchainState {
  readonly k6: ToolState;
  readonly k6Version?: string;
  readonly goVersion?: string;
}

/**
 * Mutable state of one extension session. Every change notifies the views
 * (Control Center and status bar) through one listener.
 */
export class Session {
  history: readonly RunResult[] = [];
  raceFindings: readonly GoRaceFinding[] = [];
  raceWorkspace: string | undefined;
  notice: Notice | undefined;
  activity: RunningActivity | undefined;
  secretNames: readonly string[] = [];

  constructor(public toolchain: ToolchainState, private readonly onChange: () => void) {}

  get latest(): RunResult | undefined { return this.history[0]; }

  changed(): void { this.onChange(); }

  setNotice(notice: Notice | undefined): void { this.notice = notice; this.onChange(); }
}
