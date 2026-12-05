import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  bodyDigest, isHttpMethod, isSensitiveHeader, isWriteMethod, MissingSecretError, parseHeaderLines,
  REQUEST_LIMITS, requestSecretNames, resolveSecretReferences, secretReferences, validateBody, validateHeaders,
} from "../src/core/http-request";

test("methods: only the supported verbs, and only the mutating ones are write methods", () => {
  for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) assert.equal(isHttpMethod(method), true);
  for (const method of ["get", "OPTIONS", "TRACE", "", 1, undefined]) assert.equal(isHttpMethod(method), false);
  assert.deepEqual(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].filter(m => isWriteMethod(m as "GET")),
    ["POST", "PUT", "PATCH", "DELETE"]);
});

test("header lines parse to name/value pairs and reject lines without a name", () => {
  assert.deepEqual(parseHeaderLines("Accept: application/json\r\n\n  X-Trace :  a:b  \n"),
    [{ name: "Accept", value: "application/json" }, { name: "X-Trace", value: "a:b" }]);
  assert.throws(() => parseHeaderLines(": value"), /Name: value/);
  assert.throws(() => parseHeaderLines("no colon"), /Name: value/);
});

test("headers: credentials must be secret references, transport headers are refused", () => {
  assert.deepEqual(validateHeaders([{ name: "Authorization", value: "Bearer {{secret:API_TOKEN}}" }]),
    [{ name: "Authorization", value: "Bearer {{secret:API_TOKEN}}" }]);
  for (const name of ["Authorization", "Cookie", "X-Api-Key", "X-Session-Id", "X-Signature"]) {
    assert.equal(isSensitiveHeader(name), true, name);
    assert.throws(() => validateHeaders([{ name, value: "inline-credential" }]), /secret:NAME/, name);
  }
  assert.equal(isSensitiveHeader("Accept"), false);
  for (const name of ["Host", "content-length", "Transfer-Encoding", "Connection"]) {
    assert.throws(() => validateHeaders([{ name, value: "x" }]), /managed by the load generator/, name);
  }
  assert.throws(() => validateHeaders([{ name: "Bad Name", value: "x" }]), /Invalid header name/);
  assert.throws(() => validateHeaders([{ name: "X-A", value: "a\r\nX-Injected: 1" }]), /Invalid value/);
  assert.throws(() => validateHeaders([{ name: "X-A", value: "x".repeat(REQUEST_LIMITS.maxHeaderValueLength + 1) }]), /Invalid value/);
  assert.throws(() => validateHeaders([{ name: "X-A", value: "1" }, { name: "x-a", value: "2" }]), /repeated/);
  assert.throws(() => validateHeaders(Array.from({ length: REQUEST_LIMITS.maxHeaders + 1 }, (_, i) => ({ name: "X-" + i, value: "v" }))), /At most/);
  assert.throws(() => validateHeaders("Accept: x"), /must be a list/);
  assert.throws(() => validateHeaders([null]), /Invalid header/);
  assert.throws(() => validateHeaders([["Accept", "x"]]), /Invalid header/);
});

test("bodies: write methods only, text only, bounded in UTF-8 bytes", () => {
  assert.equal(validateBody("GET", undefined), undefined);
  assert.equal(validateBody("POST", "{\"a\":1}"), "{\"a\":1}");
  assert.throws(() => validateBody("GET", "{}"), /cannot carry a body/);
  assert.throws(() => validateBody("POST", { a: 1 }), /must be text/);
  assert.throws(() => validateBody("PUT", "é".repeat(REQUEST_LIMITS.maxBodyBytes / 2 + 1)), /exceeds/);
  assert.equal(bodyDigest("é").bytes, 2);
  assert.equal(bodyDigest("").sha256, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});

test("secret references resolve fail-closed and are listed once in first-use order", () => {
  assert.deepEqual(secretReferences("{{secret:B}} {{secret:A}} {{secret:B}} {{secret:1bad}}"), ["B", "A"]);
  assert.deepEqual(requestSecretNames({ headers: [{ name: "Authorization", value: "Bearer {{secret:TOKEN}}" }],
    body: "{\"k\":\"{{secret:KEY}}\",\"t\":\"{{secret:TOKEN}}\"}" }), ["TOKEN", "KEY"]);
  assert.equal(resolveSecretReferences("Bearer {{secret:TOKEN}}", new Map([["TOKEN", "abc"]])), "Bearer abc");
  assert.throws(() => resolveSecretReferences("{{secret:MISSING}}", new Map()),
    (error: unknown) => error instanceof MissingSecretError && error.secretName === "MISSING");
});
