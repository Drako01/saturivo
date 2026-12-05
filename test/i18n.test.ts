import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { ptBr } from "../src/i18n/pt-br";
import { format, isLanguageChoice, resolveLanguage, translate } from "../src/i18n";

const placeholders = (text: string): string => [...text.matchAll(/\{\d+\}/g)].map(match => match[0]).sort().join(",");

test("Spanish and Portuguese translate every key with the same placeholders", () => {
  for (const [name, dictionary] of [["es", es], ["pt-br", ptBr]] as const) {
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(en).sort(), name);
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      assert.ok(dictionary[key].trim(), name + ":" + key + " is empty");
      assert.equal(placeholders(dictionary[key]), placeholders(en[key]), name + ":" + key);
    }
  }
});

test("explicit choices win and auto follows the display language", () => {
  assert.equal(resolveLanguage("pt-br", "es-AR"), "pt-br");
  assert.equal(resolveLanguage("auto", "es-419"), "es");
  assert.equal(resolveLanguage("auto", "pt-BR"), "pt-br");
  assert.equal(resolveLanguage("auto", "de"), "en");
  assert.equal(resolveLanguage("klingon", "es"), "es", "an invalid setting falls back to auto");
  assert.equal(isLanguageChoice("auto"), true);
  assert.equal(isLanguageChoice("fr"), false);
});

test("format fills positional arguments and leaves missing ones visible", () => {
  assert.equal(format("{0} of {1}", 1, "two"), "1 of two");
  assert.equal(format("{0} and {1}", "a"), "a and {1}");
  assert.equal(translate("es", "actionCancel").length > 0, true);
});

test("manifest strings exist in every language", () => {
  const base = Object.keys(JSON.parse(readFileSync("package.nls.json", "utf8")) as object).sort();
  for (const file of ["package.nls.es.json", "package.nls.pt-br.json"]) {
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, "utf8")) as object).sort(), base, file);
  }
});
