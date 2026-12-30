import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { LAUNCH_OPTION_DEFAULTS, launchOptionsManifest, rewriteWineWrapper } from "./rewrite-wine-wrapper.mjs";

const source = `#!/bin/sh
export D3DM_MTL4=1
export D3DM_ENABLE_METALFX=1
export D3DM_SUPPORT_DXR=1
export WINEMSYNC=1
unset YAAGL_GPU_IDENTITY
unset WINEDLLOVERRIDES
case "\${1:-}" in
  wineboot|wineboot.exe)
    export WINEDLLOVERRIDES="\${WINEDLLOVERRIDES:+$WINEDLLOVERRIDES;}mscoree,mshtml=d"
    ;;
esac
if [ -f "$wine_root/yaagl-d3dmetal-runtime.json" ]; then
  case "\${YAAGL_FSR_UPSCALER:-metalfx}" in
    *) echo "YAAGL_FSR_UPSCALER must be metalfx or native" ;;
  esac
  export YAAGL_FSR_FG_NATIVE_DLL="native.dll"
fi
if [ -f "$wine_root/yaagl-d3dmetal-runtime.json" ]; then
  export DYLD_FALLBACK_LIBRARY_PATH="$wine_root/lib"
fi
`;

test("renames both runtime gates and every wrapper environment variable", () => {
  const result = rewriteWineWrapper(source);
  assert.equal(result.match(/macgacha-d3dmetal-runtime\.json/g)?.length, 2);
  assert.match(result, /MACGACHA_FSR_UPSCALER/);
  assert.match(result, /MACGACHA_GPU_IDENTITY/);
  assert.match(result, /MACGACHA_FSR_FG_NATIVE_DLL/);
  assert.match(result, /DYLD_FALLBACK_LIBRARY_PATH/);
  assert.doesNotMatch(result, /yaagl/i);
});

test("suppresses the optional installers and menu builder during wineboot only", () => {
  const wrapper = rewriteWineWrapper(source) + 'printf "%s" "$WINEDLLOVERRIDES"\n';
  const overrides = command => execFileSync("/bin/sh", ["-c", wrapper, "wine", command], {
    encoding: "utf8", env: { PATH: "/usr/bin:/bin", WINEDLLOVERRIDES: "inherited" },
  });
  for (const command of ["wineboot", "wineboot.exe"]) {
    assert.equal(overrides(command), "winemenubuilder.exe=d;mscoree,mshtml=d");
  }
  assert.equal(overrides("game.exe"), "");
  assert.throws(() => rewriteWineWrapper(source.replace("mscoree,mshtml=d", "mscoree=d")));
});

test("rejects an upstream wrapper missing either runtime gate", () => {
  assert.throws(() => rewriteWineWrapper(source.replace('if [ -f "$wine_root/yaagl-d3dmetal-runtime.json" ]; then\n', "")));
});

// Runs only the variable defaults of the rewritten wrapper, without Wine.
function environmentAfterWrapper(preset) {
  const names = Object.keys(LAUNCH_OPTION_DEFAULTS);
  const script = rewriteWineWrapper(source).split("unset MACGACHA_GPU_IDENTITY")[0]
    + names.map(name => `printf '%s=%s\\n' ${name} "$${name}"\n`).join("");
  const output = execFileSync("/bin/sh", ["-c", script], { encoding: "utf8", env: { PATH: "/usr/bin:/bin", ...preset } });
  return Object.fromEntries(output.trim().split("\n").map(line => line.split("=")));
}

test("keeps the former values when the launcher sets nothing", () => {
  assert.deepEqual(environmentAfterWrapper({}), { ...LAUNCH_OPTION_DEFAULTS });
});

test("keeps a value the launcher set for this launch", () => {
  for (const name of Object.keys(LAUNCH_OPTION_DEFAULTS)) {
    assert.deepEqual(environmentAfterWrapper({ [name]: "0" }), { ...LAUNCH_OPTION_DEFAULTS, [name]: "0" });
  }
});

test("lists every honored variable for the launcher", () => {
  assert.deepEqual(JSON.parse(launchOptionsManifest()), {
    schema: 1, variables: ["D3DM_ENABLE_METALFX", "D3DM_MTL4", "D3DM_SUPPORT_DXR", "WINEMSYNC"],
  });
});

test("rejects an upstream wrapper that stopped setting a default", () => {
  assert.throws(() => rewriteWineWrapper(source.replace("export WINEMSYNC=1\n", "")));
});

test("the MacGacha wrapper never scans old batches or overwrites a managed DLL", async t => {
  const fs = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const root = await fs.mkdtemp(join(tmpdir(), "wrapper space "));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const modules = join(root, "lib/wine/x86_64-windows");
  await fs.mkdir(modules, { recursive: true });
  await fs.mkdir(join(root, "bin"));
  await fs.writeFile(join(modules, "dxgi.dll"), "current");
  await fs.writeFile(join(modules, "dxgi.dll.bak"), "stale");
  const old = source + `
# Classify this launch. Yaagl
launch_has_zzz_token() { grep -i zzz; }
has_zzz=0
# Fixed automatic identity. This does not change renderer capabilities.
export D3DM_VENDOR_ID=0x10de
# Original Yaagl temporarily moves the packaged module to .bak and installs
restore_d3dmetal_modules() { cp lib/wine/x86_64-windows/dxgi.dll.bak lib/wine/x86_64-windows/dxgi.dll; }
restore_d3dmetal_modules || exit 124
exec "$real_wine" "$@"
`;
  const wrapper = rewriteWineWrapper(old);
  const executable = join(root, "bin/wine.real");
  await fs.writeFile(executable, `#!/bin/sh\nprintf '%s\\n' "$@"\n`, { mode: 0o755 });
  const env = { PATH: "/usr/bin:/bin", wine_root: root, real_wine: executable };
  const argv = ["Z:\\test folder\\config.bat", "-windowed", "two words"];
  const output = execFileSync("/bin/sh", ["-c", wrapper, "wine", ...argv], { cwd: root, encoding: "utf8", env });
  assert.equal(await fs.readFile(join(modules, "dxgi.dll"), "utf8"), "current");
  assert.equal(await fs.readFile(join(modules, "dxgi.dll.bak"), "utf8"), "stale");
  assert.equal(output, argv.join("\n") + "\n");
  assert.match(wrapper, /^export D3DM_VENDOR_ID=0x10de$/m);
  assert.doesNotMatch(wrapper, /has_zzz|restore_d3dmetal_modules|config[.]bat/);
  assert.throws(() => rewriteWineWrapper(old.replace("restore_d3dmetal_modules || exit 124", "restore_d3dmetal_modules")));
});
