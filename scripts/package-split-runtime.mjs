#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { D3DMETAL_RELEASE, D3DMETAL_RUNTIME_HASHES, D3DMETAL_FRAMEWORK_RESOURCE_HASHES,
  D3DMETAL_STOCK_MODULE_HASHES } from "./d3dmetal-runtime-spec.mjs";
import { LAUNCH_OPTIONS_FILE, launchOptionsManifest, rewriteWineWrapper, updateWineWrapper } from "./rewrite-wine-wrapper.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceHash = "a1a6f1dab9bb373091f4b7756505b706e29c9c72e805c011d8107192574920aa";
// The published 0.1.2 and 0.1.3 base archives are identical and already
// contain MacGacha's wrapper and directory names. No other source is trusted.
const pristineBaseHash = "792d8d7948b9b9e4fad3c19893d181f42f646a2cc380d95f9a90572d2ef3d0ee";
const patchHash = "c0b9dfed0d533f8b8be88030e8b9a5625dafbc9e58ecf773eed07142e10c5c76";
const baseName = "D3DMetal-4.0b3-pristine.tar.xz";
const patchName = "D3DMetal-4.0b3-local-patch.tar.gz";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status}`);
}
async function hash(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}
async function expectHash(path, expected) {
  const actual = await hash(path);
  if (actual !== expected) throw new Error(`unexpected SHA-256 for ${basename(path)}: ${actual}`);
}
async function absent(path) {
  try { await lstat(path); } catch (error) { if (error.code === "ENOENT") return; throw error; }
  throw new Error(`refusing to replace ${path}`);
}
function argumentsFrom(argv) {
  if (argv.length !== 6) throw new Error("usage: package-split-runtime.mjs SOURCE_RUNTIME.tar.xz PRISTINE.framework License.rtf Acknowledgements.rtf PATCH.tar.gz OUTPUT_DIR");
  return argv.map(path => resolve(path));
}

async function main() {
  const [source, framework, license, acknowledgements, patch, output] = argumentsFrom(process.argv.slice(2));
  for (const path of [source, framework, license, acknowledgements, patch]) await lstat(path);
  await absent(output);
  const sourceDigest = await hash(source);
  const repack = sourceDigest === pristineBaseHash;
  if (!repack && sourceDigest !== sourceHash) throw new Error(`unexpected SHA-256 for ${basename(source)}: ${sourceDigest}`);
  await expectHash(patch, patchHash);
  await expectHash(join(framework, "Versions/A/D3DMetal"), D3DMETAL_RUNTIME_HASHES.pristineD3DMetal);
  for (const [name, expected] of Object.entries(D3DMETAL_FRAMEWORK_RESOURCE_HASHES)) {
    await expectHash(join(framework, "Versions/A/Resources", name), expected);
  }
  await expectHash(license, D3DMETAL_RELEASE.license.sha256);
  await expectHash(acknowledgements, D3DMETAL_RELEASE.acknowledgements.sha256);
  run("/usr/bin/codesign", ["--verify", "--deep", "--strict", framework]);
  const temp = await mkdtemp(join(dirname(output), ".split-d3dmetal-"));
  try {
    run("/usr/bin/tar", ["-xJf", source, "-C", temp]);
    const wine = join(temp, "wine");
    for (const [name, expected] of Object.entries(D3DMETAL_STOCK_MODULE_HASHES)) {
      await expectHash(join(wine, name), expected);
    }
    // The source's modified framework and stale hash manifests never enter the
    // base archive. Keep the Wine loader policy under MacGacha-owned names.
    await rm(join(wine, "lib/external/D3DMetal.framework"), { recursive: true });
    for (const name of ["yaagl-d3dmetal-runtime.json", "yaagl-wine-runtime-files.json",
      "yaagl-wine-p3-runtime.txt", "yaagl-wine-source-build.json", "yaagl-wine-p3-provenance.json",
      "zzz-frame-probe-stage.json"]) {
      await rm(join(wine, name), { force: true });
    }
    const wrapper = join(wine, "bin/wine");
    const transform = repack ? updateWineWrapper : rewriteWineWrapper;
    await writeFile(wrapper, transform(await readFile(wrapper, "utf8")));
    await absent(join(wine, "macgacha-d3dmetal-runtime.json"));
    if (repack) {
      await absent(join(wine, "share/yaagl"));
      await lstat(join(wine, "share/macgacha/steam/steam64.exe"));
    } else {
      await absent(join(wine, "share/macgacha"));
      await rename(join(wine, "share/yaagl"), join(wine, "share/macgacha"));
    }
    await writeFile(join(wine, LAUNCH_OPTIONS_FILE), launchOptionsManifest(), { flag: "wx" });
    run("/usr/bin/ditto", [framework, join(wine, "lib/external/D3DMetal.framework")]);
    await expectHash(join(wine, "lib/external/D3DMetal.framework/Versions/A/D3DMetal"), D3DMETAL_RUNTIME_HASHES.pristineD3DMetal);
    run("/usr/bin/codesign", ["--verify", "--deep", "--strict", join(wine, "lib/external/D3DMetal.framework")]);
    const notices = join(wine, "share/macgacha-gptk");
    await mkdir(notices, { recursive: true });
    for (const [from, to] of [[license, "License.rtf"], [acknowledgements, "Acknowledgements.rtf"],
      [join(root, "NOTICE.md"), "NOTICE.md"], [join(root, "COPYING.LIB"), "COPYING.LIB"]]) {
      await copyFile(from, join(notices, to));
    }
    const staged = join(temp, "release");
    await mkdir(staged);
    run("/usr/bin/tar", ["-cJf", join(staged, baseName), "-C", temp, "wine"]);
    await copyFile(patch, join(staged, patchName));
    await copyFile(license, join(staged, "License.rtf"));
    await copyFile(acknowledgements, join(staged, "Acknowledgements.rtf"));
    const entries = [baseName, patchName, "License.rtf", "Acknowledgements.rtf"];
    const sums = [];
    for (const name of entries) sums.push(`${await hash(join(staged, name))}  ${name}`);
    await writeFile(join(staged, "SHA256SUMS"), `${sums.join("\n")}\n`, { flag: "wx" });
    await rename(staged, output);
    console.log(JSON.stringify(Object.fromEntries(entries.map((name, index) => [name, sums[index].slice(0, 64)])), null, 2));
  } finally { await rm(temp, { recursive: true, force: true }); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
