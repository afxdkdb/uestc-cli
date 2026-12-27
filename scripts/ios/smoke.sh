#!/usr/bin/env bash
set -euo pipefail
app="$1"
bundle=io.github.uestccli.campus
python3 check-widget.py "$app"
# Use a disposable phone so a developer's existing simulator is never touched.
runtime=$(xcrun simctl list runtimes available -j | python3 -c '
import json,sys
versions=[r for r in json.load(sys.stdin)["runtimes"] if r["isAvailable"] and r["name"].startswith("iOS ") and int(r["version"].split(".")[0]) >= 17]
print(max(versions,key=lambda r:tuple(map(int,r["version"].split("."))))["identifier"])')
phone=$(xcrun simctl create CampusTest com.apple.CoreSimulator.SimDeviceType.iPhone-15-Pro "$runtime")
cleanup() {
  xcrun simctl shutdown "$phone" || true
  xcrun simctl delete "$phone" || true
}
trap cleanup EXIT
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" -b > build/boot.log
xcrun simctl install "$phone" "$app"
xcrun simctl launch "$phone" "$bundle" --campus-smoke
dir="$(xcrun simctl get_app_container "$phone" "$bundle" data)/Library/Application Support/Campus"
for i in {1..120}; do
  [[ ! -f "$dir/smoke" ]] || break
  sleep 1
done
sleep 4
xcrun simctl io "$phone" screenshot build/launch.png
if [[ ! -f "$dir/smoke" || "$(cat "$dir/smoke")" != ok ]]; then
  echo "Failed: app launch, authenticated page, mobile UI, bridge, App Group or route"
  test ! -f "$dir/port" || echo "Node listening"
  test ! -f "$dir/ready" || echo "Waiting for native bootstrap"
  xcrun simctl spawn "$phone" log show --last 2m --style compact --predicate 'process == "Campus" AND (messageType == error OR messageType == fault)' | tail -25 || true
  exit 1
fi
echo "PASS: iPhone app started, embedded Node authenticated WKWebView, mobile UI loaded, native bridge rejected invalid input, Chinese export filenames isolated school verification progress and widget App Group write/read/clear validated."
