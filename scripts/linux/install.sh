#!/usr/bin/env bash
# Register only the current user's copy. Profile data is stored separately.
set -euo pipefail
cd "$(dirname "$0")"
data=${XDG_DATA_HOME:-"$HOME/.local/share"}
app="$data/uestc-campus"
entries="$data/applications"
if [[ "$data" != /* || "$data" == *['"$`\%']* || "$data" == *$'\n'* ]]; then
    echo '请选择不含特殊字符的绝对路径作为 XDG_DATA_HOME' >&2
    exit 1
fi
mkdir -p "$app" "$entries"
cp -R dist assets package.json LICENSE NODE-LICENSE.txt desktop.py "$app/"
install -m 755 campus node "$app/"
cat > "$entries/uestc-campus.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=成电校园
Exec="$app/campus"
Icon=$app/assets/uestc-light.png
Terminal=true
Categories=Education;
EOF
echo '已添加到应用菜单。使用桌面窗口退出，或在启动终端按 Ctrl+C 停止。'
