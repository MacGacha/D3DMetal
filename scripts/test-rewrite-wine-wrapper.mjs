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
