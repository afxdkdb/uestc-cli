"""Stage a clean DevEco project, separate from the developer's local signing settings."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import urllib.request

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
NODE = "v24.20.0"
LIBS = {
    "arm64-v8a": ("arm64", "8c10157b347c19ce3d48a952447aff9ef4fcf6e34a9969861b46f214fa47fcac"),
    "x86_64": ("x64", "81a32a1352e5281bf3487229fe656097094863695b112656068bbf476bf2563f"),
}


def populate(cache, abi, cpp, raw):
    arch, expected = LIBS[abi]
    name = "libnode_harmony_" + arch
    package = cache / (name + ".tar.gz")
    if not package.exists():
        url = "https://github.com/lakutata/libnode/releases/download/" + NODE + "/" + package.name
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            download = Path(tmp) / "download"
            with urllib.request.urlopen(url, timeout=180) as response, download.open("wb") as f:
                shutil.copyfileobj(response, f)
            if hashlib.sha256(download.read_bytes()).hexdigest() != expected:
                raise ValueError("Invalid download: " + package.name)
            download.replace(package)
    with package.open("rb") as src:
        if hashlib.file_digest(src, "sha256").hexdigest() != expected:
            raise ValueError("Invalid cache: " + package.name)
        src.seek(0)
        with tarfile.open(fileobj=src, mode="r:gz") as archive:
            members = {m.name.removeprefix("./"):m for m in archive if m.isfile()}
            for member, dest in [("lib/libnode.so", cpp / "vendor" / abi / "libnode.so"),
                                 ("LICENSE", raw / "NODE-LICENSE.txt")]:
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(members[name + "/" + member]) as data, dest.open("wb") as f:
                    shutil.copyfileobj(data, f)


def prepare(project, cache, architecture):
    if project.exists():
        raise SystemExit("Choose a new output directory. Existing projects may contain signing settings.")
    if not (ROOT / "dist/ui/server.js").is_file():
        raise SystemExit("Run npm run build first.")
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp) / "Campus"
        shutil.copytree(HERE / "project", stage)
        app = stage / "AppScope/app.json5"
        meta = json.loads(app.read_text(encoding="utf-8"))
        major, minor, patch = map(int, version.split("."))
        meta["app"].update(versionName=version, versionCode=major*10000 + minor*100 + patch)
        app.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        for p in (stage / "oh-package.json5", stage / "entry/oh-package.json5"):
            pkg = json.loads(p.read_text(encoding="utf-8"))
            pkg["version"] = version
            p.write_text(json.dumps(pkg, indent=2), encoding="utf-8")
        media = stage / "AppScope/resources/base/media"
        media.mkdir(parents=True)
        shutil.copyfile(ROOT / "assets/uestc-light.png", media / "campus.png")
        main = stage / "entry/src/main"
        raw = main / "resources/rawfile"
        bundle = Path(tmp) / "mobile"
        subprocess.run(["node", "scripts/build-mobile.mjs", str(bundle)], cwd=ROOT, check=True)
        shutil.copytree(bundle / "runtime", raw / "runtime")
        shutil.copyfile(ROOT / "LICENSE", raw / "LICENSE.txt")
        abis = list(LIBS) if architecture == "universal" else [architecture]
        profile = stage / "entry/build-profile.json5"
        config = json.loads(profile.read_text(encoding="utf-8"))
        config["buildOption"]["externalNativeOptions"]["abiFilters"] = abis
        profile.write_text(json.dumps(config, indent=2), encoding="utf-8")
        for abi in abis:
            populate(cache, abi, main / "cpp", raw)
        shutil.copytree(stage, project)
    print("Ready:", project)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=HERE / "build/Campus")
    parser.add_argument("--cache", type=Path, default=HERE / "build/cache")
    parser.add_argument("--abi", choices=["universal", *LIBS], default="universal")
    args = parser.parse_args()
    prepare(args.output.resolve(), args.cache.resolve(), args.abi)
