"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { resolveCliArgsFromVSCodeExecutablePath } = require("@vscode/test-electron");

/**
 * Resolves how to run the VS Code CLI of a downloaded build without a shell.
 * On Windows the resolved binary is the code.cmd shim, which Node cannot spawn with
 * shell:false (EINVAL); run Code.exe in Node mode on resources/app/out/cli.js instead,
 * exactly as the shim does.
 */
function vscodeCliCommand(executable) {
  const [binary, ...prefix] = resolveCliArgsFromVSCodeExecutablePath(executable);
  if (!/\.cmd$/i.test(binary)) return { binary, args: prefix, env: {} };
  const appRoot = path.resolve(path.dirname(binary), "..");
  const electron = path.join(appRoot, "Code.exe");
  const cliJs = path.join(appRoot, "resources", "app", "out", "cli.js");
  if (!fs.existsSync(electron) || !fs.existsSync(cliJs)) {
    throw new Error("Installed VS Code Windows archive is missing its native CLI");
  }
  return { binary: electron, args: [cliJs, ...prefix], env: { ELECTRON_RUN_AS_NODE: "1" } };
}

module.exports = { vscodeCliCommand };
