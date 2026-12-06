<p align="center">
  <img src="media/saturivo-icon.png" alt="Saturivo — Load & Concurrency Inspector" width="144">
</p>

<h1 align="center">Saturivo</h1>
<p align="center"><strong>Find the limits. Fix the bottlenecks.</strong></p>
<p align="center">
  Bounded load tests, performance evidence and Go runtime diagnostics for your APIs — in VS Code and in CI.
</p>
<p align="center">
  <strong>by <a href="https://armotusitio.com.ar">ArmoTuSitio</a></strong>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#scenario-files">Scenario files</a> ·
  <a href="#command-line-and-ci">CLI &amp; CI</a> ·
  <a href="#go-diagnostics">Go diagnostics</a> ·
  <a href="#security-and-privacy">Security</a> ·
  <a href="docs/README_ES.md">Español</a> ·
  <a href="docs/README_PT-BR.md">Português</a>
</p>

---

**Saturivo 1.1.0** drives [Grafana k6](https://grafana.com/docs/k6/latest/) and the Go toolchain from one
Control Center. Every test is bounded in users, time and requests, starts only when you ask, and leaves
evidence you can compare, export and gate a pipeline on.

![Saturivo Control Center overview: next step, KPIs with change against the baseline, latency distribution and HTTP status breakdown](media/screenshots/control-center-overview.png)

<sub>Screenshots are rendered from the extension's real dashboard with labeled synthetic data; they are not
benchmark results.</sub>

## What you get

| You want to know… | Saturivo gives you |
| --- | --- |
| How does my endpoint behave under controlled load? | P50/P95/P99, throughput, error rate, HTTP status classes and dropped iterations for closed-loop, open-loop and ramp workloads |
| Did my change make it slower? | Workload fingerprints, local history, KPI deltas against the last comparable run, side-by-side comparison and 3-vs-3 trials with uncertainty |
| Can CI catch a regression? | The `saturivo` command line with exit codes per objective, JUnit XML, Markdown summaries, HTML and JSON evidence |
| Is it the code or the runtime? | Go race detector with source-linked findings and SARIF, benchmarks, pprof profiles, traces and goroutine/GC timelines |
| Can I test real API calls safely? | POST/PUT/PATCH/DELETE with headers and bodies, opt-in, confirmed on every run, with credentials kept in VS Code's secret storage |

## The Control Center

The Control Center opens in a full editor tab and always tells you the **next step**: set a target, check
the setup, run a first test, then compare. Actions that are not available say why, a running test shows
its progress with **Cancel** one click away, and the status bar keeps the state visible when the tab is
closed. The interface follows your VS Code theme (including high contrast), works with the keyboard,
respects reduced motion and is available in English, Spanish and Portuguese.

<details>
<summary><strong>More views: load tests, live run, evidence, Go diagnostics and help</strong></summary>

### Load tests — presets and the scenario studio with a live preview

![Load tests view with four bounded presets and the scenario studio](media/screenshots/control-center-load.png)

### A running test — determinate progress and Cancel

![Live run card with progress, elapsed time and the Cancel button](media/screenshots/control-center-running.png)

### Evidence — run history, inspector and exports

![Run history table with objective status and export actions](media/screenshots/control-center-history.png)

### Go & runtime — opt-in diagnostics

![Go diagnostics: race detector, runtime profile, load timeline, benchmarks and process snapshot](media/screenshots/control-center-diagnostics.png)

### Help — setup checks, shortcuts and safety

![Help view with setup checks, keyboard shortcuts and safety guarantees](media/screenshots/control-center-help.png)

</details>

## Quick start

**Requirements:** VS Code 1.99 or later and [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/)
on your `PATH`. Go is optional (race detector, benchmarks, profiles).

1. Install **Saturivo** from the Visual Studio Marketplace or Open VSX.
2. Open the Saturivo icon in the Activity Bar. Opening the Control Center never sends traffic.
3. Point it at a service you own: **Change** target (default `http://127.0.0.1:8080/`).
4. Choose **Check setup**. It finds k6 and Go and validates the target without sending load.
5. Run the **Smoke** test, then run it again: the Control Center compares the two runs for you.

The **Get started with Saturivo** walkthrough (Help → Getting started) covers the same steps inside VS Code.

## Load tests

| Preset | Model | What it shows |
| --- | --- | --- |
| Smoke | 1 virtual user | The target answers; a first latency reading |
| Stress | Up to 20 concurrent users | How latency grows under contention |
| Arrival rate | 25 requests per second | Queueing and dropped work regardless of response time |
| Ramp | 0 → 10 → 0 users over 20 s | Behavior as load changes |

The **scenario studio** lets you change any of them before running: method, headers, body, model, users,
arrival rate, ramp stages, warm-up and cool-down windows (excluded from the measured percentiles), request
budget and a P95 objective. The preview shows exactly what will run, and invalid combinations are blocked
before anything is sent.

Every run is capped by `saturivo.maxVirtualUsers`, `saturivo.maxRequests` and a 5–120 s duration, and can
be cancelled at any time.

### Write methods, headers and secrets

POST, PUT, PATCH and DELETE are off by default because they can change data. To use them, enable
`saturivo.allowWriteMethods` in your **user** settings (a repository cannot turn it on for you); every run
still asks for confirmation.

Headers that carry credentials (`Authorization`, `Cookie`, API keys, tokens) must use a secret reference:

```text
Authorization: Bearer {{secret:API_TOKEN}}
```

Store the value with **Manage request secrets**. It is kept in VS Code's secret storage, handed to k6
through its environment at run time and never written to the generated script, the history or any report.
A reference to a missing secret stops the run before any request is sent. Reports record header names and
the body's SHA-256 digest and size, never the values.

## Scenario files

Keep workloads next to your code in `.saturivo/scenarios/*.json`. VS Code validates and completes them
through the bundled JSON schema, and unknown keys are rejected instead of ignored.

```json
{
  "$schema": "https://raw.githubusercontent.com/Drako01/saturivo/main/schemas/scenario.schema.json",
  "version": 1,
  "name": "Checkout",
  "method": "POST",
  "durationSeconds": 30,
  "virtualUsers": 10,
  "maxRequests": 20000,
  "slo": { "maxP95Ms": 300, "maxErrorPercent": 1 },
  "headers": { "Content-Type": "application/json", "Authorization": "Bearer {{secret:API_TOKEN}}" },
  "body": "{\"sku\": 42, \"quantity\": 1}"
}
```

Without `target`, the file uses the `saturivo.target` setting. Use **New scenario file** to start from a
template, **Save as file** in the studio to export what you designed, and **Run scenario file** (also in the
editor title bar) to run the open file.

## Command line and CI

The same validation, limits and evidence are available as the `saturivo` command, so the scenario files
you commit can gate a pipeline.

```sh
npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json \
  --junit reports/saturivo.xml --markdown reports/saturivo.md --json reports/run.json
```

| Exit code | Meaning |
| --- | --- |
| `0` | Objective met, or no objective configured |
| `1` | Objective missed |
| `2` | Inconclusive (for example, the request budget was reached) |
| `3` | Invalid usage, scenario or missing secret — nothing was sent |
| `4` | Execution error (k6 missing, k6 failed) |
| `130` | Cancelled |

Options: `--target`, `--allow-remote`, `--allow-write`, `--max-vus`, `--max-requests`, `--k6`, `--json`,
`--markdown`, `--html`, `--junit`, `--baseline <run.json>` and `--language en|es|pt-br`. Remote hosts and
write methods need their flag; secrets referenced as `{{secret:NAME}}` are read from `SATURIVO_SECRET_NAME`.
`saturivo validate <file>` checks a file without running it. Run `saturivo --help` for the full reference.

### GitHub Actions

```yaml
jobs:
  performance:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - uses: grafana/setup-k6-action@v1
      - name: Start the service under test
        run: docker compose up -d api   # your own service
      - name: Load test
        env:
          SATURIVO_SECRET_API_TOKEN: ${{ secrets.STAGING_API_TOKEN }}
        run: >
          npx --yes github:Drako01/saturivo#v1.1.0 run .saturivo/scenarios/checkout.json
          --allow-write --junit saturivo.xml --markdown "$GITHUB_STEP_SUMMARY"
```

The JUnit file works with any test-report viewer (GitHub, GitLab, Jenkins, Azure DevOps): a missed
objective is a failure, an inconclusive result an error. Pass a previous `--json` result as `--baseline` to
add the comparison to the reports.

## AI agents (MCP)

Saturivo ships an MCP server, so AI agents such as Lola in ArmotuSitio IDE can use it without any setup. The IDE finds it inside the installed extension and passes the open project. Other MCP clients can start it with `node <extension folder>/out/mcp.mjs mcp` and the project in `ARMOTUSITIO_PROJECT_ROOT`.

| Tool | What it does |
| --- | --- |
| `saturivo_check_scenarios` | Validates `.saturivo/scenarios/*.json` (or one file) with the command line rules and reports method, model, VUs, duration, objectives, header and secret names, and whether `--allow-remote` or `--allow-write` is needed. |
| `saturivo_compare_results` | Compares two saved runs (`saturivo run --json` or a Control Center export): improvement, regression, stable or inconclusive, with the p95, throughput and error changes. |
| `saturivo_check_setup` | Says whether k6 and Go are installed, with their versions. |

The three tools only read: they never start a load test or send a request, and they never return header values, bodies or secrets. Load tests stay in the Control Center and the command line, where you start them.

## Go diagnostics

All of these use your local Go toolchain, run only after you confirm, and stay on your machine.

- **Race detector** runs `go test -race ./...` and links each observed race to its file and line in
  Problems; export the findings as SARIF. No findings means no race was observed in the exercised paths.
- **Benchmarks** run `go test -run ^$ -bench . -benchmem ./...`.
- **Runtime profile** captures CPU, heap, goroutine, mutex, block or a trace from a loopback
  `net/http/pprof` endpoint (`saturivo.goProfilerOrigin`).
- **Load timeline** records goroutine snapshots and GC counters before, during and after a short local load.
- **Process snapshot** reads memory and threads of a local Node, Java or Python process on Linux.

Profiles and stack traces can contain internal paths and data; review them before sharing.

## Configuration

| Setting | Default | Purpose |
| --- | --- | --- |
| `saturivo.target` | `http://127.0.0.1:8080/` | URL to test. Nothing is sent until you run a test |
| `saturivo.allowRemoteTargets` | `false` | Allow non-loopback hosts (user setting; confirmed per run) |
| `saturivo.allowWriteMethods` | `false` | Allow POST, PUT, PATCH and DELETE (user setting; confirmed per run) |
| `saturivo.durationSeconds` | `10` | Duration of presets, 5–120 s |
| `saturivo.maxVirtualUsers` | `100` | Ceiling on concurrent virtual users, 1–100 |
| `saturivo.maxRequests` | `10000` | Request budget per run, 100–100000 |
| `saturivo.sloMaxP95Ms` | `0` | P95 objective for presets; 0 disables it |
| `saturivo.historyRetention` | `100` | Runs kept per workspace |
| `saturivo.language` | `auto` | `auto` (follow VS Code), `en`, `es` or `pt-br` |
| `saturivo.k6Path` | `k6` | k6 executable (machine setting) |
| `saturivo.goProfilerOrigin` | `http://127.0.0.1:6060/` | Loopback pprof origin (machine setting) |

## Reading the results

- **P95/P99** describe the measured requests of this run, not a production guarantee.
- **Dropped iterations** mean the requested arrival rate was not sustained; they are not server errors.
- **Objective met / missed / inconclusive** evaluate your objective and the quality of the evidence. Hitting
  the request budget or a very small sample makes a result inconclusive.
- **Comparisons** use runs with the same workload fingerprint. A single pair is an observation; repeated
  trials (three per side) add an uncertainty estimate. See the [methodology](docs/METHODOLOGY.md).

## Security and privacy

- No traffic, profiling or process is started without an explicit action.
- Loopback targets by default; remote hosts and write methods need a user setting and a confirmation.
- Redirects are not followed, private and special-use remote addresses are refused, and every run has
  hard limits on users, time and requests.
- Credentials live in VS Code's secret storage (or `SATURIVO_SECRET_*` in CI) and never reach scripts,
  history or reports. URL query strings are masked in the interface and in reports.
- Executable paths are machine settings, so a workspace cannot choose what runs.
- Untrusted workspaces are not supported; the Control Center runs under a strict Content Security Policy.
- No telemetry and no cloud upload.

Only test services you own or are authorized to test. See [SECURITY.md](SECURITY.md) and
[PRIVACY.md](PRIVACY.md).

## Development

```sh
npm ci --ignore-scripts
npm run verify                    # types, lint, unit tests with coverage, manifest and release checks
npm run test:integration:k6       # real k6 against a loopback fixture
npm run test:integration:cli      # the saturivo command end to end
npm run test:integration:vscode   # real VS Code Extension Host
npm run screenshots:readme        # regenerate the screenshots above
```

The codebase is layered: `src/core` (validation, k6 and Go adapters, evidence), `src/ui` (Control Center
rendering and charts), `src/host` (VS Code services and commands), `src/cli` (the command line) and
`src/i18n` (English, Spanish and Portuguese). See [ARCHITECTURE.md](ARCHITECTURE.md),
[CONTRIBUTING.md](CONTRIBUTING.md) and the [UX review](docs/UX_REVIEW.md).

## Project documents

[Changelog](CHANGELOG.md) · [Status](STATUS.md) · [Roadmap](ROADMAP.md) · [Methodology](docs/METHODOLOGY.md) ·
[Threat model](docs/THREAT_MODEL.md) · [Release process](docs/RELEASE.md) · [Governance](docs/GOVERNANCE.md) ·
[Code of Conduct](CODE_OF_CONDUCT.md) · [Support](SUPPORT.md)

---

<p align="center">
  <strong>Saturivo</strong> · Engineering evidence over guesswork<br>
  Developed by <strong>Alejandro Daniel Di Stefano</strong> — <a href="https://armotusitio.com.ar">ArmoTuSitio</a><br>
  <a href="LICENSE">MIT License</a>
</p>
