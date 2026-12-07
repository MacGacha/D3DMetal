import assert from "node:assert/strict";
import test from "node:test";
import { rewriteWineWrapper } from "./rewrite-wine-wrapper.mjs";

const source = `#!/bin/sh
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
