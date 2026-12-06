// Bundles the MCP server (src/mcp.mts) to out/mcp.mjs and writes its static tool manifest, out/mcp-tools.json,
// which the ArmotuSitio IDE reads to know the tools and which ones only read. The VSIX ships no node_modules, so the
// kit and the MCP SDK travel inside the bundle; their license texts go to out/mcp-licenses.txt
// (see THIRD_PARTY_NOTICES.md).
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const { metafile } = await build({
  entryPoints: ["src/mcp.mts"], outfile: "out/mcp.mjs", bundle: true, minify: true, format: "esm", platform: "node",
  target: "node22", legalComments: "none", logLevel: "warning", metafile: true,
  define: { __SATURIVO_VERSION__: JSON.stringify(version) },
  // Bundled CommonJS dependencies still call require().
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
});

/** The package (last node_modules segment) of every bundled input, with its license text. */
const packages = new Set(Object.keys(metafile.inputs).flatMap(input => {
  const found = input.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/g);
  return found ? [found[found.length - 1].slice("node_modules/".length)] : [];
}));
const notices = [...packages].sort().map(name => {
  const folder = "node_modules/" + name;
  const manifest = JSON.parse(readFileSync(folder + "/package.json", "utf8"));
  const licenseFile = readdirSync(folder).find(file => /^(?:license|licence|copying)(?:\.(?:md|txt))?$/i.test(file));
  if (!licenseFile) { throw new Error("No license file for bundled package " + name); }
  return "## " + name + " " + manifest.version + " (" + manifest.license + ")\n\n" + readFileSync(folder + "/" + licenseFile, "utf8").trim() + "\n";
});
writeFileSync("out/mcp-licenses.txt", "Third-party packages bundled in out/mcp.mjs\n\n" + notices.join("\n"));

execFileSync(process.execPath, [
  "node_modules/@armotusitio/mcp-kit/dist/manifest-cli.js", "out/mcp.mjs", "out/mcp-tools.json",
], { stdio: "inherit" });
