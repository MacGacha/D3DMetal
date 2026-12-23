import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";

// A second copy of the UUID once kept FSR off after the pinned framework changed.
test("layout.json is the only place that names the framework UUID", async () => {
  const layout = JSON.parse(await readFile(new URL("../d3dmetal-sidecar/layout.json", import.meta.url), "utf8"));
  assert.match(layout.source.machUuid, /^[0-9a-f]{32}$/);
  for (const directory of ["../include/", "../d3dmetal-sidecar/"]) {
    const url = new URL(directory, import.meta.url);
    for (const name of await readdir(url)) {
      if (!/\.(?:h|hpp|cpp|mm)$/.test(name)) continue;
      const source = await readFile(new URL(name, url), "utf8");
      assert.ok(!/(?:0x[0-9a-f]{2}\s*,\s*){15}0x[0-9a-f]{2}/i.test(source), `${name} contains a literal 16-byte identifier`);
    }
  }
  const transport = await readFile(new URL("../d3dmetal-sidecar/d3dmetal-transport.mm", import.meta.url), "utf8");
  assert.match(transport, /api\.load\([^;]*layout::kUuid\)/);
});
