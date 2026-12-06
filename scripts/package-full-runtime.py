#!/usr/bin/env python3
"""Build a consented full graphics component from one pinned beta 3 archive."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys


ROOT = Path(__file__).resolve().parent.parent
SOURCE_SIZE = 307352548
SOURCE_SHA256 = "a1a6f1dab9bb373091f4b7756505b706e29c9c72e805c011d8107192574920aa"
FRAMEWORK_SHA256 = "92feed400b7bba9c805bfea9abea22670bd80c999a6b51c226e62dabe3f585d7"
LICENSE_SHA256 = "5abb2d059be217663b00e8fd37e14411d374e11d17e3b744eebd49b8d17118c8"
FRAMEWORK = Path("lib/external/D3DMetal.framework")
BINARY = FRAMEWORK / "Versions/A/D3DMetal"
MODULE = FRAMEWORK / "Versions/A/Resources/libD3DMetalSidecar.dylib"


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def run(*args: str, cwd: Path | None = None) -> None:
    subprocess.run(args, cwd=cwd, check=True)


def require_hash(path: Path, expected: str) -> None:
    if not path.is_file() or digest(path) != expected:
        raise ValueError(f"unexpected SHA-256: {path.name}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version", help="sidecar version, e.g. 0.1.0")
    parser.add_argument("source_archive", type=Path)
    parser.add_argument("apple_license", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", args.version):
        parser.error("version must be MAJOR.MINOR.PATCH")
    source = args.source_archive.resolve(strict=True)
    license_file = args.apple_license.resolve(strict=True)
    output = args.output.resolve()
    if output.exists():
        raise ValueError(f"refusing to replace {output}")
    if source.stat().st_size != SOURCE_SIZE:
        raise ValueError("unexpected source archive size")
    require_hash(source, SOURCE_SHA256)
    require_hash(license_file, LICENSE_SHA256)

    stage = output / "stage"
    built = output / "built"
    output.mkdir(parents=True)
    stage.mkdir()
    run("/usr/bin/tar", "-xJf", str(source), "-C", str(stage))
    wine = stage / "wine"
    binary = wine / BINARY
    module = wine / MODULE
    require_hash(binary, FRAMEWORK_SHA256)
    run("/usr/bin/codesign", "--verify", "--deep", "--strict", str(wine / FRAMEWORK))

    run("node", str(ROOT / "scripts/build-d3dmetal-sidecar.mjs"), str(built))
    build_manifest = json.loads((built / "build-manifest.json").read_text())
    if build_manifest["d3dmetal"]["patchedPayloadSha256"] != "a6261565f67b336b86d0a17812053b9afb5b749774bf50079ddfed066e6e74f1":
        raise ValueError("sidecar targets another D3DMetal payload")
    shutil.copyfile(built / "libD3DMetalSidecar.dylib", module)
    run("/usr/bin/codesign", "--force", "--sign", "-", "--timestamp=none", str(wine / FRAMEWORK))
    run("/usr/bin/codesign", "--verify", "--deep", "--strict", str(wine / FRAMEWORK))
    inspection = subprocess.check_output(
        ["node", str(ROOT / "scripts/d3dmetal-sidecar-patch.mjs"), "inspect", str(binary)], text=True)
    if json.loads(inspection)["mode"] != "patched":
        raise ValueError("framework is no longer recognized as patched")

    provenance = wine / "yaagl-d3dmetal-runtime.json"
    manifest = json.loads(provenance.read_text())
    if manifest["artifacts"]["framework"]["sha256"] != FRAMEWORK_SHA256:
        raise ValueError("source manifest identifies another framework")
    if manifest["artifacts"]["framework"]["sourceSha256"] != build_manifest["d3dmetal"]["pristineSha256"]:
        raise ValueError("sidecar and framework have different pristine sources")
    changed = [
        BINARY, MODULE, FRAMEWORK / "Versions/A/_CodeSignature/CodeResources",
        FRAMEWORK / "D3DMetal",
    ]
    for path in changed:
        if str(path) not in manifest["files"]:
            raise ValueError(f"source manifest does not inventory {path}")
        manifest["files"][str(path)] = digest(wine / path)
    manifest["artifacts"]["framework"]["sha256"] = digest(binary)
    manifest["artifacts"]["module"]["preSignSha256"] = build_manifest["module"]["sha256"]
    manifest["artifacts"]["module"]["sha256"] = digest(module)
    manifest["nativeSidecarBuild"] = {
        key: build_manifest[key]
        for key in ("schemaVersion", "architecture", "deploymentTarget", "testControls", "d3dmetal", "sources", "module")
    }
    manifest["nativeSidecarBuild"]["compiler"] = {"version": build_manifest["compiler"]["version"]}
    manifest["macgachaRelease"] = {
        "version": args.version,
        "sourceArchiveSha256": SOURCE_SHA256,
        "sidecarSource": "MacGacha/D3DMetal",
    }
    provenance.write_text(json.dumps(manifest, indent=2) + "\n")

    archive = output / f"D3DMetal-4.0b3-macgacha-{args.version}.tar.xz"
    env = dict(os.environ, COPYFILE_DISABLE="1")
    subprocess.run(["/usr/bin/tar", "-cJf", str(archive), "wine"], cwd=stage, env=env, check=True)
    shutil.copyfile(license_file, output / "License.rtf")
    for name in ("README.md", "NOTICE.md", "COPYING.LIB", "LICENSE.MIT"):
        shutil.copyfile(ROOT / name, output / name)
    with (output / "SHA256SUMS").open("w") as sums:
        for path in (archive, output / "License.rtf"):
            sums.write(f"{digest(path)}  {path.name}\n")
    shutil.rmtree(stage)
    shutil.rmtree(built)
    print(json.dumps({"archive": str(archive), "size": archive.stat().st_size, "sha256": digest(archive)}, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"package-full-runtime: {exc}", file=sys.stderr)
        sys.exit(1)
