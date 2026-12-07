import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The host keys client modules by the package name it resolved; a self-registered
// id that drifts from package.json (e.g. after scoping the package) makes the
// plugin silently absent from the UI with no error anywhere.
test("client.js registers under the package name", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const client = readFileSync(new URL("../client.js", import.meta.url), "utf8");
  const match = client.match(/__ModuleLoader__\.load\(\{\s*id:\s*"([^"]+)"/);
  assert.ok(match, "client.js must call __ModuleLoader__.load with an id");
  assert.equal(match[1], pkg.name);
});
