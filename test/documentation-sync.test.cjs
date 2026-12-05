"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const pkg = require("../package.json");
const read = file => fs.readFileSync(file, "utf8");
const READMES = { en: "README.md", es: "docs/README_ES.md", "pt-br": "docs/README_PT-BR.md" };

test("documentation describes the packaged version as the current release", () => {
  const status = read("STATUS.md");
  const changelog = read("CHANGELOG.md");
  assert(status.includes("Saturivo " + pkg.version), "STATUS.md must describe the packaged version");
  assert.match(changelog, new RegExp("^## \\[" + pkg.version.replace(/\./g, "\\.") + "\\] — \\d{4}-\\d{2}-\\d{2}$", "m"),
    "CHANGELOG needs a dated entry for the packaged version");
  for (const [language, file] of Object.entries(READMES)) {
    const readme = read(file);
    assert(readme.includes("Saturivo " + pkg.version), file + " must name the packaged version");
    assert.doesNotMatch(readme, /release candidate|\(candidate\)|candidata|NO PUBLICADO|not published until/i,
      file + " must not describe the current version as unreleased");
    assert.doesNotMatch(readme, /Saturivo 0\.\d+\.\d+/, file + " must not present an older version as current");
    assert.match(readme, /control-center-overview/, file + " must show the current Control Center");
    assert(readme.includes("npx --yes github:Drako01/saturivo#v" + pkg.version + " run "),
      file + " must document the command line for the packaged version");
    const tags = [...readme.matchAll(/saturivo#v(\d+\.\d+\.\d+)/g)].map(match => match[1]);
    assert(tags.every(tag => tag === pkg.version), file + " must not point CI at another version: " + tags.join(", "));
    assert(language === "en" ? /Check setup/.test(readme) : true);
  }
  assert.match(read(READMES.es), /Verificar instalación/);
  assert.match(read(READMES["pt-br"]), /Verificar instalação/);
});

test("every README screenshot exists", () => {
  for (const file of Object.values(READMES)) {
    const base = file.startsWith("docs/") ? "docs/" : "";
    for (const [, src] of read(file).matchAll(/!\[[^\]]*\]\(([^)]+\.png)\)/g)) {
      assert(fs.existsSync(require("node:path").normalize(base + src)), file + " references missing " + src);
    }
  }
});
