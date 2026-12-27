"""Build the standalone campus APK with SDK Build Tools, JDK and NDK (no Gradle)."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from tempfile import TemporaryDirectory
import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import urllib.request

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ENGINE = "nodejs-mobile-android-24.22.1-0.zip"
TAG = "https://github.com/fogtape/nodejs-mobile/releases/download/v24.22.1-0/"
ARCHES = {"arm64-v8a": "aarch64-linux-android", "armeabi-v7a": "arm-linux-androideabi",
          "x86_64": "x86_64-linux-android"}
SYSTEM = {"win32": "windows", "linux": "linux", "darwin": "darwin"}[sys.platform]
EXE = ".exe" if SYSTEM == "windows" else ""


def run(*args, cwd=None):
    subprocess.run([str(arg) for arg in args], check=True, cwd=cwd)


def checked(file, url, digest):
    if not file.exists():
        urllib.request.urlretrieve(url, file)
    if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError("Unexpected SHA-256 for " + file.name)
    return file


def build(work, out, abis):
    sdk = Path(os.getenv("ANDROID_HOME", "."))
    tools = Path(os.getenv("ANDROID_BUILD_TOOLS", sdk / "build-tools/35.0.1"))
    android = Path(os.getenv("ANDROID_JAR", sdk / "platforms/android-35/android.jar"))
    ndk = Path(os.getenv("ANDROID_NDK_HOME", sdk / "ndk/28.2.13676358"))
    llvm = ndk / "toolchains/llvm/prebuilt" / (SYSTEM + "-x86_64")
    jdk = Path(os.environ["JAVA_HOME"]) / "bin"
    keys, pin = Path(os.environ["CAMPUS_KEYSTORE"]), Path(os.environ["CAMPUS_PASS_FILE"])
    if not android.is_file() or not (ROOT / "dist/ui/server.js").is_file():
        raise SystemExit("Check Android SDK and run npm run build first")
    if not keys.is_file() or not pin.is_file() or any(p.resolve().is_relative_to(ROOT) for p in [keys, pin]):
        raise SystemExit("Supply signing files outside the repository")
    archive = checked(Path(os.getenv("NODE_MOBILE_SDK", out / ENGINE)), TAG + ENGINE,
                      "d6fd9f610fe5d81fede8f0d400c5a62723247725a19831835f15abf4f0604250")
    notice = checked(out / "node-LICENSE", "https://raw.githubusercontent.com/fogtape/nodejs-mobile/v24.22.1-0/LICENSE",
                     "c373dabed995013e091b1908996a69a1647ef19d400e6c1fd4b7fb06d8bc0f66")
    mobile = work / "mobile"
    run("node", ROOT / "scripts/build-mobile.mjs", mobile)
    with ZipFile(work / "runtime.zip", "w", ZIP_DEFLATED) as runtime:
        for name in ("main.mjs", "package.json", "assets/uestc-light.png", "assets/uestc-dark.png"):
            runtime.write(mobile / "runtime" / name, name)

    res = work / "res"
    shutil.copytree(HERE / "res", res)
    shutil.copyfile(ROOT / "assets/uestc-light.png", res / "drawable/crest.png")
    # Windows SDK tools can misread non-ASCII project paths. Pass local resource names.
    shutil.copyfile(HERE / "AndroidManifest.xml", work / "AndroidManifest.xml")
    aapt = tools.resolve() / ("aapt2" + EXE)
    unsigned = work / "base.apk"
    run(aapt, "compile", "--dir", "res", "-o", "res.zip", cwd=work)
    run(aapt, "link", "-I", android.resolve(), "--manifest", "AndroidManifest.xml",
        "--java", "generated", "-o", unsigned.name, "res.zip", cwd=work)
    classes = work / "classes"
    classes.mkdir()
    run(jdk / ("javac" + EXE), "--release", "11", "-g:none", "-encoding", "UTF-8",
        "-classpath", android, "-d", classes,
        *(HERE / "src").glob("*.java"), *(work / "generated").rglob("*.java"))
    java = jdk / ("java" + EXE)
    run(java, "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--release",
        "--min-api", "26", "--lib", android, "--output", work, *classes.rglob("*.class"))

    with ZipFile(unsigned, "a", ZIP_DEFLATED) as apk, ZipFile(archive) as node:
        apk.write(work / "classes.dex", "classes.dex")
        apk.write(work / "runtime.zip", "assets/runtime.zip")
        apk.write(mobile / "read-table.js", "assets/read-table.js")
        apk.write(mobile / "sync-school.js", "assets/sync-school.js")
        apk.write(notice, "assets/licenses/node.txt")
        apk.write(ndk / "NOTICE", "assets/licenses/android-ndk.txt")
        apk.write(ROOT / "LICENSE", "assets/licenses/uestc-cli.txt")
        for name in node.namelist():
            if name.startswith("include/node/"):
                node.extract(name, work)
        for abi in abis:
            target = ARCHES[abi]
            libnode = Path(node.extract("bin/" + abi + "/libnode.so", work))
            libcpp = llvm / "sysroot/usr/lib" / target / "libc++_shared.so"
            clang = "armv7a-linux-androideabi" if abi == "armeabi-v7a" else target
            lib = libnode.parent / "libcampus.so"
            run(llvm / "bin" / ("clang++" + EXE), "--target=" + clang + "26", "-stdlib=libc++",
                "-std=c++20", "-fPIC", "-fvisibility=hidden", "-O2", "-shared",
                "-Wl,-s,-z,relro,-z,now,-z,noexecstack", "-Wl,-z,max-page-size=16384", "-Wl,-z,defs", "-Wl,-soname,libcampus.so",
                "-I", work / "include/node", HERE / "launcher.cpp", libnode, "-o", lib)
            for file in (libnode, libcpp, lib):
                apk.write(file, "lib/" + abi + "/" + file.name)
    aligned = work / "aligned.apk"
    run(tools.resolve() / ("zipalign" + EXE), "4", unsigned.name, aligned.name, cwd=work)
    apk = out / "uestc-campus-android.apk"
    signer = [java, "-jar", tools / "lib/apksigner.jar"]
    run(*signer, "sign", "--ks", keys, "--ks-key-alias", "campus",
        "--ks-pass", "file:" + str(pin), "--v4-signing-enabled", "false", "--out", apk, aligned)
    run(*signer, "verify", "--verbose", "--print-certs", apk)
    sha = hashlib.sha256(apk.read_bytes()).hexdigest()
    (out / (apk.name + ".sha256")).write_bytes((sha + "  " + apk.name + "\n").encode("ascii"))
    print(apk, sha)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--abi", action="append", choices=ARCHES)
    out = Path(os.getenv("ANDROID_BUILD_DIR", HERE / "build")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out) as tmp:
        build(Path(tmp), out, args.parse_args().abi or list(ARCHES))
