"""Check a packaged HarmonyOS campus app without opening a developer account."""
from pathlib import Path
import argparse
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parents[2]
MACHINES = {"arm64-v8a": 183, "x86_64": 62}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(path, abi):
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    major, minor, patch = map(int, version.split("."))
    with zipfile.ZipFile(path) as pkg:
        names = pkg.namelist()
        require(len(names) == len(set(names)) and pkg.testzip() is None, "Invalid HAP contents")
        meta = json.loads(pkg.read("module.json"))
        app, module = meta["app"], meta["module"]
        require(app["bundleName"] == "io.github.uestccli.campus", "Wrong application ID")
        require(app["versionName"] == version and app["versionCode"] == major*10000 + minor*100 + patch,
                "Version mismatch")
        require(app["targetAPIVersion"] == 260000026 and app["compileSdkType"] == "HarmonyOS", "SDK mismatch")
        require(module["type"] == "entry" and "phone" in module["deviceTypes"], "Not a phone entry")
        ability, = module["abilities"]
        require(ability["exported"] and ability["name"] == module["mainElement"] and any(
            "entity.system.home" in s["entities"] and "ohos.want.action.home" in s["actions"]
            for s in ability["skills"]), "No home launcher")
        require([p["name"] for p in module["requestPermissions"]] == ["ohos.permission.INTERNET"],
                "Unexpected device permissions")
        require("ets/modules.abc" in names and "resources/base/media/campus.png" in names, "Missing UI")
        expected = set(MACHINES) if abi == "universal" else {abi}
        require({n.split("/")[1] for n in names if n.startswith("libs/")} == expected, "Missing ABI")
        for arch in expected:
            for lib in ["libcampus.so", "libnode.so", "libc++_shared.so"]:
                with pkg.open(f"libs/{arch}/{lib}") as f:
                    header = f.read(20)
                require(header[:6] == b"\x7fELF\x02\x01" and int.from_bytes(header[18:20], "little") == MACHINES[arch],
                        f"Wrong ELF header for {arch}/{lib}")
        raw = "resources/rawfile/"
        require({n[len(raw):] for n in names if n.startswith(raw)} == {
            "runtime/main.mjs", "runtime/package.json", "runtime/assets/uestc-light.png",
            "runtime/assets/uestc-dark.png", "LICENSE.txt", "NODE-LICENSE.txt"}, "Unexpected runtime payload")
        code = pkg.read(raw + "runtime/main.mjs").decode().lower()
        for label in ("HarmonyOS 应用", "外观与显示", "首页布局", "教务与校历", "提醒与通知", "数据更新", "个人数据中心"):
            text = label.lower()
            require(text in code or text.encode("unicode_escape").decode() in code, "Missing " + label)
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    print(f"{digest}  {path.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("hap", type=Path)
    parser.add_argument("--abi", choices=["universal", *MACHINES], default="universal")
    args = parser.parse_args()
    verify(args.hap, args.abi)
