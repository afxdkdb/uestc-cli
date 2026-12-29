"""Assemble only the mobile runtime and pinned NodeMobile iOS framework."""
from pathlib import Path
import hashlib
import os
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BUILD = HERE / "build"
PROJECT = BUILD / "Campus"
TAG = "v24.22.1-0"
SDK = "nodejs-mobile-ios-24.22.1-0.zip"


def checked(name, url, expected):
    file = Path(os.environ.get("CAMPUS_IOS_CACHE", BUILD)) / name
    file.parent.mkdir(parents=True, exist_ok=True)
    if not file.is_file():
        with tempfile.NamedTemporaryFile(dir=file.parent, delete=False) as temp:
            with urllib.request.urlopen(url, timeout=120) as response:
                shutil.copyfileobj(response, temp)
        Path(temp.name).replace(file)
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError("Invalid SHA-256 for " + name)
    return file


def copy(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def prepare():
    sdk = checked(SDK, f"https://github.com/fogtape/nodejs-mobile/releases/download/{TAG}/{SDK}",
                  "3fa1b8fb0720768b01c2e0dae3a17e788476e8c1613a1d9a54e206793b45326e")
    license = checked("node-LICENSE", f"https://raw.githubusercontent.com/fogtape/nodejs-mobile/{TAG}/LICENSE",
                      "c373dabed995013e091b1908996a69a1647ef19d400e6c1fd4b7fb06d8bc0f66")
    if not (ROOT / "dist/ui/server.js").is_file():
        raise SystemExit("Run npm run build in the repository first.")
    if BUILD.is_symlink() or PROJECT.is_symlink() or PROJECT.resolve() != HERE / "build" / "Campus":
        raise SystemExit("Invalid build path")
    if PROJECT.exists():
        shutil.rmtree(PROJECT)
    for file in ("Info.plist", "WidgetInfo.plist", "Campus.entitlements", "project.yml", "App/main.m",
                 "App/School.m", "App/Reminders.m", "App/Campus.h", "App/WidgetBridge.swift",
                 "App/Device.m", "App/Refresh.m", "App/Vault.m", "App/Calendar.m", "App/Shortcuts.swift",
                 "Shared/CampusActivity.swift", "Widget/Countdown.swift", "Shared/CampusSnapshot.swift", "Widget/CampusWidget.swift",
                 "Widget/CampusExams.swift"):
        copy(HERE / file, PROJECT / file)
    with zipfile.ZipFile(sdk) as archive:
        for entry in archive.namelist():
            if entry.startswith("NodeMobile.xcframework/"):
                archive.extract(entry, PROJECT)
    for arch in ("ios-arm64", "ios-arm64-simulator"):
        (PROJECT / "NodeMobile.xcframework" / arch / "NodeMobile.framework/NodeMobile").chmod(0o755)
    resources = PROJECT / "Resources"
    copy(license, resources / "node-LICENSE.txt")
    copy(ROOT / "LICENSE", resources / "campus-LICENSE.txt")
    copy(ROOT / "assets/uestc-light.png", resources / "crest.png")
    with tempfile.TemporaryDirectory() as staging:
        mobile = Path(staging) / "mobile"
        subprocess.run(["node", str(ROOT / "scripts/build-mobile.mjs"), str(mobile)], check=True)
        for name in ("sync-school.js", "read-table.js"):
            copy(mobile / name, resources / name)
        copy(mobile / "Bridge.js", PROJECT / "App/Bridge.js")
        shutil.copytree(mobile / "runtime", PROJECT / "runtime")
    print("Verified Apple frameworks and packaged the mobile runtime")


if __name__ == "__main__":
    prepare()
