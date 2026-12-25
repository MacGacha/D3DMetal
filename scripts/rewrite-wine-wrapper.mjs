// The launcher may set these for one launch. The wrapper keeps a value that is
// already set and otherwise uses the default the source wrapper always forced.
export const LAUNCH_OPTION_DEFAULTS = Object.freeze({
  D3DM_ENABLE_METALFX: "1",
  D3DM_MTL4: "1",
  D3DM_SUPPORT_DXR: "1",
  WINEMSYNC: "1",
});

// MacGacha reads this file to learn which variables the runtime honors.
// Runtimes without it overwrite all of them.
export const LAUNCH_OPTIONS_FILE = "share/macgacha/launch-options.json";
export function launchOptionsManifest() {
  return `${JSON.stringify({ schema: 1, variables: Object.keys(LAUNCH_OPTION_DEFAULTS).sort() })}\n`;
}

// The source archive is checksum-pinned. Keep every replacement explicit so a
// changed upstream wrapper cannot silently lose its loader policy again.
export function rewriteWineWrapper(source) {
  if (typeof source !== "string" || !source.startsWith("#!/bin/sh\n")) {
    throw new Error("expected the pinned Wine shell wrapper");
  }
  let result = source;
  for (const [before, after, expected] of [
    ["yaagl-d3dmetal-runtime.json", "macgacha-d3dmetal-runtime.json", 2],
    ["YAAGL_FSR_UPSCALER", "MACGACHA_FSR_UPSCALER", 2],
    ["YAAGL_GPU_IDENTITY", "MACGACHA_GPU_IDENTITY", 1],
    ["YAAGL_FSR_FG_NATIVE_DLL", "MACGACHA_FSR_FG_NATIVE_DLL", 1],
  ]) {
    const found = result.split(before).length - 1;
    if (found !== expected) throw new Error(`unexpected Wine wrapper contract for ${before}: ${found}`);
    result = result.replaceAll(before, after);
  }
  for (const [name, value] of Object.entries(LAUNCH_OPTION_DEFAULTS)) {
    const line = `export ${name}=${value}\n`;
    const found = result.split(line).length - 1;
    if (found !== 1) throw new Error(`unexpected Wine wrapper contract for ${name}: ${found}`);
    result = result.replace(line, () => `export ${name}=\${${name}-${value}}\n`);
  }
  result = result.replaceAll("YAAGL local D3DMetal runtime", "MacGacha D3DMetal runtime")
    .replaceAll("Yaagl", "MacGacha");
  if (/yaagl/i.test(result)) throw new Error("unrecognized source launcher reference in Wine wrapper");
  return result;
}
