#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { LAUNCH_OPTIONS_FILE, LAUNCH_OPTION_DEFAULTS, launchOptionsManifest } from "./rewrite-wine-wrapper.mjs";
import { D3DMETAL_RUNTIME_HASHES, D3DMETAL_FRAMEWORK_RESOURCE_HASHES,
  D3DMETAL_STOCK_MODULE_HASHES, D3DMETAL_RELEASE } from "./d3dmetal-runtime-spec.mjs";

const trustedHelper = "db53a797ab171948a226c11037a1195695bd9301c7ebdfaba6ecb93e78733be2";
// The draft supplies its own checksum list. Only execute the exact shell
// wrapper produced from the pinned source, even in inspection mode.
const trustedWrapper = "fe8b8f823350bb5cd3112968435bb24a3cde95a6a59540d7218ecacfc1a3d816";
const trustedPatch = "c0b9dfed0d533f8b8be88030e8b9a5625dafbc9e58ecf773eed07142e10c5c76";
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
export async function verifyWrapperEnvironment(temp, wrapper) {
  const smoke = await mkdtemp(join(temp, "wrapper-smoke-"));
  const binary = join(smoke, "bin");
  const gst = join(smoke, "lib/GStreamer.framework/Versions/1.0/lib");
  await mkdir(binary, { recursive: true });
  await mkdir(join(gst, "gstreamer-1.0"), { recursive: true });
  await copyFile(wrapper, join(binary, "wine"));
  await expectHash(join(binary, "wine"), trustedWrapper);
  await chmod(join(binary, "wine"), 0o755);
  const probe = join(smoke, "wine-environment-probe.c");
  const options = Object.keys(LAUNCH_OPTION_DEFAULTS);
  const names = ["DYLD_FALLBACK_LIBRARY_PATH", "GST_PLUGIN_SYSTEM_PATH_1_0", "MACGACHA_FSR_FG_NATIVE_DLL",
    "WINEDLLOVERRIDES", "MACGACHA_GPU_IDENTITY", "WINE_ENABLE_TIMEOUT_FIX", "MTL_HUD_ENABLED", ...options];
  const modules = join(smoke, "lib/wine/x86_64-windows");
  await mkdir(modules, { recursive: true });
  await writeFile(join(modules, "dxgi.dll"), "current");
  await writeFile(join(modules, "dxgi.dll.bak"), "stale");
  await writeFile(probe, `#include <stdio.h>
#include <stdlib.h>
int main(int argc, char **argv) {
  const char *names[] = {${names.map(name => JSON.stringify(name)).join(", ")}};
  for (size_t i = 0; i < sizeof(names) / sizeof(*names); i++) {
    const char *value = getenv(names[i]);
    printf("%s=%s\\n", names[i], value ? value : "");
  }
  for (int i = 1; i < argc; i++) printf("arg%d=%s\\n", i, argv[i]);
  return 0;
}
`);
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
  const disabled = Object.fromEntries(options.map(name => [name, "0"]));
  const boot = run(join(binary, "wine"), ["wineboot.exe", "--init"], {
    PATH: environment.PATH, ...disabled, WINE_ENABLE_TIMEOUT_FIX: "0", MTL_HUD_ENABLED: "1",
  });
  for (const name of options) {
    if (!withMarker.includes(`${name}=${LAUNCH_OPTION_DEFAULTS[name]}\n`) || !boot.includes(`${name}=0\n`)) {
      throw new Error(`Wine wrapper changed the default or ignored an explicit zero for ${name}`);
    }
  }
  if (!boot.includes("WINEDLLOVERRIDES=amd_fidelityfx_upscaler_dx12,amd_fidelityfx_framegeneration_dx12=b;winemenubuilder.exe=d;mscoree,mshtml=d\n") ||
      !boot.includes("WINE_ENABLE_TIMEOUT_FIX=0\n") || !boot.includes("MTL_HUD_ENABLED=1\n") ||
      !boot.includes("arg1=wineboot.exe\narg2=--init\n")) {
    throw new Error("Wine wrapper lost prefix bootstrap or launcher settings");
  }
  if (await readFile(join(modules, "dxgi.dll"), "utf8") !== "current" ||
      await readFile(join(modules, "dxgi.dll.bak"), "utf8") !== "stale") {
    throw new Error("Wine wrapper modified a managed graphics module");
  }
}
export function parseChecksums(text) {
  const required = new Set([baseName, patchName, "License.rtf", "Acknowledgements.rtf"]);
  const sums = new Map();
  for (const row of text.replace(/\r?\n$/, "").split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$/.exec(row);
    if (!match || !required.delete(match[2])) throw new Error("unexpected or duplicate SHA256SUMS entry");
    sums.set(match[2], match[1]);
  }
  if (required.size) throw new Error("incomplete split runtime checksums");
  return sums;
}

export function supportsLegacy(minimum) {
  if (!/^\d{1,3}(?:\.\d{1,3}){0,2}$/.test(minimum)) return false;
  const [major, minor = 0, patch = 0] = minimum.split(".").map(Number);
  return major < 15 || (major === 15 && (minor < 4 || (minor === 4 && patch === 0)));
}

async function main() {
  const mode = process.argv[3];
  if (process.argv.length !== 4 || !["--inspect-only", "--accept-apple-license"].includes(mode)) {
    throw new Error("usage: verify-split-runtime.mjs RELEASE_DIR (--inspect-only | --accept-apple-license)");
  }
  const release = resolve(process.argv[2]);
  const sums = parseChecksums(await readFile(join(release, "SHA256SUMS"), "utf8"));
  for (const [name, digest] of sums) await expectHash(join(release, name), digest);
  await expectHash(join(release, "License.rtf"), D3DMETAL_RELEASE.license.sha256);
  await expectHash(join(release, "Acknowledgements.rtf"), D3DMETAL_RELEASE.acknowledgements.sha256);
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
    if ((await readFile(join(wine, LAUNCH_OPTIONS_FILE), "utf8")) !== launchOptionsManifest()) {
      throw new Error("Wine launch options do not match the wrapper contract");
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
    const minimum = /cmd LC_BUILD_VERSION[\s\S]*?minos (\S+)/.exec(buildVersion)?.[1];
    if (!supportsLegacy(minimum)) throw new Error(`patch helper requires macOS ${minimum ?? "unknown"}`);
    run("/usr/bin/codesign", ["--verify", "--deep", "--strict", framework]);
    if (mode === "--inspect-only") {
      console.log("Split archives, pristine framework and wrapper checked. Local patch helper was not run.");
      return;
    }
    run(join(temp, "prepare-d3dmetal-runtime"), ["--output", join(temp, "prepared"), "--framework", framework,
      "--license", join(wine, "share/macgacha-gptk/License.rtf"),
      "--acknowledgements", join(wine, "share/macgacha-gptk/Acknowledgements.rtf"), "--accept-apple-license"]);
    run("/usr/bin/codesign", ["--verify", "--deep", "--strict", join(temp, "prepared/D3DMetal.framework")]);
    await expectHash(join(framework, "Versions/A/D3DMetal"), D3DMETAL_RUNTIME_HASHES.pristineD3DMetal);
    console.log("Split D3DMetal release verified");
  } finally { await rm(temp, { recursive: true, force: true }); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
