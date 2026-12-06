#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { D3DMETAL_RUNTIME_HASHES, D3DMETAL_FRAMEWORK_RESOURCE_HASHES,
  D3DMETAL_STOCK_MODULE_HASHES, D3DMETAL_RELEASE } from "./d3dmetal-runtime-spec.mjs";

const trustedHelper = "efe97f47e0fa110d27402a5d064beed024df872979fc2ddcce4a4237e91477e9";
const baseName = "D3DMetal-4.0b3-pristine.tar.xz";
const patchName = "D3DMetal-4.0b3-local-patch.tar.gz";

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", stdio: "pipe" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status}: ${result.stderr}`);
  return result.stdout;
}
async function hash(path) { return createHash("sha256").update(await readFile(path)).digest("hex"); }
async function expectHash(path, expected) {
  const actual = await hash(path);
  if (actual !== expected) throw new Error(`unexpected SHA-256 for ${path}: ${actual}`);
}
async function main() {
  if (process.argv.length !== 3) throw new Error("usage: verify-split-runtime.mjs RELEASE_DIR");
  const release = resolve(process.argv[2]);
  // Check every release asset against the supplied checksum file.
  const sums = (await readFile(join(release, "SHA256SUMS"), "utf8")).trim().split("\n");
  for (const row of sums) {
    const match = /^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$/.exec(row);
    if (!match) throw new Error("invalid SHA256SUMS entry");
    await expectHash(join(release, match[2]), match[1]);
  }
  const temp = await mkdtemp(join(tmpdir(), "verify-split-d3dmetal-"));
  try {
    run("/usr/bin/tar", ["-xJf", join(release, baseName), "-C", temp]);
    run("/usr/bin/tar", ["-xzf", join(release, patchName), "-C", temp]);
    const wine = join(temp, "wine");
    const framework = join(wine, "lib/external/D3DMetal.framework");
    await expectHash(join(framework, "Versions/A/D3DMetal"), D3DMETAL_RUNTIME_HASHES.pristineD3DMetal);
    for (const [name, digest] of Object.entries(D3DMETAL_FRAMEWORK_RESOURCE_HASHES)) {
      await expectHash(join(framework, "Versions/A/Resources", name), digest);
    }
    for (const [name, digest] of Object.entries(D3DMETAL_STOCK_MODULE_HASHES)) {
      await expectHash(join(wine, name), digest);
    }
    await expectHash(join(wine, "share/macgacha-gptk/License.rtf"), D3DMETAL_RELEASE.license.sha256);
    await expectHash(join(wine, "share/macgacha-gptk/Acknowledgements.rtf"), D3DMETAL_RELEASE.acknowledgements.sha256);
    await expectHash(join(temp, "prepare-d3dmetal-runtime"), trustedHelper);
    const buildVersion = run("/usr/bin/otool", ["-l", join(temp, "prepare-d3dmetal-runtime")]);
    const minimum = /cmd LC_BUILD_VERSION[\s\S]*?minos ([0-9.]+)/.exec(buildVersion)?.[1];
    if (!minimum || Number(minimum) > 15.4) throw new Error(`patch helper requires macOS ${minimum ?? "unknown"}`);
    run("/usr/bin/codesign", ["--verify", "--deep", "--strict", framework]);
    run(join(temp, "prepare-d3dmetal-runtime"), ["--output", join(temp, "prepared"), "--framework", framework,
      "--license", join(wine, "share/macgacha-gptk/License.rtf"),
      "--acknowledgements", join(wine, "share/macgacha-gptk/Acknowledgements.rtf"), "--accept-apple-license"]);
    run("/usr/bin/codesign", ["--verify", "--deep", "--strict", join(temp, "prepared/D3DMetal.framework")]);
    await expectHash(join(framework, "Versions/A/D3DMetal"), D3DMETAL_RUNTIME_HASHES.pristineD3DMetal);
    console.log("Split D3DMetal release verified");
  } finally { await rm(temp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
