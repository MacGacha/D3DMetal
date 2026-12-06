import { D3DMETAL_SIDECAR_PATCHED_PAYLOAD_SHA256 } from "./d3dmetal-sidecar-patch.mjs";

// Measured from Apple's local GPTK 4.0 beta 3 distribution, not a remote release.
export const D3DMETAL_RELEASE = Object.freeze({
  version: "4.0b3",
  dmg: Object.freeze({ name: "Game_Porting_Toolkit_4.0_beta_3.dmg", sha256: "32ce206597e392267574a6c423ef80b9eab8b3c710d8957f011d2b106393b87b" }),
  evaluationDmg: Object.freeze({ name: "Evaluation environment for Windows games 4.0 beta 3.dmg", sha256: "9550b8e5c304aab7e0f16ff92b50abc90070846239df52d98409da7d0f40a7b0" }),
  frameworkPath: "redist/lib/external/D3DMetal.framework",
  license: Object.freeze({ name: "License.rtf", sha256: "5abb2d059be217663b00e8fd37e14411d374e11d17e3b744eebd49b8d17118c8" }),
  acknowledgements: Object.freeze({ name: "Acknowledgements.rtf", sha256: "6f3aa835f6d0d06f89997d0a346a209e39a8105521fd939e096c5b24dc0cb0a6" }),
});

export const D3DMETAL_RUNTIME_HASHES = Object.freeze({
  pristineD3DMetal: "b16aab78127dcf6dbbaba4cfaf8120b96c90ee7b31a48be8599847932a4931e1",
  pristineConverter: "1793762142986252eaefe154f333542e3577155a5c156456322ebf220072f203",
  compositePayload: D3DMETAL_SIDECAR_PATCHED_PAYLOAD_SHA256,
});

export const D3DMETAL_FRAMEWORK_RESOURCE_HASHES = Object.freeze({
  "Info.plist": "26e3166820a15850f9977e2336ee7f4d1237f402c8520a1bd30716fc2655ea18",
  "LICENSE": "553d0035773ddd1590045f8fdc3a4c6ead31e36336721aeca8421e88ed1c9f80",
  "default.metallib": "c1ea924b9818099d60c861eedb23266632a7db39240b2412a7d405c3a7695408",
  "libdxccontainer.dylib": "4dd75c9912ef49739953bb70dc57c6d96e2ebe26eb733215483ae3796a3a7eec",
  "libdxcompiler.dylib": "51cbd8aeb6c85b2db4ca2a50b97f5bd05b9e52f60bcdcfe5f601991c082540f4",
  "libdxilconv.dylib": "6d519078f5774a18fd33ec4b1b592fcd5ce26ca4c2dd935f169662c5dacedd05",
  "libmetalirconverter.dylib": D3DMETAL_RUNTIME_HASHES.pristineConverter,
  "version.plist": "a8f0d17d004f80db1380030fcbc8577268c38d1a435b76a15dd85316f9764a66",
});

export const D3DMETAL_STOCK_MODULE_HASHES = Object.freeze({
  "lib/external/libd3dshared.dylib": "a70ba718a06c1372e0c7fe747dcd4c3ba6262791ccf0dd5cdebe6a8921c378ef",
  "lib/wine/x86_64-windows/d3d10.dll": "78c2cd82697dde7081bae72c0ebd82eb41131e7c80b1f99d16ca5f54e5e962e1",
  "lib/wine/x86_64-windows/d3d11.dll": "39b05a887598697d46225f998354c41582d12b3d35fceb4509df9b2386a10b2e",
  "lib/wine/x86_64-windows/d3d12.dll": "3174fac027d3ff10971645ac41b665cd53949c87d6d2d7d53b0073bf4bb36981",
  "lib/wine/x86_64-windows/d3d12core.dll": "8fee579ce538f5a56de72d8ff64dec9d2f018496358069a0216f29a9330ff7fd",
  "lib/wine/x86_64-windows/dxgi.dll": "d53d9ea91935f0de126ba528264fc4c9b4dfea8bfe43f3f1256bd3e8963d67ee",
  "lib/wine/x86_64-windows/nvapi64.dll": "de4872e71e6b3f54775b3e564cc487d984c52fec6711bfee250228843ba762d0",
  "lib/wine/x86_64-windows/nvngx-on-metalfx.dll": "2e522873d2dec412c29f73096f1c1dc6bd8016dc40fd76fbeddd2eb7e226d3cb",
});
