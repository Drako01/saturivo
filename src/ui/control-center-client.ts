/**
 * The Control Center page script. It draws nothing on its own: the host sends
 * escaped regions and this script swaps them in, keeps focus and form edits,
 * animates the live progress bar and reports clicks. Text is only ever set
 * with textContent. COPY and LIMITS are injected before this script.
 */
export const CONTROL_CENTER_CLIENT = `
const vscode = acquireVsCodeApi();
const state = () => vscode.getState() || {};
const remember = patch => vscode.setState({ ...state(), ...patch });
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Tabs: arrows, Home and End move between them, as in the ARIA pattern. */
const tabs = $$("[role=tab][data-tab]");
function selectTab(name, focus) {
  if (!tabs.some(tab => tab.dataset.tab === name)) name = "overview";
  for (const tab of tabs) {
    const active = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  }
  for (const panel of $$("[role=tabpanel][data-view]")) panel.hidden = panel.dataset.view !== name;
  remember({ activeTab: name });
}
$(".tabs").addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  let index = tabs.findIndex(tab => tab.getAttribute("aria-selected") === "true");
  if (event.key === "Home") index = 0;
  else if (event.key === "End") index = tabs.length - 1;
  else index = (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  selectTab(tabs[index].dataset.tab, true);
});

/* History inspector: one run open at a time. */
function inspectRun(id, focus) {
  let opened = null;
  for (const control of $$("button[data-inspect-run]")) {
    const active = control.dataset.inspectRun === id;
    control.setAttribute("aria-expanded", String(active));
    const panel = document.getElementById(control.getAttribute("aria-controls"));
    if (panel) panel.hidden = !active;
    if (active) opened = panel;
  }
  if (!opened) return;
  remember({ selectedRunId: id });
  if (focus) {
    opened.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    const heading = opened.querySelector("h3");
    if (heading) heading.focus({ preventScroll: true });
  }
}

/* Scenario studio. */
const form = () => document.getElementById("custom-scenario");
const field = name => form() && form().elements.namedItem(name);
const value = name => { const element = field(name); return element && "value" in element ? element.value : ""; };
function setField(name, next) { const element = field(name); if (element && "value" in element) element.value = String(next); }
function showField(name, visible) {
  const element = field(name);
  if (!element) return;
  element.disabled = !visible;
  const label = element.closest("label");
  if (label) label.hidden = !visible;
}
function syncStudioFields() {
  const model = value("model");
  showField("arrivalRate", model === "constant-arrival-rate");
  showField("stages", model === "ramping-vus");
  const write = COPY.writeMethods.includes(value("method"));
  for (const element of $$("[data-write-only]")) element.hidden = !write;
  const body = field("body");
  if (body) body.disabled = !write;
}
function studioProblems() {
  const integer = name => { const raw = value(name); return /^(0|[1-9][0-9]*)$/.test(raw) ? Number(raw) : NaN; };
  const seconds = integer("durationSeconds"), vus = integer("virtualUsers"), budget = integer("maxRequests");
  const warmup = integer("warmupSeconds"), cooldown = integer("cooldownSeconds");
  const vusMax = Number(field("virtualUsers").max), budgetMax = Number(field("maxRequests").max);
  let stages = [], invalid = !value("name").trim();
  if (!(seconds >= LIMITS.duration.min && seconds <= LIMITS.duration.max)) invalid = true;
  if (!(vus >= LIMITS.virtualUsers.min && vus <= vusMax)) invalid = true;
  if (!(budget >= LIMITS.maxRequests.min && budget <= budgetMax)) invalid = true;
  if (!(warmup >= LIMITS.phases.min && warmup <= LIMITS.phases.max)) invalid = true;
  if (!(cooldown >= LIMITS.phases.min && cooldown <= LIMITS.phases.max)) invalid = true;
  if (seconds - warmup - cooldown < LIMITS.phases.minMeasured) invalid = true;
  if (value("model") === "constant-arrival-rate") {
    const rate = integer("arrivalRate");
    if (!(rate >= LIMITS.arrivalRate.min && rate <= LIMITS.arrivalRate.max)) invalid = true;
  }
  if (value("model") === "ramping-vus") {
    const parts = value("stages").split(",").map(part => part.trim());
    let total = 0;
    for (const part of parts) {
      const match = /^([0-9]+):([0-9]+)$/.exec(part);
      if (!match) { invalid = true; break; }
      const duration = Number(match[1]), users = Number(match[2]);
      if (duration < LIMITS.stageDuration.min || users > vus) { invalid = true; break; }
      stages.push({ duration, users }); total += duration;
    }
    if (parts.length < LIMITS.stageCount.min || parts.length > LIMITS.stageCount.max || total !== seconds) invalid = true;
  } else stages = [{ duration: seconds, users: vus }];
  return { invalid, stages, seconds, vus, budget, warmup, cooldown };
}
function updatePreview() {
  if (!form()) return;
  const result = studioProblems();
  const model = value("model");
  const text = (id, next) => { const node = document.getElementById(id); if (node && node.textContent !== next) node.textContent = next; };
  text("preview-model", model === "constant-arrival-rate" ? COPY.open : model === "ramping-vus" ? COPY.ramp : COPY.closed);
  text("preview-duration", Number.isFinite(result.seconds) ? result.seconds + " " + COPY.seconds : "—");
  text("preview-vus", Number.isFinite(result.vus) ? String(result.vus) : "—");
  text("preview-budget", Number.isFinite(result.budget) ? result.budget.toLocaleString(document.documentElement.lang) : "—");
  const chart = document.getElementById("preview-stage-chart");
  chart.replaceChildren();
  if (!result.invalid) for (const stage of result.stages) {
    const segment = document.createElement("span");
    segment.className = "stage-segment";
    segment.style.flexGrow = String(stage.duration);
    segment.style.height = Math.max(8, stage.users / Math.max(1, result.vus) * 100) + "%";
    segment.title = stage.duration + " " + COPY.seconds + " · " + stage.users + " VUs";
    chart.append(segment);
  }
  chart.setAttribute("aria-label", result.invalid ? COPY.invalid :
    result.stages.map(stage => stage.duration + " " + COPY.seconds + ", " + stage.users + " VUs").join("; "));
  const measured = result.seconds - result.warmup - result.cooldown;
  const phases = { warmup: result.warmup, measurement: measured, cooldown: result.cooldown };
  for (const part of $$("#preview-phase-track [data-phase]")) {
    const seconds = phases[part.dataset.phase];
    part.hidden = !(seconds > 0);
    part.style.flexGrow = String(Math.max(0, seconds || 0));
  }
  const summary = [result.warmup + " s " + COPY.warmup, measured + " s " + COPY.measured, result.cooldown + " s " + COPY.cooldown].join(" · ");
  text("preview-phase-summary", summary);
  document.getElementById("preview-phase-track").setAttribute("aria-label", summary);
  const warning = document.getElementById("preview-warning");
  text("preview-warning", result.invalid ? COPY.invalid : COPY.ready);
  warning.classList.toggle("invalid", result.invalid);
  const submit = form().querySelector("button[type=submit]");
  if (submit && !submit.dataset.locked) submit.disabled = result.invalid;
}
function studioPayload() {
  const payload = Object.fromEntries(new FormData(form()).entries());
  if (!COPY.writeMethods.includes(payload.method)) delete payload.body;
  return payload;
}
function saveStudio() { if (form()) remember({ custom: Object.fromEntries(new FormData(form()).entries()) }); }
/* PRESETS is injected by the host from the same definitions the preset buttons run. */
function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset || !form()) return;
  for (const [key, next] of Object.entries(preset)) setField(key, next);
  syncStudioFields(); saveStudio(); updatePreview();
  form().scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  const name_ = field("name"); if (name_) name_.focus({ preventScroll: true });
}

/* Live progress, computed locally so the host does not stream timer messages. */
let liveTimer, liveStart, liveBase;
function startLive() {
  clearInterval(liveTimer);
  const live = $("[data-live=load]");
  if (!live) return;
  liveStart = performance.now();
  liveBase = Number(live.dataset.elapsedMs) || 0;
  const total = Number(live.dataset.total) || 1;
  const warmup = Number(live.dataset.warmup) || 0, cooldown = Number(live.dataset.cooldown) || 0;
  for (const phase of live.querySelectorAll(".phase")) phase.style.flexGrow = phase.dataset.seconds;
  const labels = JSON.parse(live.querySelector("[data-live-phase]").dataset.phaseLabels);
  const tick = () => {
    const current = $("[data-live=load]");
    if (!current) { clearInterval(liveTimer); return; }
    const elapsed = Math.min(total, (liveBase + performance.now() - liveStart) / 1000);
    const percent = Math.round(elapsed / total * 100);
    current.querySelector("[data-live-fill]").style.width = percent + "%";
    const time = COPY.elapsed.replace("{0}", String(Math.round(elapsed))).replace("{1}", String(total));
    const label = current.querySelector("[data-live-time]");
    if (label.textContent !== time) label.textContent = time;
    const bar = current.querySelector("[role=progressbar]");
    bar.setAttribute("aria-valuenow", String(percent));
    bar.setAttribute("aria-valuetext", time);
    const phase = elapsed < warmup ? "warmup" : elapsed >= total - cooldown && cooldown > 0 ? "cooldown" : "measurement";
    const phaseLabel = current.querySelector("[data-live-phase]");
    if (phaseLabel.textContent !== labels[phase]) phaseLabel.textContent = labels[phase];
  };
  tick();
  liveTimer = setInterval(tick, 1000);
}

/* Focus survives region swaps: remember what had it and find it again. */
function focusAnchor(element) {
  if (!(element instanceof HTMLElement)) return null;
  if (element.id === "language") return { kind: "language" };
  if (element.matches("[role=tab]")) return { kind: "tab", value: element.dataset.tab };
  if (element.matches("button[data-inspect-run]")) return { kind: "inspect", value: element.dataset.inspectRun };
  if (element.matches("button[data-action]")) return { kind: "action", value: element.dataset.action, region: element.closest("[data-region]")?.dataset.region };
  if (form() && form().contains(element) && element.name) return { kind: "field", value: element.name };
  return null;
}
function restoreFocus(anchor) {
  if (!anchor) return;
  let target = null;
  if (anchor.kind === "language") target = document.getElementById("language");
  else if (anchor.kind === "tab") target = tabs.find(tab => tab.dataset.tab === anchor.value);
  else if (anchor.kind === "inspect") target = $$("button[data-inspect-run]").find(el => el.dataset.inspectRun === anchor.value);
  else if (anchor.kind === "field") target = field(anchor.value);
  else if (anchor.kind === "action") {
    const scope = anchor.region ? document.querySelector("[data-region=" + anchor.region + "]") : document;
    target = Array.from((scope || document).querySelectorAll("button[data-action]")).find(el => el.dataset.action === anchor.value);
  }
  if (target instanceof HTMLElement && !target.disabled && target.getClientRects().length) target.focus({ preventScroll: true });
}

function hydrate() {
  const saved = state();
  const studio = form();
  if (studio && saved.custom) {
    for (const [key, next] of Object.entries(saved.custom)) {
      const element = studio.elements.namedItem(key);
      if ((element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) &&
        typeof next === "string" && !(element instanceof HTMLSelectElement && !Array.from(element.options).some(o => o.value === next && !o.disabled))) element.value = next;
    }
  }
  if (studio) {
    const submit = studio.querySelector("button[type=submit]");
    if (submit && submit.disabled) submit.dataset.locked = "true";
    syncStudioFields(); updatePreview();
  }
  const inspectors = $$("button[data-inspect-run]");
  if (inspectors.length) {
    const chosen = inspectors.find(button => button.dataset.inspectRun === saved.selectedRunId) || inspectors[0];
    inspectRun(chosen.dataset.inspectRun, false);
  }
  startLive();
}

window.addEventListener("message", event => {
  const message = event.data;
  if (!message || message.type !== "regions" || typeof message.regions !== "object") return;
  const anchor = focusAnchor(document.activeElement);
  saveStudio();
  for (const [name, html] of Object.entries(message.regions)) {
    const region = document.querySelector("[data-region=" + CSS.escape(name) + "]");
    if (region && typeof html === "string") region.innerHTML = html;
  }
  hydrate();
  restoreFocus(anchor);
});

document.addEventListener("click", event => {
  const element = event.target instanceof Element ? event.target : null;
  if (!element) return;
  const inspector = element.closest("button[data-inspect-run]");
  if (inspector) { inspectRun(inspector.dataset.inspectRun, true); return; }
  const preset = element.closest("button[data-preset]");
  if (preset) { applyPreset(preset.dataset.preset); return; }
  if (element.closest("button[data-save-scenario]")) {
    if (!studioProblems().invalid) vscode.postMessage({ action: "saveScenario", payload: studioPayload() });
    return;
  }
  const nav = element.closest("button[data-tab]");
  if (nav) { selectTab(nav.dataset.tab, nav.getAttribute("role") !== "tab"); return; }
  const action = element.closest("button[data-action]");
  if (action && !action.disabled) vscode.postMessage({ action: action.dataset.action });
});
document.addEventListener("input", event => {
  if (form() && form().contains(event.target)) { saveStudio(); updatePreview(); }
});
document.addEventListener("change", event => {
  if (event.target instanceof HTMLSelectElement && event.target.id === "language") {
    vscode.postMessage({ language: event.target.value });
    return;
  }
  if (form() && form().contains(event.target)) { syncStudioFields(); saveStudio(); updatePreview(); }
});
document.addEventListener("submit", event => {
  if (event.target !== form()) return;
  event.preventDefault();
  if (studioProblems().invalid) return;
  saveStudio();
  vscode.postMessage({ action: "runCustom", payload: studioPayload() });
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const open = document.activeElement && document.activeElement.closest && document.activeElement.closest(".run-detail");
  if (!open) return;
  const control = $$("button[data-inspect-run]").find(button => button.getAttribute("aria-controls") === open.id);
  if (control) { event.preventDefault(); control.focus(); }
});
document.addEventListener("focusin", event => {
  const anchor = focusAnchor(event.target);
  if (anchor) remember({ focusAnchor: anchor });
});

selectTab(typeof state().activeTab === "string" ? state().activeTab : "overview", false);
hydrate();
restoreFocus(state().focusAnchor);
`;
