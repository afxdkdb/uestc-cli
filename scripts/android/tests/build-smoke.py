"""Build a disposable emulator-only native test APK. Never use release signing files."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
import os
import secrets
import shutil
import sys

ANDROID = Path(__file__).resolve().parents[1]
sdk = Path(os.environ["ANDROID_HOME"])
tools = Path(os.getenv("ANDROID_BUILD_TOOLS", sdk / "build-tools/35.0.1")).resolve()
android = Path(os.getenv("ANDROID_JAR", sdk / "platforms/android-35/android.jar")).resolve()
jdk = Path(os.environ["JAVA_HOME"]) / "bin"
suffix = ".exe" if os.name == "nt" else ""
java = jdk / ("java" + suffix)
package = "io.github.uestccli.campus"
fixture = package + ".smoketest"


def call(*args, cwd=None):
    run([str(arg) for arg in args], cwd=cwd, check=True)


if len(sys.argv) != 2:
    raise SystemExit("Specify a new test APK path outside the repository")
dest = Path(sys.argv[1]).resolve()
if dest.exists() or dest.suffix != ".apk" or dest.is_relative_to(ANDROID.parents[1]):
    raise SystemExit("Use a new test APK outside the repository")

with TemporaryDirectory() as output:
    work = Path(output)
    shutil.copytree(ANDROID / "res", work / "res")
    shutil.copyfile(ANDROID.parents[1] / "assets/uestc-light.png", work / "res/drawable/crest.png")
    shortcuts = work / "res/xml/shortcuts.xml"
    shortcuts.write_text(shortcuts.read_text(encoding="utf-8").replace(
        'android:targetPackage="' + package + '"', 'android:targetPackage="' + fixture + '"'), encoding="utf-8")
    manifest = (ANDROID / "AndroidManifest.xml").read_text(encoding="utf-8")
    (work / "AndroidManifest.xml").write_text(manifest.replace("</application>",
        '<activity android:name=".NativeSmoke" android:exported="true"/></application>'), encoding="utf-8")
    aapt = tools / ("aapt2" + suffix)
    call(aapt,"compile","--dir","res","-o","res.zip",cwd=work)
    call(aapt,"link","-I",android,"--manifest","AndroidManifest.xml","--rename-manifest-package",fixture,
         "--java","generated","-o","base.apk","res.zip",cwd=work)
    classes = work / "classes"
    classes.mkdir()
    call(jdk / ("javac" + suffix),"--release","11","-g:none","-encoding","UTF-8","-classpath",android,
         "-d",classes,*(ANDROID / "src").glob("*.java"),ANDROID / "tests/NativeSmoke.java",
         *(work / "generated").rglob("*.java"))
    call(java,"-cp",tools / "lib/d8.jar","com.android.tools.r8.D8","--release","--min-api","26",
         "--lib",android,"--output",work,*classes.rglob("*.class"))
    with ZipFile(work / "base.apk","a",ZIP_DEFLATED) as apk:
        apk.write(work / "classes.dex","classes.dex")
    call(tools / ("zipalign" + suffix),"-f","4",work / "base.apk",work / "aligned.apk")
    password = work / "password"
    password.write_text(secrets.token_hex(24),encoding="ascii")
    key = work / "ephemeral.p12"
    call(jdk / ("keytool" + suffix),"-genkeypair","-keyalg","RSA","-keysize","2048","-validity","1",
         "-alias","local-test","-keystore",key,"-storepass:file",password,"-dname","CN=Emulator Test")
    call(java,"-jar",tools / "lib/apksigner.jar","sign","--ks",key,"--ks-pass","file:"+str(password),
         "--out",work / "test.apk",work / "aligned.apk")
    with dest.open("xb") as stream:
        stream.write((work / "test.apk").read_bytes())
print("Emulator test package:", fixture)
