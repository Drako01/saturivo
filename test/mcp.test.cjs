"use strict";
// The MCP server is bundled by `npm test` (scripts/build-mcp.mjs) to out/mcp.mjs before this suite runs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { runFixture } = require("../out/test/support/fixtures.js");

const root = path.resolve(__dirname, "..");
const bundle = path.join(root, "out", "mcp.mjs");
const loadServer = async () => (await import(pathToFileURL(bundle).href)).default;
const toolNamed = async name => (await loadServer()).tools.find(tool => tool.name === name);

const scenario = fields => JSON.stringify({ version: 1, durationSeconds: 10, virtualUsers: 2, ...fields });

function project() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "saturivo-mcp-")));
  const scenarios = path.join(dir, ".saturivo", "scenarios");
  fs.mkdirSync(scenarios, { recursive: true });
  fs.writeFileSync(path.join(scenarios, "checkout.json"), scenario({
    name: "Checkout", target: "http://127.0.0.1:8080/api?token=query-secret-value",
    headers: { "X-Api-Key": "{{secret:API_KEY}}", "X-Tenant": "tenant-inline-value" }, slo: { maxP95Ms: 300 },
  }));
  fs.writeFileSync(path.join(scenarios, "remote.json"), scenario({
    name: "Remote orders", target: "https://example.com/orders", method: "POST", body: "{}",
  }));
  fs.writeFileSync(path.join(scenarios, "too-long.json"), scenario({ name: "Too long", durationSeconds: 1000 }));
  fs.writeFileSync(path.join(scenarios, "broken.json"), "{");
  fs.mkdirSync(path.join(dir, "results"));
  fs.writeFileSync(path.join(dir, "results", "before.json"), JSON.stringify(runFixture(0)));
  fs.writeFileSync(path.join(dir, "results", "after.json"), JSON.stringify(runFixture(1)));
  fs.writeFileSync(path.join(dir, "results", "not-json.json"), "nope");
  fs.writeFileSync(path.join(dir, "results", "not-a-run.json"), JSON.stringify({ a: 1 }));
  return dir;
}

function context(dir) {
  return {
    root: dir, locale: "en", signal: new AbortController().signal, progress: async () => {},
    resolvePath: async relative => {
      if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..")) {
        throw Object.assign(new Error("outside"), { code: "EXT_KIT_PATH_OUTSIDE_PROJECT" });
      }
      return path.join(dir, relative);
    },
  };
}

async function withProject(body) {
  const dir = project();
  try { await body(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("the manifest declares three read-only local tools and matches the package declaration", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "out", "mcp-tools.json"), "utf8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.deepEqual(manifest.tools.map(tool => [tool.name, tool.annotations.readOnlyHint, tool.annotations.destructiveHint,
    tool.annotations.openWorldHint]), [
    ["saturivo_check_scenarios", true, false, false],
    ["saturivo_compare_results", true, false, false],
    ["saturivo_check_setup", true, false, false],
  ]);
  assert.deepEqual(pkg.armotusitio.mcp, { protocol: 1, command: "node", args: ["out/mcp.mjs", "mcp"], tools: "out/mcp-tools.json" });
  assert.deepEqual(manifest.server, { name: "saturivo", version: pkg.version });
});

test("check_scenarios validates every file, names needed flags and never returns header values or query secrets", async () => {
  await withProject(async dir => {
    const result = await (await toolNamed("saturivo_check_scenarios")).run({}, context(dir));
    const byFile = Object.fromEntries(result.data.scenarios.map(item => [path.basename(item.file), item]));
    assert.equal(result.data.total, 4);
    assert.deepEqual(byFile["checkout.json"].needs, { allowRemote: false, allowWrite: false });
    assert.deepEqual(byFile["checkout.json"].headerNames, ["X-Api-Key", "X-Tenant"]);
    assert.deepEqual(byFile["checkout.json"].secretNames, ["API_KEY"]);
    assert.deepEqual(byFile["remote.json"].needs, { allowRemote: true, allowWrite: true });
    assert.equal(byFile["too-long.json"].valid, false);
    assert.equal(byFile["broken.json"].problem, "not valid JSON");
    const text = JSON.stringify(result);
    assert.doesNotMatch(text, /tenant-inline-value|query-secret-value/);
  });
});

test("check_scenarios with one file, and with no scenario folder", async () => {
  await withProject(async dir => {
    const tool = await toolNamed("saturivo_check_scenarios");
    const one = await tool.run({ file: ".saturivo/scenarios/remote.json" }, context(dir));
    assert.deepEqual(one.data.scenarios.map(item => item.name), ["Remote orders"]);
    fs.rmSync(path.join(dir, ".saturivo"), { recursive: true });
    const none = await tool.run({}, context(dir));
    assert.equal(none.data.total, 0);
    assert.match(none.summary, /No scenario files/);
    await assert.rejects(tool.run({ file: "../outside.json" }, context(dir)), { code: "EXT_KIT_PATH_OUTSIDE_PROJECT" });
  });
});

test("compare_results gives the same verdict as the comparison of the command line", async () => {
  await withProject(async dir => {
    const { compareRuns } = require("../out/src/core/comparison.js");
    const result = await (await toolNamed("saturivo_compare_results")).run(
      { baseline: "results/before.json", candidate: "results/after.json" }, context(dir));
    assert.deepEqual(result.data.comparison, compareRuns(runFixture(0), runFixture(1)));
    assert.match(result.data.report, /^# Saturivo · Performance run/);
    assert.match(result.summary, /^Comparison of Smoke: /);
  });
});

test("compare_results refuses files that are not JSON, not run evidence, too large or outside the project", async () => {
  await withProject(async dir => {
    const tool = await toolNamed("saturivo_compare_results");
    const compare = (baseline, candidate = "results/after.json") => tool.run({ baseline, candidate }, context(dir));
    await assert.rejects(compare("results/not-json.json"), { code: "EXT_SATURIVO_NOT_JSON" });
    await assert.rejects(compare("results/not-a-run.json"), { code: "EXT_SATURIVO_RESULT_INVALID" });
    fs.writeFileSync(path.join(dir, "results", "huge.json"), Buffer.alloc(4_000_001, 32));
    await assert.rejects(compare("results/huge.json"), { code: "EXT_SATURIVO_FILE_TOO_LARGE" });
    await assert.rejects(compare("../outside.json"), { code: "EXT_KIT_PATH_OUTSIDE_PROJECT" });
  });
});

test("check_setup answers whether or not k6 and Go are installed", async () => {
  await withProject(async dir => {
    const result = await (await toolNamed("saturivo_check_setup")).run({}, context(dir));
    assert.equal(typeof result.data.k6.available, "boolean");
    assert.equal(typeof result.data.go.available, "boolean");
    assert.match(result.summary, /saturivo\.k6Path/);
  });
});

test("the bundled server answers over stdio in the project the IDE passes", async () => {
  await withProject(async dir => {
    const child = spawn(process.execPath, [bundle, "mcp"], { env: { ...process.env, ARMOTUSITIO_PROJECT_ROOT: dir } });
    const responses = new Map();
    let buffer = "";
    const done = new Promise((resolve, reject) => {
      child.on("error", reject);
      child.stdout.on("data", chunk => {
        buffer += chunk;
        for (let end = buffer.indexOf("\n"); end >= 0; end = buffer.indexOf("\n")) {
          const message = JSON.parse(buffer.slice(0, end));
          buffer = buffer.slice(end + 1);
          responses.set(message.id, message);
          if (message.id === 1) {
            child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
            child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call",
              params: { name: "saturivo_check_scenarios", arguments: { file: ".saturivo/scenarios/checkout.json" } } }) + "\n");
          }
          if (message.id === 2) { child.kill(); resolve(); }
        }
      });
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } }) + "\n");
    await done;
    assert.equal(responses.get(1).result.serverInfo.name, "armotusitio-saturivo");
    assert.equal(responses.get(2).result.isError, undefined);
    assert.equal(responses.get(2).result.structuredContent.scenarios[0].name, "Checkout");
  });
});
