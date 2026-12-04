import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { test } from "node:test";

/**
 * The gas is generated outside WebGL, so its centre can be tested without a GPU.
 * The bug this guards against is subtle: the camera may follow the layout's
 * centroid while the gas is still generated around the world origin, which
 * splits a lopsided galaxy into a star cluster and a separate cloud.
 */
const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "client.js"), "utf8");

function liftNebulaGas() {
  const extentStart = source.indexOf("function nebulaExtent(");
  const fitStart = source.indexOf("function fitCamera(", extentStart);
  const cloudStart = source.indexOf("function buildClouds(", fitStart);
  const rebuildStart = source.indexOf("function rebuildCloudBuffers(", cloudStart);
  assert.ok(extentStart > 0 && fitStart > extentStart && cloudStart > fitStart && rebuildStart > cloudStart, "nebula extent and gas functions exist");
  const body = source.slice(extentStart, fitStart) + "\n" + source.slice(cloudStart, rebuildStart);
  return new Function("state", body + "\nreturn { nebulaExtent, buildClouds };");
}

test("the camera extent and the gas use the same layout centre", () => {
  const nodes = [
    { x: 480, y: 10, z: -20, _rgb: [0.5, 0.7, 1] },
    { x: 520, y: 30, z: 20, _rgb: [1, 0.5, 0.4] },
    { x: 500, y: 20, z: 0, _rgb: [0.4, 0.8, 1] },
    { x: 470, y: -10, z: 40, _rgb: [0.6, 0.6, 1] },
    { x: 530, y: 0, z: -30, _rgb: [1, 0.8, 0.4] },
  ];
  const state = { nodes, layout: { cacheKey: "nebula-test" }, clouds: [], cloudCount: 0, bufferDirty: false };
  const { nebulaExtent, buildClouds } = liftNebulaGas()(state);

  const extent = nebulaExtent(nodes);
  assert.equal(extent.cx, 500);
  assert.equal(extent.cy, 10);
  assert.equal(extent.cz, 2);
  assert.ok(extent.radius > 0);

  buildClouds();
  assert.equal(state.cloudCount, 26);
  assert.equal(state.bufferDirty, true);
  const core = state.clouds[24];
  assert.equal(core.x, 500);
  assert.equal(core.y, 10);
  assert.equal(core.z, 2);

  const average = (key) => state.clouds.slice(0, 24).reduce((sum, cloud) => sum + cloud[key], 0) / 24;
  assert.ok(Math.abs(average("x") - 500) < 120, "gas is centred on the cluster, not the world origin");
  assert.ok(Math.abs(average("y") - 10) < 30);
  assert.ok(Math.abs(average("z") - 2) < 120);
});

test("an empty layout gets a safe extent", () => {
  const { nebulaExtent } = liftNebulaGas()({ nodes: [], layout: { cacheKey: "" } });
  assert.deepEqual(nebulaExtent([]), { cx: 0, cy: 0, cz: 0, radius: 1 });
});
