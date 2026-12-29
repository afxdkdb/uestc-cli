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
case "${1:-}" in
    --help) echo '用法 ./install.sh [--check]  将成电校园安装至当前用户的应用目录，--check 只检查环境。'; exit 0 ;;
    --check|'') ;;
    *) echo '未知参数，请使用 ./install.sh --help' >&2; exit 2 ;;
esac
printf '安装位置 %s\n' "$app"
for required in node dist/bin/uestc.js assets/uestc-light.png package.json campus desktop.py LICENSE NODE-LICENSE.txt; do
    if [[ ! -s "$required" ]]; then
        echo "安装包缺少 $required，请完整解压后重试。" >&2
        exit 1
    fi
done
if ! command -v python3 >/dev/null; then
    echo '未检测到 Python 3，将使用浏览器模式。'
elif ! python3 -I -c "import gi;gi.require_version('Gtk','3.0');from gi.repository import Gtk, Gio" 2>/dev/null; then
    echo '缺少 PyGObject 或 GTK 3，将使用浏览器模式。Debian 系发行版可安装 python3-gi、gir1.2-gtk-3.0。'
else
    echo '可用 GTK 3。桌面提醒优先使用 D-Bus 通知，另支持 notify-send。'
fi
if [[ "${1:-}" == --check ]]; then exit 0; fi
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
Actions=Offline;Updates;

[Desktop Action Offline]
Name=离线查看
Exec="$app/campus" ui --offline --port 0

[Desktop Action Updates]
Name=查看最新正式版
Exec=xdg-open https://github.com/itknow666/uestc-cli/releases/latest
EOF
echo '已添加到应用菜单。使用桌面窗口退出，或在启动终端按 Ctrl+C 停止。'
