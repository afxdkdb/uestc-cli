#!/usr/bin/env bash
# Run on an x86-64 Linux builder after npm run build.
set -euo pipefail
cd "$(dirname "$0")/../.."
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
cp -R dist assets package.json LICENSE "$app/"
install -m 755 scripts/linux/campus scripts/linux/install.sh "$app/"
test "$("$app/campus" --version)" = "uestc-cli $version"
XDG_DATA_HOME="$work/test install" "$app/install.sh"
test -s "$work/test install/applications/uestc-campus.desktop"
HOME="$work" "$work/test install/uestc-campus/campus" ui --offline --config-dir "$work/test-config" --export-html "$work/demo.html"
test -s "$work/demo.html"
tar -czf "$out/$name.tar.gz" -C "$work" "$name"
