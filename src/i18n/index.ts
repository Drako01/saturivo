/**
 * Runtime copy in English, Spanish (Argentina) and Portuguese (Brazil).
 * Every dictionary is typed against the English keys, so a missing or extra
 * translation fails compilation instead of rendering a raw key.
 */
import { en, type MessageKey } from "./en";
import { es } from "./es";
import { ptBr } from "./pt-br";

export type { MessageKey } from "./en";
export type Language = "en" | "es" | "pt-br";
export type LanguageChoice = "auto" | Language;
export const LANGUAGE_CHOICES: readonly LanguageChoice[] = ["auto", "en", "es", "pt-br"];

const DICTIONARIES: Readonly<Record<Language, Readonly<Record<MessageKey, string>>>> = {
  en, es, "pt-br": ptBr,
};

/** BCP 47 tags for <html lang> and Intl formatting. */
export const LOCALE_TAGS: Readonly<Record<Language, string>> = { en: "en-US", es: "es-AR", "pt-br": "pt-BR" };

export function isLanguageChoice(value: unknown): value is LanguageChoice {
  return typeof value === "string" && (LANGUAGE_CHOICES as readonly string[]).includes(value);
}

/** The user's explicit choice wins; "auto" follows the VS Code display language. */
export function resolveLanguage(choice: unknown, displayLanguage: string): Language {
  if (isLanguageChoice(choice) && choice !== "auto") return choice;
  const lower = displayLanguage.toLowerCase();
  if (lower.startsWith("es")) return "es";
  if (lower.startsWith("pt")) return "pt-br";
  return "en";
}

/** Replaces {0}, {1}… with the given arguments. */
export function format(template: string, ...args: readonly (string | number)[]): string {
  return template.replace(/\{(\d+)\}/g, (match, index: string) => {
    const value = args[Number(index)];
    return value === undefined ? match : String(value);
  });
}

export function translate(language: Language, key: MessageKey, ...args: readonly (string | number)[]): string {
  return format(DICTIONARIES[language][key], ...args);
}

export type Translator = (key: MessageKey, ...args: readonly (string | number)[]) => string;
export function translator(language: Language): Translator {
  return (key, ...args) => translate(language, key, ...args);
}
