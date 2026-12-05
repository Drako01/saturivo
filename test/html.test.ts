import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { dashboard, dashboardRegions, REGION_IDS } from "../src/ui/html";
import { CONTROL_ACTION_IDS } from "../src/ui/control-center-model";
import { factsFixture, runFixture, stateFixture } from "./support/fixtures";

const scriptOf = (markup: string): string => markup.slice(markup.indexOf("<script"));

test("workspace-controlled values are escaped and the page has a strict CSP", () => {
  const markup = dashboard(stateFixture({
    target: "<img src=x onerror=alert(1)>",
    notice: { tone: "error", text: "<script>alert(1)</script>" },
    history: [runFixture(0, {}, { name: "<svg/onload=alert(1)>" })],
  }));
  assert(!markup.includes("<img src=x"));
  assert(!markup.includes("<script>alert(1)"));
  assert(!markup.includes("<svg/onload="));
  assert.match(markup, /default-src 'none'; img-src data:; style-src 'nonce-[a-f0-9]{32}'; script-src 'nonce-[a-f0-9]{32}';/);
  assert.doesNotMatch(markup, /https?:\/\/(?!grafana\.com\/docs\/k6|www\.w3\.org)/, "no remote assets besides the k6 install link");
});

test("five ARIA tabs with keyboard support and a polite live region", () => {
  const markup = dashboard(stateFixture());
  for (const tab of ["overview", "load", "history", "diagnostics", "help"]) {
    assert.match(markup, new RegExp('role="tab" id="tab-' + tab + '" aria-controls="view-' + tab + '"'));
    assert.match(markup, new RegExp('role="tabpanel" id="view-' + tab + '"'));
  }
  assert.match(markup, /role="status" aria-live="polite"/);
  assert.match(scriptOf(markup), /ArrowRight/);
  assert.match(markup, /class="skip-link" href="#workspace"/);
});

test("every page action maps to a command and is rendered somewhere", () => {
  const markup = dashboard(stateFixture({ history: [runFixture(0), runFixture(1)] }));
  for (const action of CONTROL_ACTION_IDS.filter(action => action !== "cancel")) {
    assert.match(markup, new RegExp('data-action="' + action + '"'), action);
  }
});

test("a running task keeps Cancel enabled and disables everything that starts work", () => {
  const regions = dashboardRegions(stateFixture({
    facts: factsFixture({ busy: true }),
    activity: { kind: "load", label: "Smoke", durationSeconds: 20, warmupSeconds: 5, cooldownSeconds: 5, elapsedMs: 4000 },
  }));
  assert.match(regions.status, /data-action="cancel">/);
  assert.match(regions.status, /role="progressbar"[^>]*aria-valuenow="20"/);
  assert.match(regions.status, /data-live="load" data-total="20"/);
  assert.match(regions.status, /phase-warmup/);
  assert.match(regions.load, /data-action="runSmoke" disabled/);
  assert.match(regions.diagnostics, /data-action="goRace" disabled/);
  // Busy is not repeated as a reason on every button; the live card already says it.
  assert.doesNotMatch(regions.load, /Another task is running/);
  assert.doesNotMatch(regions.next, /data-action="cancel"/, "the step card does not repeat Cancel");
});

test("unavailable actions say why, visibly and to screen readers", () => {
  const regions = dashboardRegions(stateFixture({ facts: factsFixture({ trusted: false }) }));
  assert.match(regions.load, /data-action="runSmoke" disabled title="Needs a trusted workspace\."/);
  assert.match(regions.load, /class="visually-hidden">\. Needs a trusted workspace\./);
  assert.match(regions.load, /class="note locked"/);
  assert.match(regions.next, /Trust this workspace/);
});

test("the next step guides from setup to comparison with one primary action", () => {
  const primaries = (markup: string): number => (markup.match(/btn btn-primary/g) ?? []).length;
  const unknown = dashboardRegions(stateFixture({ facts: factsFixture({ k6: "unknown" }) }));
  assert.match(unknown.next, /data-action="checkSetup"/);
  assert.equal(primaries(unknown.next), 1);
  const missing = dashboardRegions(stateFixture({ facts: factsFixture({ k6: "missing" }) }));
  assert.match(missing.next, /class="next attention"/);
  const comparable = dashboardRegions(stateFixture({ history: [runFixture(0), runFixture(1)],
    facts: factsFixture({ runs: 2, comparable: true }) }));
  assert.match(comparable.next, /btn btn-primary" data-action="compare"/);
  assert.equal((comparable.next.match(/<li class="done">/g) ?? []).length, 4, "every stage is complete");
  const firstRun = dashboardRegions(stateFixture());
  assert.match(firstRun.next, /aria-current="step"/);
});

test("the whole page has one primary action besides the studio's own submit", () => {
  for (const facts of [factsFixture(), factsFixture({ runs: 2, comparable: true }), factsFixture({ k6: "missing" })]) {
    const markup = dashboard(stateFixture({ facts, history: facts.runs ? [runFixture(0), runFixture(1)] : [] }));
    const primaries = (markup.match(/class="btn btn-primary"/g) ?? []).length;
    const submits = (markup.match(/type="submit" class="btn btn-primary"/g) ?? []).length;
    assert.equal(primaries - submits, 1);
  }
});

test("overview shows KPIs with deltas, charts with tables and the comparison", () => {
  const latest = runFixture(1);
  const regions = dashboardRegions(stateFixture({ history: [latest, runFixture(0)],
    facts: factsFixture({ runs: 2, comparable: true }) }));
  assert.match(regions.overview, /26\.00 ms/);
  assert.match(regions.overview, /class="delta delta-worse">▲ 4\.0% · worse/);
  assert.match(regions.overview, /class="delta delta-better">▲ 8\.3% · better/);
  assert.match(regions.overview, /Latency distribution/);
  assert.match(regions.overview, /2xx success/);
  assert.match(regions.overview, /<polyline class="series"/);
  assert.match(regions.overview, /Against the previous matching run/);
  assert.match(regions.overview, /<details class="chart-data">/);
});

test("empty history invites a first test without fabricated numbers", () => {
  const regions = dashboardRegions(stateFixture());
  assert.match(regions.overview, /Your performance evidence starts here/);
  assert.doesNotMatch(regions.overview, /\d+\.\d{2} ms/);
  assert.match(regions.history, /No runs yet/);
});

test("history inspector opens the first run and lists recorded findings", () => {
  const run = runFixture(0, { warnings: ["Small sample <b>size</b>"] }, { warmupSeconds: 2, cooldownSeconds: 3, workloadVersion: 2 });
  const regions = dashboardRegions(stateFixture({ history: [run, runFixture(1)] }));
  assert.match(regions.history, /data-inspect-run="[^"]+" aria-controls="run-detail-0" aria-expanded="true"/);
  assert.match(regions.history, /id="run-detail-1"[^>]* hidden/);
  assert.match(regions.history, /Small sample &lt;b&gt;size&lt;\/b&gt;/);
  assert.match(regions.history, /Warm-up 2 s · measured 5 s · cool-down 3 s/);
});

test("studio offers write methods only when enabled and explains headers and secrets", () => {
  const off = dashboardRegions(stateFixture()).load;
  assert.match(off, /<option value="POST" disabled>POST — enable write methods in settings/);
  const on = dashboardRegions(stateFixture({ allowWriteMethods: true, secretNames: ["API_TOKEN"] })).load;
  assert.match(on, /<option value="POST">POST<\/option>/);
  assert.match(on, /\{\{secret:API_TOKEN\}\}/);
  assert.match(on, /data-write-only/);
  assert.match(on, /name="headers"/);
});

test("targets with query tokens are masked in every region", () => {
  const regions = dashboardRegions(stateFixture({ target: "http://127.0.0.1:8080/health?token=SECRET" }));
  for (const id of REGION_IDS) assert(!regions[id].includes("SECRET"), id);
});

test("remote workspace host is explained in the header", () => {
  const header = dashboardRegions(stateFixture({ remoteName: "ssh-remote<x>" })).header;
  assert.match(header, /remote host ssh-remote&lt;x&gt;/);
  assert.match(header, /127\.0\.0\.1 is that host, not your PC/);
});

test("every language renders the page with its own lang tag and copy", () => {
  assert.match(dashboard(stateFixture({ language: "es" })), /<html lang="es-AR">[\s\S]*Próximo paso/);
  assert.match(dashboard(stateFixture({ language: "pt-br" })), /<html lang="pt-BR">[\s\S]*Próximo passo/);
  assert.match(dashboard(stateFixture({ language: "en", languageChoice: "es" })), /<option value="es" selected>/);
});

test("the page shows the packaged version and the official gauge mark", () => {
  const version = (JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version;
  const markup = dashboard(stateFixture());
  assert.match(markup, new RegExp('class="version">v' + version.replace(/\./g, "\\.")));
  assert.match(markup, /saturivo-mark-cyan/);
});

test("page script only sets text, never HTML from messages other than host regions", () => {
  const script = scriptOf(dashboard(stateFixture()));
  assert.doesNotMatch(script, /eval\(|new Function|document\.write/);
  assert.equal((script.match(/innerHTML/g) ?? []).length, 1, "only host-rendered regions are inserted as HTML");
  assert.match(script, /message\.type !== "regions"/);
});
