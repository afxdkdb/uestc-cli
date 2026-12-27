#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work="$PWD/build"
out="$work/artifacts"
project="$work/Campus"
python3 prepare.py
mkdir -p "$out"
icons="$project/Resources/Images.xcassets"
mkdir -p "$icons/AppIcon.appiconset"
printf '%s\n' '{"info":{"version":1,"author":"xcode"}}' > "$icons/Contents.json"
xcrun swift icon.swift "$project/Resources/crest.png" "$icons/AppIcon.appiconset"
(cd "$project" && xcodegen generate)
if [[ ${1:-} == --project-only ]]; then exit 0; fi
# Test the shared decoder and schedule without linking UIKit or WidgetKit.
xcrun swiftc -parse-as-library Shared/CampusSnapshot.swift Tests/SnapshotTests.swift -o "$work/widget-check"
"$work/widget-check"
args=(-project "$project/Campus.xcodeproj" -scheme Campus -configuration Release
      -derivedDataPath "$work/Derived" -quiet)
xcodebuild "${args[@]}" -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
app="$work/Derived/Build/Products/Release-iphoneos/Campus.app"
for item in Campus Frameworks/NodeMobile.framework/NodeMobile PlugIns/CampusWidget.appex/CampusWidget; do
  xcrun lipo "$app/$item" -verify_arch arm64
done
for file in Info.plist runtime/main.mjs runtime/package.json runtime/assets/uestc-light.png \
            runtime/assets/uestc-dark.png read-table.js sync-school.js Bridge.js Assets.car; do
  test -s "$app/$file" || { echo "Missing $file"; exit 1; }
done
test "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" = io.github.uestccli.campus
test ! -e "$app/embedded.mobileprovision"
test ! -e "$app/runtime/dist"
test -z "$(find "$app/runtime" -type f \( -name '*.map' -o -name '*.ts' \) -print -quit)"
# Create a fresh archive, never update a previous user's IPA.
stage="$(mktemp -d "$work/Package.XXXXXXXX")"
mkdir "$stage/Payload"
ditto "$app" "$stage/Payload/Campus.app"
(cd "$stage" && /usr/bin/zip -qry Campus-unsigned.ipa Payload)
mv -f "$stage/Campus-unsigned.ipa" "$out/Campus-unsigned.ipa"
python3 check-widget.py "$out/Campus-unsigned.ipa"
(cd "$out" && shasum -a 256 Campus-unsigned.ipa > Campus-unsigned.ipa.sha256)
echo "Unsigned ARM64 IPA available in $out"
if [[ ${1:-} == --device-only ]]; then exit 0; fi
xcodebuild "${args[@]}" -destination 'generic/platform=iOS Simulator' ARCHS=arm64 ONLY_ACTIVE_ARCH=NO build
bash smoke.sh "$work/Derived/Build/Products/Release-iphonesimulator/Campus.app"
