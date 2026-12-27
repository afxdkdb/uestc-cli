#!/usr/bin/env bash
# Run on an x86-64 Linux builder after npm run build.
set -euo pipefail
cd "$(dirname "$0")/../.."
python3 -B test/linux_desktop.py
out=${1:-release-linux}
mkdir -p "$out"
version=$(node -p "require('./package.json').version")
name="uestc-campus-$version-linux-x64"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
app="$work/$name"
mkdir "$app"
runtime=node-v22.24.0-linux-x64
curl -fsSL --retry 3 "https://nodejs.org/dist/v22.24.0/$runtime.tar.xz" -o "$work/node.tar.xz"
echo "d97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2  $work/node.tar.xz" | sha256sum -c -
tar -xJf "$work/node.tar.xz" -C "$work" "$runtime/bin/node" "$runtime/LICENSE"
install -m 755 "$work/$runtime/bin/node" "$app/node"
cp "$work/$runtime/LICENSE" "$app/NODE-LICENSE.txt"
cp -R dist assets package.json LICENSE scripts/linux/desktop.py "$app/"
install -m 755 scripts/linux/campus scripts/linux/install.sh "$app/"
test "$("$app/campus" --version)" = "uestc-cli $version"
XDG_DATA_HOME="$work/test install" "$app/install.sh"
test -s "$work/test install/applications/uestc-campus.desktop"
HOME="$work" "$work/test install/uestc-campus/campus" ui --offline --config-dir "$work/test-config" --export-html "$work/demo.html"
test -s "$work/demo.html"
tar -czf "$out/$name.tar.gz" -C "$work" "$name"

# Build a second, self-contained Linux launcher. Neither this build nor the
# CI smoke test requires /dev/fuse. Pin both builder and embedded runtime.
curl -fsSL --retry 3 "https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-x86_64.AppImage" -o "$work/tool.AppImage"
echo "ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0  $work/tool.AppImage" | sha256sum -c -
curl -fsSL --retry 3 "https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64" -o "$work/runtime"
echo "2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d  $work/runtime" | sha256sum -c -
chmod +x "$work/tool.AppImage"
(cd "$work" && ./tool.AppImage --appimage-extract >/dev/null)
cp "$app/assets/uestc-light.png" "$app/uestc-campus.png"
cat > "$app/uestc-campus.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=成电校园
Exec=campus
Icon=uestc-campus
Terminal=true
Categories=Education;
DESKTOP
cat > "$app/AppRun" <<'LAUNCH'
#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec ./campus "$@"
LAUNCH
chmod +x "$app/AppRun"
image="$(cd "$out" && pwd)/$name.AppImage"
ARCH=x86_64 VERSION="$version" "$work/squashfs-root/AppRun" --no-appstream --runtime-file "$work/runtime" "$app" "$image"
test "$(APPIMAGE_EXTRACT_AND_RUN=1 "$image" --version)" = "uestc-cli $version"
APPIMAGE_EXTRACT_AND_RUN=1 HOME="$work" "$image" ui --offline --config-dir "$work/test-config" --export-html "$work/image.html"
test -s "$work/image.html"
