import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as verifier from "./verify-split-runtime.mjs";

test("requires an explicit verification mode before opening a release", () => {
  const script = fileURLToPath(new URL("./verify-split-runtime.mjs", import.meta.url));
  for (const args of [[], ["--unknown"], ["--inspect-only", "extra"]]) {
    const result = spawnSync(process.execPath, [script, "/nonexistent", ...args], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /usage: verify-split-runtime/);
  }
});

test("requires exactly one checksum for each of the four split assets", () => {
  const assets = ["D3DMetal-4.0b3-pristine.tar.xz", "D3DMetal-4.0b3-local-patch.tar.gz",
    "License.rtf", "Acknowledgements.rtf"];
  const rows = assets.map(name => "a".repeat(64) + "  " + name);
  const parse = list => verifier.parseChecksums(list.join("\n") + "\n");
  assert.deepEqual([...parse(rows).keys()], assets);
  assert.equal(parse([...rows].reverse()).get("License.rtf"), "a".repeat(64));
  for (const altered of [rows.slice(1), [...rows, rows[0]], [rows[1], ...rows.slice(1)],
    [...rows, "a".repeat(64) + "  extra"], [...rows, "a".repeat(64) + "  ../extra"],
    [rows[0].slice(1), ...rows.slice(1)]]) {
    assert.throws(() => parse(altered), /checksum|SHA256SUMS/);
  }
});

test("compares the helper deployment target by macOS version components", () => {
  for (const target of ["14.6.1", "15", "15.3.2", "15.4", "15.4.0"]) {
    assert.equal(verifier.supportsLegacy(target), true, target);
  }
  for (const target of ["15.4.1", "15.10", "16.0", "26.2.1", "15..4", "unknown", "", undefined]) {
    assert.equal(verifier.supportsLegacy(target), false, target);
  }
});

test("refuses a modified wrapper before trying to run it", async t => {
  const temp = await mkdtemp(join(tmpdir(), "verify wrapper "));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const wrapper = join(temp, "wine");
  await writeFile(wrapper, "#!/bin/sh\nexit 12\n");
  await assert.rejects(verifier.verifyWrapperEnvironment(temp, wrapper), /unexpected SHA-256/);
});
