# Architecture — Saturivo

Saturivo orchestrates proven engines (Grafana k6, the Go toolchain) instead of implementing its own load
generator. The code is split into layers with dependencies pointing inward: the core knows nothing about
VS Code, and the same core runs inside the extension and in the `saturivo` command line.

```text
               VS Code extension                          Terminal / CI
  ┌───────────────────────────────────────────┐   ┌────────────────────────┐
  │ src/extension.ts   command table, wiring  │   │ src/cli                │
  │ src/host           settings, session,     │   │   args.ts  contract    │
  │                    secrets, task runner,  │   │   main.ts  run/validate│
  │                    commands, status bar   │   └───────────┬────────────┘
  │ src/ui             Control Center (HTML,  │               │
  │                    client script, charts),│               │
  │                    standalone report      │◄──────────────┤ (HTML report)
  └───────────────────┬───────────────────────┘               │
                      ▼                                       ▼
  ┌───────────────────────────────────────────────────────────────────────┐
  │ src/core   validation · presets · scenario files · HTTP request rules │
  │            k6 adapter · Go adapters · metrics · SLO · comparison ·    │
  │            statistics · history · reports (Markdown, JUnit, SARIF)    │
  └───────────────────────────────────────────────────────────────────────┘
  src/i18n   English, Spanish and Portuguese messages shared by every layer
```

## Layers

| Layer | Responsibility | Depends on |
| --- | --- | --- |
| `src/core` | Domain rules and adapters: scenario validation and limits, presets, scenario files, HTTP request rules (methods, headers, bodies, secret references), k6 script generation and bounded execution, Go tooling, metrics, SLO assessment, comparison, statistics, history and report formats | Node.js only |
| `src/i18n` | Typed message catalog; Spanish and Portuguese must translate every English key with the same placeholders | Nothing |
| `src/ui` | Pure rendering: the Control Center markup, its client script, charts, the next-step model and the standalone HTML report | `core`, `i18n` |
| `src/host` | VS Code integration: typed settings, session state, secret storage, the task runner with error recovery, command modules, the Control Center panel and the status bar | `core`, `ui`, `i18n`, `vscode` |
| `src/cli` | The `saturivo` command: argument contract, policy from flags, secrets from the environment, exit codes | `core`, `ui`, `i18n` |
| `src/mcp.mts` | MCP server for AI agents, bundled by `scripts/build-mcp.mjs` to `out/mcp.mjs` with `@armotusitio/mcp-kit`: read-only tools over scenario files, saved runs and the local toolchain; it never starts a load test | `core`, `cli/args` (defaults) |

## Control Center

- `ui/control-center-model.ts` is the single source for what each action does and why it is unavailable
  (`unavailable()`), and for the guided next step (`nextStep()`).
- `ui/html.ts` renders independent regions. On state changes the host re-renders and posts only the regions
  that changed; the client swaps them, restores focus and keeps form edits. A language change reloads the page.
- The page runs under a nonce-based Content Security Policy with no inline style attributes. Messages from the
  page are validated against exact shapes before any command runs.
- `ui/run-charts.ts` builds the localized charts and verdicts that both the Control Center and the standalone
  report use. Charts follow one accent hue for magnitude, reserved colors for HTTP status classes with labels,
  small multiples for comparisons and an exact-values table for every chart.

## Request data and secrets

- Header values and request bodies are passed to k6 through environment variables
  (`SATURIVO_HEADER_<n>`, `SATURIVO_BODY`); the generated script only references them.
- `{{secret:NAME}}` references resolve from VS Code secret storage or, in the CLI, from `SATURIVO_SECRET_NAME`.
  A missing secret fails before any process starts.
- Stored evidence replaces the body with its SHA-256 digest and size. The workload fingerprint includes request
  identity only when headers or a body exist, so earlier GET/HEAD runs keep their fingerprint.

## Execution flow

```text
explicit action ─► validate scenario against the policy (target, method, limits)
                ─► confirm remote hosts and write methods
                ─► resolve secrets (fail closed) ─► pin target address
                ─► k6 child process (generated script, no shell, bounded output and time)
                ─► typed metrics ─► SLO assessment ─► evidence (history / --json)
                ─► Control Center, comparison, Markdown / HTML / JUnit / SARIF
```

## Design decisions

- Reuse k6 and the Go toolchain instead of an unverified engine.
- Bounded by default: loopback targets, 5–120 s, at most 100 virtual users and a request budget per run.
- Write methods and remote hosts are user-level settings plus a per-run confirmation; a repository cannot
  enable them.
- Executable paths are machine-scoped settings.
- Open-loop workloads are available because closed-loop workloads can hide overload.
- Comparisons stay inconclusive when workloads or environments differ.
- No telemetry, cloud upload or network service controlled by Saturivo.

## Known limitations

- One HTTP endpoint per scenario; no multi-step user journeys or distributed load generation.
- Metrics are read when k6 finishes; the live view shows elapsed time, not streaming metrics.
- The race detector only observes exercised paths and is not proof of race freedom.
- Go commands run repository tests and therefore arbitrary project code; they always ask first.
- Manual accessibility review with screen readers and remote hosts (WSL, SSH, containers) is tracked in
  [STATUS.md](STATUS.md).
