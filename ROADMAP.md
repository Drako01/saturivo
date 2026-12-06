# Saturivo — Roadmap

## Delivered in 1.1.0

- [x] MCP server for AI agents (Lola in ArmotuSitio IDE and any MCP client) with three read-only tools: scenario
      check, saved-run comparison and toolchain check. Starting load tests from an agent is not included.

## Delivered in 1.0.0

- [x] Guided Control Center with live progress, status bar, KPIs with deltas, latency, status, trend and
      comparison charts with exact-value tables.
- [x] Write methods with headers, bodies and secret references; user-level opt-in and per-run confirmation.
- [x] Scenario files with JSON schema, editor integration and the `saturivo` command line for CI
      (JUnit, Markdown, HTML, JSON, baseline comparison, exit codes per objective).
- [x] English, Spanish and Portuguese across the product and documentation.
- [x] Layered host, shared chart module, type-aware lint and VS Code API types pinned to the supported baseline.

## Delivered before 1.0

- [x] Bounded k6 workloads (closed loop, open loop, ramp) with warm-up and cool-down windows, SLOs, history,
      fingerprints and 3-vs-3 comparisons with uncertainty.
- [x] Go race detector with source-linked findings and SARIF, benchmarks, pprof profiles, traces, GC and goroutine
      timelines, Linux process snapshots and a local WebSocket probe.
- [x] SSRF and DNS controls, bounded processes, VSIX audit, SBOM, license inventory and protected releases.

## Next

- [ ] Publish the command line to npm so CI can install it without a Git dependency.
- [ ] Multi-step scenarios (a short sequence of requests per iteration) with per-step metrics.
- [ ] Optional export of run metrics to OpenTelemetry or Prometheus remote write.
- [ ] Manual accessibility review with NVDA and VoiceOver; remote-host validation (WSL, SSH, containers).

## Deferred

gRPC and ghz, Vegeta and Fortio, distributed load generation, language-specific profilers for Node, Java and
Python, and AI-assisted analysis. Capabilities are announced only once they are tested; runtime correlations are
never presented as causes.
