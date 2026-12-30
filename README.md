# MacGacha D3DMetal sidecar

Source for the native sidecar used with the D3DMetal framework from Apple's Game Porting Toolkit 4.0 beta 3. The source tree contains no Apple framework. The planned runtime release has two separate archives: an unchanged framework and an independently built patch bundle. MacGacha will verify both downloads and apply the patch locally after Apple license acceptance.

The sidecar provides display routing, video-memory policy and FSR-to-MetalFX translation. `d3dmetal-sidecar/layout.json` pins the binary hook contract to the supported framework build; the patch script refuses unknown or partially patched binaries.

The FSR translation reads private framework structures, so it checks the framework UUID before use. The hook contract and the FSR check both take that UUID from `layout.json`. Releases v0.1.0 through v0.1.2 kept a separate, older UUID in the FSR check. FSR upscaling and frame generation stayed off there, and the log showed `image-contract: unsupported-architecture-or-uuid`.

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

The split release has two runtime archives in one release: `D3DMetal-4.0b3-pristine.tar.xz` with the unchanged Apple framework and required graphics files, and `D3DMetal-4.0b3-local-patch.tar.gz` with the sidecar and a pinned local patch helper. `License.rtf`, `Acknowledgements.rtf` and `SHA256SUMS` are separate reference/checksum assets. The framework archive contains the same license documents. No release archive contains a prepatched Apple framework.

Use the pinned source runtime or the exact pristine base archive from v0.1.2 or v0.1.3 together with a locally supplied pristine GPTK 4.0 beta 3 framework. The package script accepts only the reviewed patch archive. This branch still pins the v0.1.3 patch and helper. Building the standalone sidecar does not put the new fullscreen fix into that patch. A future split release needs a newly reviewed patch and matching helper hashes.

For a new patch build, read and accept Apple's license before using the acceptance flag. Review the resulting helper and archive hashes and update the package and verification pins before packaging.

```sh
node scripts/build-d3dmetal-autopatch.mjs /path/to/patch-bundle \
  --framework /path/to/D3DMetal.framework --accept-apple-license
node scripts/package-split-runtime.mjs /path/to/source-runtime.tar.xz \
  /path/to/D3DMetal.framework /path/to/License.rtf /path/to/Acknowledgements.rtf \
  /path/to/patch-bundle.tar.gz /path/to/release-directory
node scripts/verify-split-runtime.mjs /path/to/release-directory --inspect-only
```

The package script checks the exact source runtime, framework, graphics modules and Apple license hashes. Upload the five files from the release directory to one draft release, then run the `Verify split D3DMetal release` workflow before publication. The source tree and CI do not fetch an Apple DMG. MacGacha requires Apple license acceptance before downloading and applies the patch locally after verifying both archive hashes and the pinned helper. The pinned source is a particular beta 3 binary build; another DMG bearing the same version may have a different binary identity.

Inspection checks all four checksum entries, the pristine signature, graphics files, helper identity, minimum macOS version and launch options. It runs the pinned Wine wrapper against a temporary environment probe. The patch helper stays idle. To test the local patch after accepting Apple's license, replace `--inspect-only` with `--accept-apple-license`. The manual workflow defaults to inspection. Its license checkbox enables the patch test. Complete that test before publishing a split release.

The v0.1.1 patch helper targets macOS 15.4 and later, matching MacGacha's legacy download. The v0.1.0 patch helper targets macOS 26 and later. Use v0.1.1 for the full supported range. The pristine base archive is byte-for-byte identical in both releases.

In v0.1.2, the patch archive and helper are unchanged. The base archive rewrites the Wine wrapper to look for `macgacha-d3dmetal-runtime.json` and use `MACGACHA_*` environment names, and moves the bundled Steam files to `share/macgacha/steam`. MacGacha must create the marker only after successfully applying the local patch. Its presence enables the wrapper's bundled library and GStreamer paths as well as the FSR settings. The v0.1.1 base archive omitted the marker while its wrapper still required the former name, so games using that archive could fail to load Wine's bundled libraries.

In v0.1.3, the base archive is byte-for-byte identical to v0.1.2. The patch archive carries the corrected FSR check and a rebuilt helper, so `package-split-runtime.mjs` and `verify-split-runtime.mjs` pin their new hashes.

The next release keeps `D3DM_MTL4`, `D3DM_ENABLE_METALFX`, `D3DM_SUPPORT_DXR` and `WINEMSYNC` when the launcher has already set them. Earlier base archives always set all four to `1`, which stays the default. `share/macgacha/launch-options.json` in the base archive lists the variables, so MacGacha offers a choice only where it has an effect. FSR upscaling and frame generation need Metal 4, so `D3DM_MTL4=0` is for tests without FSR.

During `wineboot` the wrapper disables Wine's optional Mono and Gecko installers and menu builder. Ordinary game processes keep their normal DLL policy. The wrapper no longer scans game batch files or restores DLLs from stale `.bak` files at launch. MacGacha installs and verifies those modules as part of the runtime.

## Petit Planet secondary-display workaround

Set `MACGACHA_D3DMETAL_NATIVE_DISPLAY_ROUTING=1` in the game's process environment to forward `GetContainingOutput` and `SetFullscreenState` to the original D3DMetal implementation. Other sidecar hooks remain active. Without this variable, the existing display routing remains the default.

On Petit Planet Global 1.0.0, the workaround reached the login screen on a built-in secondary display with Retina both on and off. An equivalent conditional switch was confirmed with Retina off using a locally built framework; the game process loaded that framework and sidecar. The variable was renamed to the `MACGACHA_` name above after that live test, and the renamed source builds successfully. Gameplay after login and effects on other games have not been verified.

## License

The sidecar source follows Wine's LGPL-2.1-or-later license in `COPYING.LIB`. The bundled AMD FidelityFX interface headers retain their MIT notices; see `LICENSE.MIT` and the headers. Apple's D3DMetal framework is not part of this repository. Source provenance is recorded in `NOTICE.md`.
