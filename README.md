# MacGacha D3DMetal sidecar

Source for the native sidecar used with the D3DMetal framework from Apple's Game Porting Toolkit 4.0 beta 3. This repository contains no Apple framework or other Apple redistributable. Supply your own licensed copy of the exact beta 3 framework when preparing a runtime.

The sidecar provides display routing, video-memory policy and FSR-to-MetalFX translation. `d3dmetal-sidecar/layout.json` pins the binary hook contract to the supported framework build; the patch script refuses unknown or partially patched binaries.

## Build

On macOS with Xcode Command Line Tools and Node.js:

```sh
node scripts/build-d3dmetal-sidecar.mjs build/sidecar
```

The output is `build/sidecar/libD3DMetalSidecar.dylib` with a source-hash manifest. To inspect a locally supplied framework binary:

```sh
node scripts/d3dmetal-sidecar-patch.mjs inspect /path/to/D3DMetal.framework/Versions/A/D3DMetal
```

The patch script can write a patched binary to a separate path. Framework assembly and signing must use the supplied framework's complete resource tree and the built sidecar; do not replace a system or installed runtime in place.

## CI artifacts

The CI workflow builds an x86_64 sidecar, verifies its exports and signature, and uploads a short-lived archive. The release workflow takes a semantic version and creates a draft release with `D3DMetalSidecar-vX.Y.Z.tar.gz` and a portable SHA-256 file. The archive contains the sidecar, source-hash build manifest, notices and licenses. It does not contain an Apple framework or a complete MacGacha runtime component.

The separate full-release workflow accepts a pinned GPTK 4.0 beta 3 runtime archive as input, replaces only its sidecar, re-signs the framework, refreshes its file hashes and creates a draft with the complete graphics component, Apple license, checksums and notices. The source repository itself contains no Apple framework. MacGacha must require acceptance of Apple's license before installing this component. The pinned source is a particular beta 3 binary build; another DMG bearing the same version may have a different binary identity.

## Petit Planet secondary-display workaround

Set `MACGACHA_D3DMETAL_NATIVE_DISPLAY_ROUTING=1` in the game's process environment to forward `GetContainingOutput` and `SetFullscreenState` to the original D3DMetal implementation. Other sidecar hooks remain active. Without this variable, the existing display routing remains the default.

On Petit Planet Global 1.0.0, the workaround reached the login screen on a built-in secondary display with Retina both on and off. An equivalent conditional switch was confirmed with Retina off using a locally built framework; the game process loaded that framework and sidecar. The variable was renamed to the `MACGACHA_` name above after that live test, and the renamed source builds successfully. Gameplay after login and effects on other games have not been verified.

## License

The sidecar source follows Wine's LGPL-2.1-or-later license in `COPYING.LIB`. The bundled AMD FidelityFX interface headers retain their MIT notices; see `LICENSE.MIT` and the headers. Apple's D3DMetal framework is not part of this repository. Source provenance is recorded in `NOTICE.md`.
