#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { D3DMETAL_RUNTIME_HASHES, D3DMETAL_FRAMEWORK_RESOURCE_HASHES,
  D3DMETAL_STOCK_MODULE_HASHES, D3DMETAL_RELEASE } from "./d3dmetal-runtime-spec.mjs";

const trustedHelper = "efe97f47e0fa110d27402a5d064beed024df872979fc2ddcce4a4237e91477e9";
const trustedPatch = "5e3da115229e4e13bd4b2d7d3b01f7ddb62760e6154ada8735b1e2dd12779cd4";
const baseName = "D3DMetal-4.0b3-pristine.tar.xz";
const patchName = "D3DMetal-4.0b3-local-patch.tar.gz";

function run(command, args, environment = process.env) {
  const result = spawnSync(command, args, { encoding: "utf8", stdio: "pipe", env: environment });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited ${result.status}: ${result.stderr}`);
  return result.stdout;
}
async function hash(path) { return createHash("sha256").update(await readFile(path)).digest("hex"); }
async function expectHash(path, expected) {
  const actual = await hash(path);
  if (actual !== expected) throw new Error(`unexpected SHA-256 for ${path}: ${actual}`);
}
async function verifyWrapperEnvironment(temp, wrapper) {
  const smoke = join(temp, "wrapper-smoke");
  const binary = join(smoke, "bin");
  const gst = join(smoke, "lib/GStreamer.framework/Versions/1.0/lib");
  await mkdir(binary, { recursive: true });
  await mkdir(join(gst, "gstreamer-1.0"), { recursive: true });
  await copyFile(wrapper, join(binary, "wine"));
  await chmod(join(binary, "wine"), 0o755);
  const probe = join(temp, "wine-environment-probe.c");
  await writeFile(probe, `#include <stdio.h>\n#include <stdlib.h>\nint main(void) {\n  const char *names[] = {"DYLD_FALLBACK_LIBRARY_PATH", "GST_PLUGIN_SYSTEM_PATH_1_0", "MACGACHA_FSR_FG_NATIVE_DLL", "WINEDLLOVERRIDES", "MACGACHA_GPU_IDENTITY"};\n  for (int i = 0; i < 5; i++) { const char *value = getenv(names[i]); printf("%s=%s\\n", names[i], value ? value : ""); }\n  return 0;\n}\n`);
  run("/usr/bin/xcrun", ["clang", probe, "-o", join(binary, "wine.real")]);
  run("/usr/bin/codesign", ["--force", "--sign", "-", join(binary, "wine.real")]);
  const environment = { PATH: "/usr/bin:/bin", MACGACHA_FSR_UPSCALER: "native", MACGACHA_GPU_IDENTITY: "stale" };
  const without = run(join(binary, "wine"), ["--version"], environment);
  if (!without.includes("DYLD_FALLBACK_LIBRARY_PATH=\n") ||
      !without.includes("MACGACHA_FSR_FG_NATIVE_DLL=\n")) {
    throw new Error("Wine wrapper enabled runtime paths without the marker");
  }
  await writeFile(join(smoke, "macgacha-d3dmetal-runtime.json"), "{}\n");
  const withMarker = run(join(binary, "wine"), ["--version"], environment);
  if (!withMarker.includes(`DYLD_FALLBACK_LIBRARY_PATH=${gst}:${join(smoke, "lib")}\n`) ||
      !withMarker.includes(`GST_PLUGIN_SYSTEM_PATH_1_0=${join(gst, "gstreamer-1.0")}\n`) ||
      !withMarker.includes(`MACGACHA_FSR_FG_NATIVE_DLL=Z:${join(smoke, "lib/wine/x86_64-windows/amd_fidelityfx_framegeneration_dx12_native.dll")}\n`) ||
      !withMarker.includes("WINEDLLOVERRIDES=amd_fidelityfx_upscaler_dx12=n;amd_fidelityfx_framegeneration_dx12=b\n") ||
      !withMarker.includes("MACGACHA_GPU_IDENTITY=\n")) {
    throw new Error("Wine wrapper did not activate the bundled library and FSR policy");
  }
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
  await expectHash(join(release, patchName), trustedPatch);
  const temp = await mkdtemp(join(tmpdir(), "verify-split-d3dmetal-"));
  try {
    run("/usr/bin/tar", ["-xJf", join(release, baseName), "-C", temp]);
    run("/usr/bin/tar", ["-xzf", join(release, patchName), "-C", temp]);
    const wine = join(temp, "wine");
    const wrapper = await readFile(join(wine, "bin/wine"), "utf8");
    if (/yaagl/i.test(wrapper) || wrapper.split("macgacha-d3dmetal-runtime.json").length - 1 !== 2 ||
        !wrapper.includes("MACGACHA_FSR_UPSCALER") || !wrapper.includes("MACGACHA_GPU_IDENTITY") ||
        !wrapper.includes("MACGACHA_FSR_FG_NATIVE_DLL") || !wrapper.includes("DYLD_FALLBACK_LIBRARY_PATH")) {
      throw new Error("Wine wrapper lost its MacGacha loader contract");
    }
    run("/bin/sh", ["-n", join(wine, "bin/wine")]);
    await lstat(join(wine, "share/macgacha/steam/steam64.exe"));
    try { await lstat(join(wine, "macgacha-d3dmetal-runtime.json")); throw new Error("runtime marker was packaged before patching"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    try { await lstat(join(wine, "share/yaagl")); throw new Error("old share directory remains"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    await verifyWrapperEnvironment(temp, join(wine, "bin/wine"));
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
