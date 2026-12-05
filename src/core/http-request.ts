/**
 * HTTP request shape of a workload: method, headers and body. Header values
 * and bodies never reach the generated k6 script or stored evidence; they are
 * handed to k6 through its environment, and sensitive headers must reference
 * a named secret instead of carrying the credential inline.
 */
import { createHash } from "node:crypto";

export const HTTP_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];
export const WRITE_METHODS: readonly HttpMethod[] = ["POST", "PUT", "PATCH", "DELETE"];

export interface RequestHeader { readonly name: string; readonly value: string }

export const REQUEST_LIMITS = {
  maxHeaders: 20,
  maxHeaderValueLength: 4096,
  maxBodyBytes: 16_384,
} as const;

/** `{{secret:NAME}}`: a value resolved at run time and never persisted. */
const SECRET_REFERENCE = /\{\{secret:([A-Za-z][A-Za-z0-9_]{0,63})\}\}/g;
export const SECRET_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,64}$/;
/** Set by k6 or the transport; overriding them would bypass target pinning or framing. */
const FORBIDDEN = new Set(["host", "content-length", "connection", "transfer-encoding", "upgrade", "te",
  "trailer", "keep-alive", "proxy-connection", "expect"]);
const SENSITIVE = new Set(["authorization", "proxy-authorization", "cookie", "x-api-key", "api-key"]);
const SENSITIVE_PART = /(token|secret|password|passwd|session|auth|api[-_]?key|signature)/i;

export function isHttpMethod(value: unknown): value is HttpMethod {
  return typeof value === "string" && (HTTP_METHODS as readonly string[]).includes(value);
}

export function isWriteMethod(method: HttpMethod): boolean {
  return WRITE_METHODS.includes(method);
}

export function isSensitiveHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return SENSITIVE.has(lower) || SENSITIVE_PART.test(lower);
}

export function secretReferences(text: string): readonly string[] {
  return [...new Set([...text.matchAll(SECRET_REFERENCE)].map(match => match[1] as string))];
}

/** Every secret named by the request, in first-use order. */
export function requestSecretNames(request: { readonly headers?: readonly RequestHeader[]; readonly body?: string }): readonly string[] {
  return [...new Set([...(request.headers ?? []).flatMap(header => secretReferences(header.value)),
    ...secretReferences(request.body ?? "")])];
}

export class MissingSecretError extends Error {
  constructor(readonly secretName: string) {
    super("Secret \"" + secretName + "\" is referenced but not stored. Add it before running.");
    this.name = "MissingSecretError";
  }
}

/** Fails closed: an unknown reference is an error, never an empty string. */
export function resolveSecretReferences(text: string, secrets: ReadonlyMap<string, string>): string {
  return text.replace(SECRET_REFERENCE, (_match, name: string) => {
    const value = secrets.get(name);
    if (value === undefined) throw new MissingSecretError(name);
    return value;
  });
}

/** Parses one `Name: value` header per line; blank lines are ignored. */
export function parseHeaderLines(text: string): readonly RequestHeader[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const colon = line.indexOf(":");
    if (colon <= 0) throw new Error("Headers must use the form Name: value");
    return { name: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() };
  });
}

export function validateHeaders(headers: unknown): readonly RequestHeader[] {
  if (!Array.isArray(headers)) throw new Error("Headers must be a list");
  if (headers.length > REQUEST_LIMITS.maxHeaders) throw new Error("At most " + REQUEST_LIMITS.maxHeaders + " headers are allowed");
  const seen = new Set<string>();
  return headers.map((header: unknown) => {
    if (header === null || typeof header !== "object" || Array.isArray(header)) throw new Error("Invalid header");
    const { name, value } = header as Record<string, unknown>;
    if (typeof name !== "string" || !TOKEN.test(name)) throw new Error("Invalid header name");
    if (typeof value !== "string" || value.length > REQUEST_LIMITS.maxHeaderValueLength || /[\r\n\0]/.test(value)) {
      throw new Error("Invalid value for header " + name);
    }
    const lower = name.toLowerCase();
    if (FORBIDDEN.has(lower)) throw new Error("Header " + name + " is managed by the load generator");
    if (seen.has(lower)) throw new Error("Header " + name + " is repeated");
    seen.add(lower);
    if (isSensitiveHeader(name) && secretReferences(value).length === 0) {
      throw new Error("Header " + name + " carries credentials: use a {{secret:NAME}} reference instead of an inline value");
    }
    return { name, value };
  });
}

export function utf8Bytes(text: string): number { return Buffer.byteLength(text, "utf8"); }

export function validateBody(method: HttpMethod, body: unknown): string | undefined {
  if (body === undefined) return undefined;
  if (typeof body !== "string") throw new Error("The request body must be text");
  if (!isWriteMethod(method)) throw new Error(method + " requests cannot carry a body");
  if (utf8Bytes(body) > REQUEST_LIMITS.maxBodyBytes) {
    throw new Error("The request body exceeds " + REQUEST_LIMITS.maxBodyBytes + " bytes");
  }
  return body;
}

export function bodyDigest(body: string): { readonly sha256: string; readonly bytes: number } {
  return { sha256: createHash("sha256").update(body, "utf8").digest("hex"), bytes: utf8Bytes(body) };
}
