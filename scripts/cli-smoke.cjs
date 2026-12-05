"use strict";
// End-to-end check of the saturivo command line with a real k6 against a loopback fixture:
// write method, secret header, body, every report format, exit codes and secret hygiene.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const CLI = path.resolve(__dirname, "../out/src/cli/main.js");
const SECRET = "cli-smoke-" + Math.random().toString(36).slice(2);

// Asynchronous on purpose: the fixture server shares this event loop.
function cli(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], { env: { ...process.env, ...env } });
    let out = "", err = "";
    child.stdout.on("data", chunk => { out += chunk; });
    child.stderr.on("data", chunk => { err += chunk; });
    const timer = setTimeout(() => child.kill(), 120_000);
    child.on("error", reject);
    child.on("close", code => { clearTimeout(timer); resolve({ code, out, err }); });
  });
}

async function main() {
  const seen = { ok: 0, badAuth: 0, badBody: 0 };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      if (req.url === "/fail") { res.statusCode = 500; res.end(); return; }
      if (req.method !== "POST" || req.headers.authorization !== "Bearer " + SECRET) seen.badAuth++;
      else if (body !== '{"sku":42}') seen.badBody++;
      else seen.ok++;
      res.setHeader("Content-Type", "application/json");
      res.end('{"ok":true}');
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "saturivo-cli-smoke-"));
  const file = (name) => path.join(dir, name);
  const post = () => [file("post.json"), "--max-requests", "100000"];
  try {
    await fs.writeFile(file("post.json"), JSON.stringify({
      version: 1, name: "CLI POST", target: "http://127.0.0.1:" + port + "/orders", method: "POST",
      durationSeconds: 5, virtualUsers: 1, maxRequests: 100000, slo: { maxP95Ms: 5000, maxErrorPercent: 1 },
      headers: { "Content-Type": "application/json", Authorization: "Bearer {{secret:API_TOKEN}}" },
      body: '{"sku":42}',
    }));
    await fs.writeFile(file("fail.json"), JSON.stringify({
      version: 1, name: "CLI failing objective", target: "http://127.0.0.1:" + port + "/fail",
      durationSeconds: 5, virtualUsers: 1, slo: { maxErrorPercent: 1 },
    }));

    const refused = await cli(["run", ...post()], { SATURIVO_SECRET_API_TOKEN: SECRET });
    assert.equal(refused.code, 3, "write methods need --allow-write: " + refused.err);
    assert.equal(seen.ok + seen.badAuth + seen.badBody, 0, "nothing is sent when refused");

    const missing = await cli(["run", ...post(), "--allow-write"]);
    assert.equal(missing.code, 3, missing.err);
    assert.match(missing.err, /SATURIVO_SECRET_API_TOKEN/);

    const outputs = ["--json", file("out/run.json"), "--markdown", file("out/run.md"),
      "--html", file("out/run.html"), "--junit", file("out/junit.xml")];
    const pass = await cli(["run", ...post(), "--allow-write", ...outputs], { SATURIVO_SECRET_API_TOKEN: SECRET });
    assert.equal(pass.code, 0, pass.out + pass.err);
    assert.match(pass.out, /Objective: pass/);
    assert(seen.ok > 0, "requests carried the resolved secret and body");
    assert.equal(seen.badAuth + seen.badBody, 0);
    for (const name of ["run.json", "run.md", "run.html", "junit.xml"]) {
      const text = await fs.readFile(file("out/" + name), "utf8");
      assert(!text.includes(SECRET), name + " must not contain the secret");
      assert(!text.includes('{"sku":42}') && !text.includes('\\"sku\\":42'), name + " must not contain the body");
    }
    assert.match(await fs.readFile(file("out/junit.xml"), "utf8"), /failures="0" errors="0"/);

    const again = await cli(["run", ...post(), "--allow-write", "--baseline", file("out/run.json")],
      { SATURIVO_SECRET_API_TOKEN: SECRET });
    assert.equal(again.code, 0, again.err);
    assert.match(again.out, /Baseline: comparable/);

    const fail = await cli(["run", file("fail.json"), "--junit", file("out/fail.xml")]);
    assert.equal(fail.code, 1, fail.out + fail.err);
    assert.match(await fs.readFile(file("out/fail.xml"), "utf8"), /<failure /);
    console.log("Saturivo CLI end-to-end with real k6: PASS");
  } finally {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
