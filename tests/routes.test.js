import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_BODY_BYTES, registerJsonRoute, requestRefusal } from "../src/routes.js";

function captureHandler(build) {
  let handler = null;
  const ctx = {
    logger: { warn() {} },
    inject(_services, fn) {
      fn({
        connection: {
          fetch: {
            register(route) {
              handler = route.fetch;
              return () => {};
            },
          },
        },
        effect(run) {
          run();
        },
      });
    },
  };
  assert.equal(registerJsonRoute(ctx, { path: "/api/test", build, label: "test" }), true);
  return handler;
}

function jsonRequest(bodyText, { contentLength = null, host = "127.0.0.1:36664" } = {}) {
  const headers = new Map([
    ["host", host],
    ["content-type", "application/json"],
  ]);
  if (contentLength !== null) headers.set("content-length", String(contentLength));
  return {
    headers: { get: (name) => headers.get(String(name).toLowerCase()) ?? null },
    text: async () => bodyText,
  };
}

function request(host, { origin = null, type = "application/json" } = {}) {
  const headers = new Map([
    ["host", host],
    ["content-type", type],
  ]);
  if (origin !== null) headers.set("origin", origin);
  return { headers: { get: (name) => headers.get(String(name).toLowerCase()) ?? null } };
}

test("loopback and private IP hosts are trusted without configuration", () => {
  for (const host of ["127.0.0.1:36664", "localhost:36664", "[::1]:36664", "10.0.0.5:36664", "192.168.1.9:36664"]) {
    assert.equal(requestRefusal(request(host)), null, host);
  }
});

test("a hostname is refused unless it is listed explicitly", () => {
  const previous = process.env.DSH_FACT_MEMORY_ALLOWED_HOSTS;
  try {
    delete process.env.DSH_FACT_MEMORY_ALLOWED_HOSTS;
    assert.equal(requestRefusal(request("evil.example:36664", { origin: "http://evil.example:36664" }))?.status, 403);
    process.env.DSH_FACT_MEMORY_ALLOWED_HOSTS = "gui.example, other.example";
    assert.equal(requestRefusal(request("gui.example:36664", { origin: "http://gui.example:36664" })), null);
  } finally {
    if (previous === undefined) delete process.env.DSH_FACT_MEMORY_ALLOWED_HOSTS;
    else process.env.DSH_FACT_MEMORY_ALLOWED_HOSTS = previous;
  }
});

test("a cross-site Origin is refused even on a trusted host", () => {
  assert.equal(requestRefusal(request("127.0.0.1:36664", { origin: "http://evil.example" }))?.status, 403);
});

test("a non-JSON body is refused before it is parsed", () => {
  assert.equal(requestRefusal(request("127.0.0.1:36664", { type: "text/plain" }))?.status, 415);
});

test("an oversized body is refused with 413 before parsing", async () => {
  const handler = captureHandler(() => ({ ok: true }));
  const body = JSON.stringify({ text: "x".repeat(MAX_BODY_BYTES) });
  const response = await handler(jsonRequest(body, { contentLength: Buffer.byteLength(body) }));
  assert.equal(response.status, 413);
  const payload = await response.json();
  assert.equal(payload.ok, false);
});

test("a handler failure returns a generic 500 without leaking internals", async () => {
  const secretPath = "D:\\DSH\\fact-memory\\memory.db";
  const handler = captureHandler(() => {
    throw new Error(`open failed at ${secretPath}`);
  });
  const response = await handler(jsonRequest("{}"));
  assert.equal(response.status, 500);
  const payload = await response.json();
  assert.equal(payload.ok, false);
  assert.ok(!String(payload.error).includes(secretPath), "500 body must not echo internal paths");
  assert.ok(!String(payload.error).includes("memory.db"), "500 body must not echo internal details");
});
