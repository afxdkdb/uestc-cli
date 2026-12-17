#!/usr/bin/env bash
set -euo pipefail

# macOS 双击启动成电校园控制台（无需管理员权限，自动按顺序寻找兼容的 Node.js >= 20）
is_compatible_node() {
  local bin="$1"
  [ -n "$bin" ] && [ -x "$bin" ] || return 1
  "$bin" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' >/dev/null 2>&1
}

find_node() {
  local cand
  if cand=$(command -v node 2>/dev/null || true); then
    if is_compatible_node "$cand"; then
      printf '%s\n' "$cand"
      return 0
    fi
  fi

  local fixed=(
    "/opt/homebrew/bin/node"
    "/usr/local/bin/node"
    "$HOME/.local/bin/node"
    "$HOME/.volta/bin/node"
    "$HOME/.fnm/current/bin/node"
    "$HOME/.asdf/shims/node"
  )
  for cand in "${fixed[@]}"; do
    if is_compatible_node "$cand"; then
      printf '%s\n' "$cand"
      return 0
    fi
  done

  if [ -d "$HOME/.nvm/versions/node" ]; then
    local nvm_nodes=()
    for cand in "$HOME/.nvm/versions/node"/*/bin/node; do
      [ -x "$cand" ] && nvm_nodes+=("$cand")
    done
    local idx
    for (( idx=${#nvm_nodes[@]}-1; idx>=0; idx-- )); do
      cand="${nvm_nodes[$idx]}"
      if is_compatible_node "$cand"; then
        printf '%s\n' "$cand"
        return 0
      fi
    done
  fi
  return 1
}

NODE_BIN=$(find_node || true)
if [ -z "$NODE_BIN" ]; then
  echo "[成电校园] 未找到满足要求的 Node.js（需要 >= 20.0.0）。"
  echo "请先安装 Node.js 20 或更高版本：https://nodejs.org/"
  read -r -p "按回车键退出..." _
  exit 1
fi

NODE_DIR=$(dirname "$NODE_BIN")
export PATH="$NODE_DIR:$PATH"

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/.." && pwd)

echo "=========================================="
echo "  成电校园控制台 (UESTC Campus Console)"
echo "  Node: $("$NODE_BIN" -v) | 仅监听 127.0.0.1"
echo "  关闭此窗口或按 Ctrl+C 即可停止服务"
echo "=========================================="

if [ -f "$REPO_ROOT/dist/bin/uestc.js" ]; then
  exec "$NODE_BIN" "$REPO_ROOT/dist/bin/uestc.js" ui "$@"
elif [ -f "$REPO_ROOT/package.json" ] && [ -d "$REPO_ROOT/node_modules" ] && command -v npm >/dev/null 2>&1; then
  echo "[成电校园] 首次启动正在构建 dist/..."
  (cd "$REPO_ROOT" && npm run build)
  exec "$NODE_BIN" "$REPO_ROOT/dist/bin/uestc.js" ui "$@"
elif command -v uestc >/dev/null 2>&1; then
  exec uestc ui "$@"
else
  echo "[成电校园] 未找到已构建的 dist/bin/uestc.js，也未全局安装 uestc 命令。"
  echo "首次使用源码版请在仓库目录先执行：npm ci && npm run build"
  read -r -p "按回车键退出..." _
  exit 1
fi
