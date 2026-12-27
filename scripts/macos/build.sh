#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(node -p "require('./package.json').version")
work=$(mktemp -d)
app="$work/成电校园.app"
bin="$app/Contents/MacOS"
res="$app/Contents/Resources"
mkdir -p "$bin" "$res" "$work/Campus.iconset"
cp -R dist assets package.json LICENSE "$res/"
for arch in arm64 x64; do
    if [[ "$arch" == arm64 ]]; then
        cpu=arm64
        sum=3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b
    else
        cpu=x86_64
        sum=c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741
    fi
    xcrun swiftc -swift-version 5 -target "$cpu-apple-macosx13.0" -sdk "$(xcrun --sdk macosx --show-sdk-path)" -O scripts/macos/main.swift scripts/macos/Desktop.swift -o "$work/Campus-$arch"
    name=node-v22.24.0-darwin-$arch
    curl -fsSL --retry 3 "https://nodejs.org/dist/v22.24.0/$name.tar.gz" -o "$work/$arch.tgz"
    echo "$sum  $work/$arch.tgz" | shasum -a 256 -c -
    tar -xzf "$work/$arch.tgz" -C "$work" "$name/bin/node" "$name/LICENSE"
    cp "$work/$name/bin/node" "$bin/node-$arch"
    cp "$work/$name/LICENSE" "$res/NODE-LICENSE.txt"
    lipo "$bin/node-$arch" -verify_arch "$cpu"
    codesign --verify "$bin/node-$arch" || codesign --force --sign - "$bin/node-$arch"
done
lipo -create "$work/Campus-arm64" "$work/Campus-x64" -output "$bin/Campus"
lipo "$bin/Campus" -verify_arch arm64 x86_64
node -e 'const fs=require("fs"),b=fs.readFileSync("scripts/windows/uestc.ico"),p=6+16*(b.readUInt16LE(4)-1),start=b.readUInt32LE(p+12);fs.writeFileSync(process.argv[1],b.subarray(start,start+b.readUInt32LE(p+8)))' "$work/logo.png"
for n in 16 32 128 256 512; do
    sips -z "$n" "$n" "$work/logo.png" --out "$work/Campus.iconset/icon_${n}x${n}.png" >/dev/null
    sips -z "$((2*n))" "$((2*n))" "$work/logo.png" --out "$work/Campus.iconset/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns "$work/Campus.iconset" -o "$res/Campus.icns"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>io.github.itknow666.uestc-campus</string>
<key>CFBundleName</key><string>成电校园</string>
<key>CFBundleExecutable</key><string>Campus</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>Campus</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>$version</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
export UESTC_CLI_CONFIG_DIR="$work/test-config"
"$bin/Campus" --smoke
mkdir "$work/volume"
mv "$app" "$work/volume/"
ln -s /Applications "$work/volume/Applications"
image="uestc-campus-$version-macos-universal.dmg"
hdiutil create -volname "成电校园" -srcfolder "$work/volume" -format UDZO -o "$image"
hdiutil verify "$image"
shasum -a 256 "$image" > "$image.sha256"
