"use strict";
/**
 * README screenshots are headless Chromium captures of the production
 * dashboard(state) renderer with clearly labeled synthetic data. They show
 * UI behavior, not measured performance. `--verify-only` runs the browser
 * interaction checks without writing any file (used by CI).
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const { dashboard } = require("../out/src/ui/html.js");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "media", "screenshots");
const verifyOnly = process.argv.includes("--verify-only");
const base = Date.parse("2026-11-07T10:00:00Z");
const TARGET = "http://127.0.0.1:8080/api/orders";
const P95 = [92, 84, 88, 71, 76, 66, 63, 58, 61, 52, 49, 47];

function syntheticRun(index) {
  const p95 = P95[index];
  const requests = 1180 + index * 24;
  const errors = index % 5 === 0 ? 6 : 0;
  return {
    schemaVersion: 2, id: "00000000-0000-4000-8000-" + String(index).padStart(12, "0"), engine: "k6",
    startedAt: new Date(base + index * 3_600_000).toISOString(),
    endedAt: new Date(base + index * 3_600_000 + 20_000).toISOString(),
    scenario: {
      id: "orders", name: "Orders API · steady load", target: TARGET, method: "GET",
      model: "constant-vus", durationSeconds: 20, virtualUsers: 10, maxRequests: 10000,
      slo: { maxP95Ms: 100, maxErrorPercent: 1 },
    },
    metrics: {
      requests, requestsPerSecond: requests / 20, failedRate: errors / requests,
      avgMs: p95 * 0.52, p50Ms: p95 * 0.41, p95Ms: p95, p99Ms: p95 * 1.31, droppedIterations: 0,
      statusDistribution: { "1xx": 0, "2xx": requests - errors - 9, "3xx": 0, "4xx": 9, "5xx": errors, unknown: 0 },
    },
    environment: { platform: "linux", arch: "x64", node: "v22", cpuCount: 8, k6Version: "k6 v1.8.2" },
    warnings: ["Synthetic documentation fixture: not real performance evidence."],
    sloAssessment: { status: "pass", violations: [] },
  };
}

function state(language, overrides = {}) {
  const history = P95.map((_, index) => syntheticRun(index)).reverse();
  return {
    language, languageChoice: "auto", target: TARGET,
    facts: { trusted: true, busy: false, k6: "available", targetValid: true, runs: history.length, comparable: true,
      raceFindings: false, sloConfigured: true, targetLoopback: true },
    latest: history[0], history, toolchain: { k6: "k6 v1.8.2", go: "go1.27" }, secretNames: ["API_TOKEN"],
    allowRemoteTargets: false, allowWriteMethods: true, durationSeconds: 20, maxVirtualUsers: 100,
    maxRequests: 10000, sloMaxP95Ms: 100, ...overrides,
  };
}

const SCREENS = [
  { name: "overview", tab: "overview", state: state("en") },
  { name: "load", tab: "load", state: state("en") },
  { name: "history", tab: "history", state: state("en") },
  { name: "diagnostics", tab: "diagnostics", state: state("en") },
  { name: "help", tab: "help", state: state("en") },
  { name: "running", tab: "overview", state: state("en", {
    facts: { ...state("en").facts, busy: true },
    activity: { kind: "load", label: "Orders API · steady load", durationSeconds: 20, warmupSeconds: 0,
      cooldownSeconds: 0, elapsedMs: 12_000 },
  }) },
  { name: "overview-es", tab: "overview", state: state("es") },
  { name: "overview-pt-br", tab: "overview", state: state("pt-br") },
];

function findBrowser() {
  const candidates = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "google-chrome", "chromium"].filter(Boolean);
  for (const file of candidates) {
    if (path.isAbsolute(file) && !fs.existsSync(file)) continue;
    const check = spawnSync(file, ["--version"], { encoding: "utf8", timeout: 10000 });
    if (check.status === 0 || (process.platform === "win32" && fs.existsSync(file))) return file;
  }
  throw new Error("Headless Chromium or Google Chrome is required for UI verification and screenshots.");
}

function chrome(browser, args) {
  const result = spawnSync(browser, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--no-first-run", "--no-default-browser-check", ...args], {
    encoding: "utf8", timeout: 60000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, TZ: "UTC", LANG: "en_US.UTF-8" },
  });
  return result;
}

/** Selects a tab in the static markup and replaces only the VS Code bridge; every action stays inert. */
function prepare(html, tab) {
  html = html.replace(/(<section role="tabpanel" id="view-([a-z-]+)"[^>]*?)( hidden)?>/g,
    (_whole, start, name) => start + (name === tab ? "" : " hidden") + ">");
  html = html.replace(/(<button type="button" role="tab" id="tab-([a-z-]+)"[^>]*?aria-selected=")(true|false)("[^>]*?tabindex=")(-?1|0)(")/g,
    (_whole, start, name, _selected, middle, _index, end) => start + (name === tab) + middle + (name === tab ? "0" : "-1") + end);
  const match = /<script nonce="([a-f0-9]+)">/.exec(html);
  if (!match) throw new Error("Dashboard renderer omitted the CSP script nonce");
  const bridge = '<script nonce="' + match[1] + '">function acquireVsCodeApi(){return {' +
    'getState(){return window.__saturivoState||{activeTab:' + JSON.stringify(tab) + '}},' +
    'setState(value){window.__saturivoState=value},' +
    'postMessage(value){(window.__saturivoSent=window.__saturivoSent||[]).push(value)}}}</script>';
  return { html: html.replace(match[0], bridge + match[0]), nonce: match[1] };
}

/** Runs `script` in the real page; it must set data-probe="pass" on <html>. */
function probe(browser, temp, page, name, script) {
  const file = path.join(temp, name + "-probe.html");
  fs.writeFileSync(file, page.html.replace("</body>", '<script nonce="' + page.nonce + '">(function(){' + script +
    '})();</script></body>'));
  const outcome = chrome(browser, ["--virtual-time-budget=2000", "--dump-dom", pathToFileURL(file).href]);
  const verdict = String(outcome.stdout).match(/data-probe="([^"]*)"/)?.[1];
  if (outcome.status !== 0 || verdict !== "pass") {
    throw new Error(name + " browser check failed: " + (verdict ?? "no verdict") + " " + String(outcome.stderr).slice(-600));
  }
  console.log(name + ": PASS");
}

const STUDIO_PROBE = `
const form=document.getElementById("custom-scenario");
const field=name=>form.elements.namedItem(name);
const submit=()=>form.querySelector("button[type=submit]");
const change=()=>form.dispatchEvent(new Event("change",{bubbles:true}));
const checks={};
field("model").value="ramping-vus";field("durationSeconds").value="20";field("virtualUsers").value="10";
field("stages").value="5:2,10:10,5:0";change();
checks.valid=document.querySelectorAll("#preview-stage-chart .stage-segment").length===3&&!submit().disabled;
field("stages").value="5:999,5:0";change();
checks.invalid=submit().disabled&&document.getElementById("preview-warning").classList.contains("invalid");
field("stages").value="5:2,10:10,5:0";field("warmupSeconds").value="12";field("cooldownSeconds").value="12";change();
checks.phaseInvalid=submit().disabled;
field("warmupSeconds").value="2";field("cooldownSeconds").value="2";change();
checks.phaseValid=!submit().disabled&&document.getElementById("preview-phase-summary").textContent.includes("16 s");
document.querySelector("button[data-preset=arrival]").click();
checks.preset=field("model").value==="constant-arrival-rate"&&field("arrivalRate").value==="25";
field("method").value="POST";change();
const body=field("body");
checks.writeFields=body&&!body.closest("[data-write-only]").hidden;
field("name").value="Checkout";field("method").value="GET";change();
form.requestSubmit();
const sent=window.__saturivoSent||[];
const run=sent.find(item=>item.action==="runCustom");
checks.submit=!!run&&run.payload.name==="Checkout"&&!("body" in run.payload);
const tabs=Array.from(document.querySelectorAll("button[role=tab]"));
const loadTab=tabs.find(button=>button.dataset.tab==="load");
const historyTab=tabs.find(button=>button.dataset.tab==="history");
loadTab.focus();
loadTab.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true,cancelable:true}));
checks.arrow=historyTab.getAttribute("aria-selected")==="true"&&document.activeElement===historyTab&&
  document.getElementById("view-load").hidden&&!document.getElementById("view-history").hidden;
historyTab.dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true,cancelable:true}));
checks.home=tabs[0].getAttribute("aria-selected")==="true"&&document.activeElement===tabs[0];
tabs[0].dispatchEvent(new KeyboardEvent("keydown",{key:"End",bubbles:true,cancelable:true}));
checks.end=tabs[tabs.length-1].getAttribute("aria-selected")==="true"&&document.activeElement===tabs[tabs.length-1];
checks.skip=!!document.querySelector("a.skip-link[href='#workspace']")&&document.getElementById("workspace").tabIndex===-1;
loadTab.click();field("name").focus();
checks.focusSaved=window.__saturivoState?.focusAnchor?.kind==="field"&&window.__saturivoState.focusAnchor.value==="name";
const failed=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
document.documentElement.setAttribute("data-probe",failed.length?"fail:"+failed.join(","):"pass");`;

const HISTORY_PROBE = `
const controls=Array.from(document.querySelectorAll("button[data-inspect-run]"));
const checks={};
checks.first=controls.length>1&&document.getElementById("run-detail-0").hidden===false;
controls[1].click();
const selected=document.getElementById(controls[1].getAttribute("aria-controls"));
checks.select=controls[1].getAttribute("aria-expanded")==="true"&&controls[0].getAttribute("aria-expanded")==="false"&&
  document.getElementById("run-detail-0").hidden&&!selected.hidden&&document.activeElement===selected.querySelector("h3")&&
  window.__saturivoState?.selectedRunId===controls[1].dataset.inspectRun;
const actions=["importJson","exportHtml","exportJson","compare","clearHistory"];
for(const name of actions){const button=document.querySelector("#view-history button[data-action="+name+"]");
  if(button&&!button.disabled)button.click();}
checks.actions=actions.every(name=>(window.__saturivoSent||[]).some(item=>item.action===name));
const failed=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
document.documentElement.setAttribute("data-probe",failed.length?"fail:"+failed.join(","):"pass");`;

const RUNNING_PROBE = `
const checks={};
const cancel=document.querySelector("[data-region=status] button[data-action=cancel]");
checks.cancel=!!cancel&&!cancel.disabled;
checks.locked=document.querySelector("#view-load button[data-action=runSmoke]").disabled;
const bar=document.querySelector("[role=progressbar]");
checks.progress=!!bar&&Number(bar.getAttribute("aria-valuenow"))>=60;
cancel.click();
checks.sent=(window.__saturivoSent||[]).some(item=>item.action==="cancel");
const failed=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
document.documentElement.setAttribute("data-probe",failed.length?"fail:"+failed.join(","):"pass");`;

function main() {
  const browser = findBrowser();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "saturivo-screenshots-"));
  try {
    probe(browser, temp, prepare(dashboard(state("en")), "load"), "Scenario studio and keyboard navigation", STUDIO_PROBE);
    probe(browser, temp, prepare(dashboard(state("en")), "history"), "History inspector and evidence actions", HISTORY_PROBE);
    const running = SCREENS.find(screen => screen.name === "running");
    probe(browser, temp, prepare(dashboard(running.state), running.tab), "Live run with Cancel", RUNNING_PROBE);
    if (verifyOnly) { console.log("Control Center browser interaction checks: PASS (no screenshots written)"); return; }
    fs.mkdirSync(output, { recursive: true });
    for (const screen of SCREENS) {
      const document = path.join(temp, screen.name + ".html");
      fs.writeFileSync(document, prepare(dashboard(screen.state), screen.tab).html);
      const png = path.join(output, "control-center-" + screen.name + ".png");
      const result = chrome(browser, ["--hide-scrollbars", "--force-prefers-reduced-motion", "--force-device-scale-factor=1", "--window-size=1440,1000",
        "--virtual-time-budget=2000", "--screenshot=" + png, pathToFileURL(document).href]);
      if (result.status !== 0 || !fs.existsSync(png)) throw new Error("Capture failed for " + screen.name + ": " + String(result.stderr).slice(-600));
      const bytes = fs.statSync(png).size;
      if (bytes < 10000 || bytes > 3000000) throw new Error("Unexpected screenshot size for " + screen.name + ": " + bytes);
      console.log("Captured " + path.relative(root, png) + " (" + bytes + " bytes)");
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
main();
