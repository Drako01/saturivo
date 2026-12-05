/**
 * Control Center and report styles. Surfaces and text come from the VS Code
 * theme; Saturivo's teal and saturation orange only accent state and data, so
 * contrast follows the theme the user picked. Standalone reports fall back to
 * the same tokens with light and dark values of their own.
 */
export const THEME_TOKENS = `
* { box-sizing:border-box; }
:root {
  color-scheme:light dark;
  --accent:#5AD6D1; --accent-2:#FFAB54;
  --fg:var(--vscode-foreground,#E6EDF3); --bg:var(--vscode-editor-background,#0F1A22);
  --muted:var(--vscode-descriptionForeground,#9AA7B1);
  --line:var(--vscode-widget-border,var(--vscode-panel-border,rgba(128,128,128,.32)));
  --card:var(--vscode-editorWidget-background,#152430);
  --warn:var(--vscode-editorWarning-foreground,#E9B765);
  --danger:var(--vscode-errorForeground,#F08A80);
  --good:var(--vscode-testing-iconPassed,#4CC38A);
  --focus:var(--vscode-focusBorder,#5AD6D1);
  --btn-fg:var(--vscode-button-foreground,#06161B); --btn-bg:var(--vscode-button-background,#5AD6D1);
  --btn-hover:var(--vscode-button-hoverBackground,#7FE1DD);
  --tint:color-mix(in srgb,var(--accent) 12%,transparent);
  --shadow:0 1px 2px rgba(0,0,0,.18),0 10px 28px -16px rgba(0,0,0,.45);
  --radius:12px; --radius-lg:18px;
  --space-1:4px; --space-2:8px; --space-3:12px; --space-4:16px; --space-5:24px; --space-6:32px;
}
body.vscode-light { --accent:#0F7F86; --accent-2:#B05A0E; --shadow:0 1px 2px rgba(12,24,34,.07),0 12px 28px -18px rgba(12,24,34,.3); }
body.vscode-high-contrast, body.vscode-high-contrast-light { --line:var(--vscode-contrastBorder); --card:transparent; --accent:var(--vscode-focusBorder); --accent-2:var(--vscode-focusBorder); --tint:transparent; --shadow:none; }
body { margin:0; color:var(--fg); background:var(--bg); font-family:var(--vscode-font-family,system-ui,sans-serif); font-size:var(--vscode-font-size,13px); line-height:1.5; -webkit-font-smoothing:antialiased; }
[hidden] { display:none !important; }
h1,h2,h3,h4,p { margin:0; }
button,select,input,textarea { font:inherit; }
:is(a,button,select,input,textarea,summary,[tabindex]):focus-visible { outline:2px solid var(--focus); outline-offset:2px; }
code,kbd { font-family:var(--vscode-editor-font-family,ui-monospace,monospace); font-size:.92em; overflow-wrap:anywhere; }
.icon { width:16px; height:16px; flex:none; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; vertical-align:-3px; }
.visually-hidden { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.eyebrow { color:var(--muted); font-size:.78em; font-weight:650; letter-spacing:.09em; text-transform:uppercase; }
.note { color:var(--muted); font-size:.93em; }
.note .icon { vertical-align:-3px; }
.num { text-align:right; font-variant-numeric:tabular-nums; }

/* Status: never color alone, every pill carries its word. */
.pill { display:inline-flex; align-items:center; flex:none; padding:2px 10px; font-size:.82em; font-weight:650; letter-spacing:.03em; border-radius:999px; border:1px solid color-mix(in srgb,var(--tone) 55%,transparent); background:color-mix(in srgb,var(--tone) 12%,transparent); color:var(--fg); white-space:nowrap; }
.tone-good { --tone:var(--good); } .tone-critical { --tone:var(--danger); } .tone-warning { --tone:var(--warn); }
.tone-neutral { --tone:var(--muted); } .tone-info { --tone:var(--accent); } .tone-success { --tone:var(--good); } .tone-error { --tone:var(--danger); }

/* Charts: one accent hue for magnitude, reserved hues for HTTP status. */
.chart { margin:var(--space-3) 0 0; }
.chart svg { display:block; width:100%; height:auto; overflow:visible; }
.gridline { stroke:var(--line); stroke-width:1; }
.tick,.axis-label { fill:var(--muted); font-size:11px; }
.value-label { fill:var(--fg); font-size:11.5px; font-weight:600; font-variant-numeric:tabular-nums; }
.bar { fill:color-mix(in srgb,var(--accent) 55%,transparent); }
.bar.emphasis,.bar.latest { fill:var(--accent); }
.bar.baseline { fill:color-mix(in srgb,var(--muted) 55%,transparent); }
.series { fill:none; stroke:var(--accent); stroke-width:2; stroke-linejoin:round; stroke-linecap:round; }
.point { fill:var(--bg); stroke:var(--accent); stroke-width:2; }
.hit { fill:transparent; }
.mark:hover .bar,.mark:hover .point { filter:brightness(1.18); }
.mark:hover .point { r:6px; }
.reference line { stroke:var(--accent-2); stroke-width:1.5; stroke-dasharray:4 3; }
.reference text { fill:var(--fg); font-size:11px; font-weight:600; }
.status-2xx { --status:var(--vscode-charts-green,#4CC38A); } .status-3xx { --status:var(--vscode-charts-blue,#6AA9F2); }
.status-1xx { --status:var(--vscode-charts-purple,#B48EF0); } .status-4xx { --status:var(--vscode-charts-yellow,#E9C46A); }
.status-5xx { --status:var(--vscode-charts-red,#F07A70); } .status-unknown { --status:var(--muted); }
.status-fill { fill:var(--status); }
.legend { display:flex; flex-wrap:wrap; gap:var(--space-2) var(--space-4); margin:var(--space-3) 0 0; padding:0; list-style:none; }
.legend li { display:flex; align-items:center; gap:6px; font-size:.93em; }
.legend strong { font-variant-numeric:tabular-nums; }
.legend small { color:var(--muted); }
.legend.compact { margin:0 0 var(--space-2); }
.swatch { width:10px; height:10px; border-radius:3px; background:var(--status,var(--accent)); }
.swatch.baseline { background:color-mix(in srgb,var(--muted) 55%,transparent); } .swatch.latest { background:var(--accent); }
.multiples { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:var(--space-3); }
.multiple { padding:var(--space-3); border:1px solid var(--line); border-radius:10px; }
.multiple svg { height:36px; }
.multiple-head,.multiple-values { display:flex; justify-content:space-between; gap:var(--space-2); font-size:.92em; }
.multiple-head span:first-child { font-weight:650; }
.multiple-values { color:var(--muted); margin-top:4px; font-variant-numeric:tabular-nums; }
.multiple-values strong { color:var(--fg); }
.delta { font-size:.88em; font-weight:650; font-variant-numeric:tabular-nums; }
.delta-better { color:var(--good); } .delta-worse { color:var(--danger); } .delta-same { color:var(--muted); }
.chart-data { margin-top:var(--space-2); color:var(--muted); font-size:.92em; }
.chart-data summary { cursor:pointer; width:max-content; }
.chart-empty { padding:var(--space-6) var(--space-3); color:var(--muted); text-align:center; }
.table-wrap { width:100%; overflow-x:auto; }
table { width:100%; border-collapse:collapse; }
th,td { padding:10px 12px; text-align:left; border-bottom:1px solid var(--line); vertical-align:top; }
thead th { color:var(--muted); font-size:.86em; font-weight:650; }
tbody tr:last-child > * { border-bottom:0; }
tbody th strong,tbody th small { display:block; }
tbody th small { color:var(--muted); font-weight:400; }
@media (forced-colors:active) { .bar,.bar.latest,.status-fill,.series,.point { forced-color-adjust:auto; } .bar.baseline { fill:GrayText; } .pill,.card,.tile { border:1px solid CanvasText; } }
@media (prefers-reduced-motion:reduce) { * { animation:none !important; transition:none !important; scroll-behavior:auto !important; } }
`;

export const CONTROL_CENTER_STYLE = `${THEME_TOKENS}
.shell { max-width:1180px; margin:0 auto; padding:0 var(--space-5) var(--space-6); }
.skip-link { position:fixed; top:-80px; left:12px; z-index:20; padding:8px 14px; color:var(--btn-fg); background:var(--btn-bg); border-radius:8px; }
.skip-link:focus-visible { top:12px; }

/* Header: identity, the target being tested, language and state. */
.topbar { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-3) var(--space-4); padding:var(--space-5) 0 var(--space-4); }
.brand { display:flex; align-items:center; gap:var(--space-3); }
.logo { display:block; width:40px; height:40px; flex:none; }
.logo svg { display:block; width:100%; height:100%; }
h1 { font-size:19px; font-weight:700; letter-spacing:-.01em; line-height:1.1; }
.tagline { color:var(--muted); font-size:.9em; }
.version { padding:1px 8px; color:var(--muted); font-size:.82em; border:1px solid var(--line); border-radius:999px; }
.target-chip { display:flex; flex:1 1 320px; flex-wrap:wrap; align-items:center; gap:6px 10px; min-width:0; padding:6px 6px 6px 12px; background:var(--card); border:1px solid var(--line); border-radius:999px; }
.chip-label { color:var(--muted); font-size:.85em; }
.target-chip code { flex:1 1 160px; min-width:0; }
.host { color:var(--muted); font-size:.85em; }
.header-tools { display:flex; align-items:center; gap:var(--space-3); margin-left:auto; }
.language { display:inline-flex; align-items:center; gap:6px; color:var(--muted); }
select,input,textarea { width:100%; min-height:32px; padding:6px 10px; color:var(--vscode-input-foreground,var(--fg)); background:var(--vscode-input-background,var(--bg)); border:1px solid var(--vscode-input-border,var(--line)); border-radius:8px; }
.language select { width:auto; color:var(--vscode-dropdown-foreground,var(--fg)); background:var(--vscode-dropdown-background,var(--bg)); }
textarea { resize:vertical; font-family:var(--vscode-editor-font-family,monospace); font-size:.92em; }
.state { display:inline-flex; align-items:center; gap:8px; font-weight:600; white-space:nowrap; }
.state .dot { width:9px; height:9px; border-radius:50%; background:var(--good); box-shadow:0 0 0 4px color-mix(in srgb,var(--good) 20%,transparent); }
.state.busy .dot { background:var(--accent-2); box-shadow:0 0 0 4px color-mix(in srgb,var(--accent-2) 25%,transparent); animation:blink 1.1s ease-in-out infinite; }

/* Buttons: one primary per area; disabled ones explain themselves. */
.btn { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:34px; padding:6px 14px; cursor:pointer; white-space:nowrap; text-decoration:none; border-radius:9px; border:1px solid var(--vscode-button-border,transparent); transition:background-color .12s ease,border-color .12s ease,transform .12s ease; }
.btn-primary { color:var(--btn-fg); background:var(--btn-bg); font-weight:650; }
.btn-primary:hover:enabled { background:var(--btn-hover); }
.btn-secondary { color:var(--vscode-button-secondaryForeground,var(--fg)); background:var(--vscode-button-secondaryBackground,transparent); border-color:var(--vscode-button-border,var(--line)); }
.btn-secondary:hover:enabled { background:var(--vscode-button-secondaryHoverBackground,var(--vscode-list-hoverBackground)); }
.btn-quiet { color:var(--fg); background:transparent; border-color:var(--line); }
.btn-quiet:hover:enabled,a.btn-quiet:hover { background:var(--vscode-list-hoverBackground); }
.btn-danger { color:var(--danger); background:transparent; border-color:color-mix(in srgb,var(--danger) 45%,transparent); }
.btn-danger:hover:enabled { background:color-mix(in srgb,var(--danger) 12%,transparent); }
.btn:active:enabled { transform:translateY(1px); }
.btn:disabled { cursor:not-allowed; opacity:.5; }
.target-chip .btn { min-height:28px; padding:2px 12px; border-radius:999px; }
.link { padding:0; color:var(--vscode-textLink-foreground,var(--accent)); background:none; border:0; cursor:pointer; font-weight:600; }
.link:hover:enabled { text-decoration:underline; }
.link:disabled { opacity:.5; cursor:not-allowed; }
.actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); margin-top:var(--space-4); }
.note.locked { display:flex; align-items:center; gap:8px; margin-top:var(--space-3); padding:8px 12px; border:1px dashed var(--line); border-radius:10px; }

/* Live run and messages. */
.status { display:flex; flex-direction:column; gap:var(--space-2); }
.status:empty { display:none; }
.notice { display:flex; align-items:flex-start; gap:10px; padding:10px 14px; background:var(--card); border:1px solid var(--line); border-left:3px solid var(--tone); border-radius:10px; }
.notice .icon { margin-top:2px; color:var(--tone); }
.live { padding:var(--space-4); background:var(--card); border:1px solid color-mix(in srgb,var(--accent-2) 45%,var(--line)); border-radius:var(--radius); box-shadow:var(--shadow); }
.live-head { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2) var(--space-3); }
.live-head strong { flex:1; min-width:0; overflow-wrap:anywhere; }
.live-badge { display:inline-flex; align-items:center; gap:6px; padding:1px 9px; font-size:.78em; font-weight:700; letter-spacing:.08em; text-transform:uppercase; border:1px solid color-mix(in srgb,var(--accent-2) 60%,transparent); border-radius:999px; }
.live-badge::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--accent-2); animation:pulse 1.8s ease-out infinite; }
.live-time { color:var(--muted); font-variant-numeric:tabular-nums; }
.track { position:relative; display:flex; gap:2px; height:10px; margin-top:var(--space-3); overflow:hidden; background:color-mix(in srgb,var(--line) 60%,transparent); border-radius:6px; }
.track .phase { flex-grow:var(--grow,1); height:100%; opacity:.28; }
.phase-warmup { background:var(--accent-2); } .phase-measurement { background:var(--accent); } .phase-cooldown { background:var(--vscode-charts-blue,#6AA9F2); }
.track .fill { position:absolute; inset:0 auto 0 0; width:0; background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 85%,transparent),var(--accent)); border-radius:6px; transition:width .9s linear; }
.track.indeterminate span { position:absolute; inset:0 auto 0 0; width:30%; background:var(--accent); border-radius:6px; animation:slide 1.4s ease-in-out infinite alternate; }
.live-phase { margin-top:6px; color:var(--muted); font-size:.9em; }

/* The one thing worth doing now. */
.next-region { margin-top:var(--space-4); }
.next { position:relative; overflow:hidden; background:var(--card); border:1px solid var(--line); border-radius:var(--radius-lg); box-shadow:var(--shadow); }
.next::before { content:""; position:absolute; inset:0; pointer-events:none; background:radial-gradient(110% 140% at 100% 0%,color-mix(in srgb,var(--accent-2) 12%,transparent),transparent 55%),radial-gradient(90% 120% at 0% 0%,var(--tint),transparent 60%); }
.next.attention { border-color:color-mix(in srgb,var(--warn) 55%,var(--line)); }
body.vscode-high-contrast .next::before, body.vscode-high-contrast-light .next::before { display:none; }
.hero { position:relative; display:flex; gap:var(--space-4); padding:var(--space-5); }
.medal { display:grid; place-items:center; flex:none; width:52px; height:52px; color:var(--accent); background:var(--tint); border:1px solid color-mix(in srgb,var(--accent) 40%,transparent); border-radius:15px; }
.medal .icon { width:26px; height:26px; }
.attention .medal { color:var(--warn); background:color-mix(in srgb,var(--warn) 12%,transparent); border-color:color-mix(in srgb,var(--warn) 45%,transparent); }
.copy { flex:1; min-width:0; }
.next h2 { margin:4px 0 6px; font-size:21px; font-weight:700; letter-spacing:-.015em; line-height:1.25; }
.next p { max-width:68ch; opacity:.88; }
.stages { position:relative; display:flex; margin:0; padding:var(--space-3) var(--space-5); list-style:none; border-top:1px solid var(--line); counter-reset:stage; }
.stages li { display:flex; flex:1; align-items:center; gap:8px; min-width:0; counter-increment:stage; }
.stages li:last-child { flex:none; }
.stages li:not(:last-child)::after { content:""; flex:1; height:2px; margin:0 10px 0 4px; border-radius:2px; background:var(--line); }
.stages li::before { content:counter(stage); display:grid; place-items:center; flex:none; width:22px; height:22px; font-size:.84em; border:1px solid var(--line); border-radius:50%; }
.stages li.done::before { content:"✓"; border-color:var(--accent); background:var(--tint); }
.stages li.done:not(:last-child)::after { background:var(--accent); }
.stages li.current { font-weight:700; }
.stages li.current::before { border:2px solid var(--accent); }
.stages li.todo { color:var(--muted); }

/* Tabs. */
.tabs { position:sticky; top:0; z-index:5; display:flex; gap:4px; margin:var(--space-5) 0 0; padding:var(--space-2) 0; overflow-x:auto; background:var(--bg); border-bottom:1px solid var(--line); }
[role=tab] { display:inline-flex; align-items:center; gap:8px; min-height:36px; padding:6px 14px; cursor:pointer; white-space:nowrap; color:var(--muted); background:transparent; border:1px solid transparent; border-radius:999px; }
[role=tab]:hover { color:var(--fg); background:var(--vscode-list-hoverBackground); }
[role=tab][aria-selected=true] { color:var(--fg); font-weight:650; background:var(--tint); border-color:color-mix(in srgb,var(--accent) 50%,transparent); }
[role=tab][aria-selected=true] .icon { color:var(--accent); }
[role=tabpanel] { padding-top:var(--space-5); animation:rise .16s ease-out; }
[role=tabpanel]:focus-visible { outline-offset:6px; }

/* Content blocks. */
.section-head { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:var(--space-3); margin-bottom:var(--space-4); }
.section-head h2 { margin:2px 0; font-size:20px; font-weight:700; letter-spacing:-.01em; }
.section-head p { color:var(--muted); max-width:72ch; }
.section-head .actions { margin-top:0; }
.meta { color:var(--muted); }
.card { margin-top:var(--space-4); padding:var(--space-5); background:var(--card); border:1px solid var(--line); border-radius:var(--radius); }
.card.flush { padding:0; overflow:hidden; }
.grid { display:grid; gap:0 var(--space-4); }
.grid.two { grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr)); }
.card-head { display:flex; justify-content:space-between; align-items:flex-start; gap:var(--space-3); }
.card h3 { font-size:15px; font-weight:700; }
.card h3 .icon { color:var(--accent); }
.card h4 { margin:var(--space-4) 0 var(--space-2); font-size:13px; font-weight:700; }
.card-head p { margin-top:2px; color:var(--muted); }
.kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:var(--space-3); }
.kpi { display:flex; flex-direction:column; gap:4px; padding:var(--space-4); background:var(--card); border:1px solid var(--line); border-radius:var(--radius); }
.kpi:first-child { border-top:2px solid var(--accent); }
.kpi-label { color:var(--muted); font-size:.86em; font-weight:650; }
.kpi-value { font-size:26px; font-weight:700; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.kpi-hint { color:var(--muted); font-size:.88em; }
.facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:var(--space-2); margin:var(--space-3) 0 0; }
.facts > div { padding:10px 12px; border:1px solid var(--line); border-radius:10px; }
.facts dt { color:var(--muted); font-size:.86em; }
.facts dd { margin:2px 0 0; font-weight:650; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.findings,.bullets,.checks { margin:var(--space-3) 0 0; padding:0; list-style:none; }
.findings li { display:flex; gap:8px; padding:6px 0; color:var(--fg); }
.findings .icon { margin-top:2px; color:var(--warn); }
.bullets li { position:relative; padding:4px 0 4px 18px; }
.bullets li::before { content:""; position:absolute; left:2px; top:12px; width:6px; height:6px; border-radius:50%; background:var(--accent); }
.checks li { display:flex; align-items:flex-start; gap:10px; padding:8px 0; border-bottom:1px solid var(--line); }
.checks li:last-child { border-bottom:0; }
.checks strong { display:block; }
.checks span { color:var(--muted); }
.checks .dot { flex:none; width:10px; height:10px; margin-top:6px; border-radius:50%; background:var(--tone); }
.empty-state { display:flex; flex-direction:column; align-items:center; gap:var(--space-3); padding:var(--space-6) var(--space-4); text-align:center; background:var(--card); border:1px dashed var(--line); border-radius:var(--radius-lg); }
.empty-state.compact { padding:var(--space-5); }
.empty-state p { max-width:52ch; color:var(--muted); }
.empty-mark { width:64px; height:64px; }
.empty-mark svg { width:100%; height:100%; }
.foot { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:var(--space-3); margin-top:var(--space-4); }
.fingerprint { display:flex; flex-direction:column; gap:2px; margin-top:var(--space-3); }
.fingerprint span { color:var(--muted); font-size:.86em; }
.callout { display:flex; gap:8px; padding:10px 12px; border-left:3px solid var(--tone,var(--accent)); background:color-mix(in srgb,var(--tone,var(--accent)) 8%,transparent); border-radius:0 8px 8px 0; }
.callout.invalid { --tone:var(--danger); }

/* Tiles: presets and diagnostic tools. */
.tiles { display:grid; gap:var(--space-3); }
.tiles.four { grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr)); }
.tiles.three { grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr)); }
.tile { display:flex; flex-direction:column; gap:6px; padding:var(--space-4); background:var(--card); border:1px solid var(--line); border-radius:var(--radius); transition:border-color .12s ease,transform .12s ease,box-shadow .12s ease; }
.tile:hover { border-color:color-mix(in srgb,var(--accent) 55%,var(--line)); box-shadow:var(--shadow); }
.tile h3 { font-size:15px; font-weight:700; }
.tile p { color:var(--muted); flex:1; }
.tile-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2) var(--space-3); margin-top:var(--space-2); }
.chip { display:grid; place-items:center; width:36px; height:36px; color:var(--accent); background:var(--tint); border-radius:10px; }
.chip .icon { width:20px; height:20px; }
.shape { display:flex; align-items:flex-end; gap:4px; height:44px; margin-bottom:var(--space-2); padding-bottom:2px; border-bottom:1px solid var(--line); }
.shape span { flex:1; height:50%; background:color-mix(in srgb,var(--accent) 55%,transparent); border-radius:4px 4px 0 0; }
.shape-stress span { height:85%; }
.shape-arrival span { height:40%; background:color-mix(in srgb,var(--accent-2) 70%,transparent); }
.shape-ramp span:nth-child(1) { height:15%; } .shape-ramp span:nth-child(2) { height:40%; } .shape-ramp span:nth-child(3) { height:80%; }
.shape-ramp span:nth-child(4) { height:92%; } .shape-ramp span:nth-child(5) { height:50%; } .shape-ramp span:nth-child(6) { height:12%; }
.shape-smoke span { height:22%; }

/* Scenario studio. */
.studio-grid { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(250px,1fr); gap:var(--space-5); margin-top:var(--space-4); align-items:start; }
fieldset { margin:0 0 var(--space-4); padding:0; border:0; }
legend { margin-bottom:var(--space-2); padding:0; font-weight:700; }
.fields { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:var(--space-3); }
.field { display:flex; flex-direction:column; gap:4px; min-width:0; }
.field > span { color:var(--muted); font-size:.88em; font-weight:650; }
.field small { color:var(--muted); font-size:.86em; }
.field.wide { grid-column:1 / -1; }
.target-note code { padding:6px 10px; border:1px dashed var(--line); border-radius:8px; }
.preview { position:sticky; top:64px; padding:var(--space-4); background:linear-gradient(150deg,var(--tint),transparent 70%); border:1px solid var(--line); border-radius:var(--radius); }
.preview h4 { margin:4px 0 var(--space-3); font-size:15px; }
.preview-facts { display:grid; grid-template-columns:1fr 1fr; gap:var(--space-2); margin:0 0 var(--space-3); }
.preview-facts div { padding:8px 10px; border:1px solid var(--line); border-radius:8px; }
.preview-facts dt { color:var(--muted); font-size:.84em; }
.preview-facts dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.stage-chart { display:flex; align-items:flex-end; gap:3px; height:64px; padding:6px; border:1px solid var(--line); border-radius:8px; }
.stage-segment { display:block; min-width:0; background:var(--accent); border-radius:4px 4px 0 0; }
.phase-track { display:flex; gap:2px; height:8px; margin-top:var(--space-2); overflow:hidden; border-radius:5px; background:var(--line); }
.phase-track span { display:block; min-width:0; height:100%; }
.phase-track [data-phase=warmup] { background:var(--accent-2); } .phase-track [data-phase=measurement] { background:var(--accent); }
.phase-track [data-phase=cooldown] { background:var(--vscode-charts-blue,#6AA9F2); }
.preview .callout { margin:var(--space-3) 0; }
.preview .note { margin-top:var(--space-2); }
.footer { display:flex; flex-wrap:wrap; justify-content:space-between; gap:var(--space-3); margin-top:var(--space-6); padding-top:var(--space-4); color:var(--muted); font-size:.9em; border-top:1px solid var(--line); }
kbd { padding:1px 6px; border:1px solid var(--line); border-bottom-width:2px; border-radius:5px; }

@keyframes blink { 50% { opacity:.35; } }
@keyframes pulse { 0% { box-shadow:0 0 0 0 color-mix(in srgb,var(--accent-2) 70%,transparent); } 100% { box-shadow:0 0 0 7px transparent; } }
@keyframes rise { from { opacity:0; transform:translateY(4px); } }
@keyframes slide { from { transform:translateX(-80%); } to { transform:translateX(330%); } }
@media (max-width:860px) { .studio-grid { grid-template-columns:1fr; } .preview { position:static; } }
@media (max-width:560px) {
  .shell { padding:0 var(--space-3) var(--space-5); }
  .hero { flex-direction:column; gap:var(--space-3); padding:var(--space-4); }
  .stages { padding:10px var(--space-4); }
  .stages .label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  .stages li.current .label { position:static; width:auto; height:auto; clip-path:none; }
  [role=tab] { padding:6px 10px; }
  [role=tab] span { display:none; }
  [role=tab][aria-selected=true] span { display:inline; }
  .header-tools { margin-left:0; }
}
`;
