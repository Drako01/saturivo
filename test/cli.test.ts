import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXIT, exitCodeFor, parseCli, secretsFromEnvironment, USAGE } from "../src/cli/args";
import { main } from "../src/cli/main";

function harness(env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [], err: string[] = [];
  return { out, err, io: { out: (line: string) => out.push(line), err: (line: string) => err.push(line), env,
    signal: new AbortController().signal } };
}
const dir = mkdtempSync(join(tmpdir(), "saturivo-cli-test-"));
function scenarioFile(name: string, content: unknown): string {
  const file = join(dir, name);
  writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  return file;
}
const minimal = { version: 1, name: "Checkout", durationSeconds: 10, virtualUsers: 2 };

test("arguments: safe defaults, explicit widening and strict validation", () => {
  const run = parseCli(["run", "a.json", "--junit", "r.xml", "--max-vus", "5"]);
  assert.equal(run.kind, "run");
  if (run.kind !== "run") return;
  assert.equal(run.options.allowRemoteTargets, false);
  assert.equal(run.options.allowWriteMethods, false);
  assert.equal(run.options.maxVirtualUsers, 5);
  assert.equal(run.options.maxRequests, 10000);
  assert.deepEqual(run.outputs, { junit: "r.xml" });
  const wide = parseCli(["run", "a.json", "--allow-remote", "--allow-write", "--language", "pt-br"]);
  assert(wide.kind === "run" && wide.options.allowRemoteTargets && wide.options.allowWriteMethods && wide.options.language === "pt-br");
  assert.deepEqual(parseCli(["--help"]), { kind: "help" });
  assert.deepEqual(parseCli(["-v"]), { kind: "version" });
  for (const argv of [[], ["deploy", "a.json"], ["run"], ["run", "a.json", "b.json"], ["run", "a.json", "--max-vus", "0"],
    ["run", "a.json", "--max-vus", "1.5"], ["run", "a.json", "--max-requests", "99"], ["run", "a.json", "--nope"],
    ["run", "a.json", "--language", "auto"], ["validate", "a.json", "--junit", "x.xml"]]) {
    assert.throws(() => parseCli(argv), { name: "UsageError" }, argv.join(" "));
  }
});

test("secrets come only from SATURIVO_SECRET_ variables the scenario names", () => {
  const secrets = secretsFromEnvironment(["TOKEN"], { SATURIVO_SECRET_TOKEN: "t", SATURIVO_SECRET_OTHER: "o", TOKEN: "x" });
  assert.deepEqual([...secrets], [["TOKEN", "t"]]);
});

test("exit codes map the objective for pipelines", () => {
  assert.equal(exitCodeFor("pass"), EXIT.ok);
  assert.equal(exitCodeFor("not-configured"), EXIT.ok);
  assert.equal(exitCodeFor(undefined), EXIT.ok);
  assert.equal(exitCodeFor("fail"), EXIT.sloFailed);
  assert.equal(exitCodeFor("inconclusive"), EXIT.inconclusive);
});

test("help, version and validate need no k6", async () => {
  const help = harness();
  assert.equal(await main(["--help"], help.io), EXIT.ok);
  assert.equal(help.out[0], USAGE);
  const version = harness();
  assert.equal(await main(["--version"], version.io), EXIT.ok);
  assert.equal(version.out[0], (JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version);
  const valid = harness();
  assert.equal(await main(["validate", scenarioFile("ok.json", minimal)], valid.io), EXIT.ok);
  assert.match(valid.out[0] ?? "", /^valid: Checkout \(GET constant-vus, 2 VUs, 10 s\)$/);
});

test("invalid scenarios, unsafe targets and missing secrets stop before any request", async () => {
  const cases: [readonly string[], RegExp][] = [
    [["validate", scenarioFile("bad.json", "{")], /not valid JSON/],
    [["validate", scenarioFile("typo.json", { ...minimal, virtualUser: 2 })], /unknown field "virtualUser"/],
    [["run", scenarioFile("remote.json", { ...minimal, target: "https://example.com/" })], /[Rr]emote targets are disabled/],
    [["run", scenarioFile("write.json", { ...minimal, method: "DELETE" }), "--k6", "definitely-missing-k6"], /Write methods are disabled/],
    [["run", scenarioFile("secret.json", { ...minimal, headers: { Authorization: "Bearer {{secret:API_TOKEN}}" } }),
      "--k6", "definitely-missing-k6"], /Set SATURIVO_SECRET_API_TOKEN/],
    [["run", scenarioFile("ok2.json", minimal), "--baseline", scenarioFile("notrun.json", { a: 1 })], /--baseline .*Invalid imported run/],
    [["ship", "x.json"], /Unknown command/],
  ];
  for (const [argv, message] of cases) {
    const io = harness();
    assert.equal(await main(argv, io.io), EXIT.usage, argv.join(" "));
    assert.match(io.err.join("\n"), message, argv.join(" "));
  }
});

test("a missing k6 binary is an execution error, not a pass", async () => {
  const io = harness();
  assert.equal(await main(["run", scenarioFile("ok3.json", minimal), "--k6", join(dir, "no-k6-here")], io.io), EXIT.execution);
  assert.match(io.err.join("\n"), /saturivo: /);
});
