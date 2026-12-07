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
  result = result.replaceAll("YAAGL local D3DMetal runtime", "MacGacha D3DMetal runtime")
    .replaceAll("Yaagl", "MacGacha");
  if (/yaagl/i.test(result)) throw new Error("unrecognized source launcher reference in Wine wrapper");
  return result;
}
