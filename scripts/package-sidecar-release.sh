#!/bin/bash
set -euo pipefail

if [[ $# != 2 || ! "$1" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo 'usage: scripts/package-sidecar-release.sh vMAJOR.MINOR.PATCH OUTPUT_DIR' >&2
  exit 2
fi

version=$1
output=$2
root=$(cd "$(dirname "$0")/.." && pwd)
if [[ -e "$output" ]]; then
  echo "refusing to replace $output" >&2
  exit 1
fi
mkdir -p "$output/source-build" "$output/payload"

node "$root/scripts/build-d3dmetal-sidecar.mjs" "$output/source-build"
cp "$output/source-build/libD3DMetalSidecar.dylib" "$output/payload/libD3DMetalSidecar.dylib"
codesign --force --sign - "$output/payload/libD3DMetalSidecar.dylib"
codesign --verify --strict "$output/payload/libD3DMetalSidecar.dylib"
[[ $(lipo -archs "$output/payload/libD3DMetalSidecar.dylib") == x86_64 ]]
nm -gU "$output/payload/libD3DMetalSidecar.dylib" | grep -q '_yaagl_fsr_api$'
nm -gU "$output/payload/libD3DMetalSidecar.dylib" | grep -q '_yaagl_fsr_fg_api$'

cp "$root/README.md" "$root/NOTICE.md" "$root/LICENSE" "$root/COPYING.LIB" "$root/LICENSE.MIT" "$output/payload/"
(
  cd "$output"
  shasum -a 256 payload/libD3DMetalSidecar.dylib source-build/libD3DMetalSidecar.dylib source-build/build-manifest.json > SHA256SUMS
  COPYFILE_DISABLE=1 tar -czf "D3DMetalSidecar-${version}.tar.gz" payload source-build SHA256SUMS
)
(
  cd "$output"
  shasum -a 256 "D3DMetalSidecar-${version}.tar.gz" > "D3DMetalSidecar-${version}.tar.gz.sha256"
)
