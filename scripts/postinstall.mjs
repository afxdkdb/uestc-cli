#!/usr/bin/env node
/**
 * npm postinstall：自动将 skills/uestc-cli/SKILL.md 安装到本机主流 AI Agent 技能目录：
 *   - 默认安装：~/.claude/skills/uestc-cli/SKILL.md、~/.agents/skills/uestc-cli/SKILL.md
 *   - 按存在自动适配：~/.codex、~/.cursor、~/.openclaw、~/.gemini/config、~/.gemini/antigravity
 * 设置 UESTC_CLI_NO_SKILL=1 或在 CI 环境中自动跳过；任何文件系统异常仅打印 stderr 警告，绝不阻断安装。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function log(msg) {
  process.stderr.write(`[uestc-cli] ${msg}\n`);
}

function isSymlinkSafe(targetPath) {
  try {
    return fs.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

function hasSymlinkInChain(homeDir, targetDir) {
  const rel = path.relative(homeDir, targetDir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return true;
  }
  const parts = rel.split(path.sep).filter(Boolean);
  let cursor = homeDir;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    if (isSymlinkSafe(cursor)) {
      return true;
    }
  }
  return false;
}

function installTo(srcFile, homeDir, targetDir) {
  if (hasSymlinkInChain(homeDir, targetDir)) {
    log(`跳过符号链接目录链：${targetDir}`);
    return;
  }
  fs.mkdirSync(targetDir, { recursive: true, mode: 0o755 });
  if (hasSymlinkInChain(homeDir, targetDir)) {
    log(`跳过符号链接目录链：${targetDir}`);
    return;
  }
  const dstFile = path.join(targetDir, 'SKILL.md');
  if (isSymlinkSafe(dstFile)) {
    log(`跳过符号链接文件：${dstFile}`);
    return;
  }
  const content = fs.readFileSync(srcFile);
  const tmpFile = path.join(
    targetDir,
    `.SKILL.md.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`
  );
  const fd = fs.openSync(tmpFile, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o644);
  try {
    try {
      fs.writeFileSync(fd, content);
    } finally {
      fs.closeSync(fd);
    }
    if (isSymlinkSafe(dstFile)) {
      fs.unlinkSync(tmpFile);
      log(`跳过符号链接文件：${dstFile}`);
      return;
    }
    fs.renameSync(tmpFile, dstFile);
  } catch (err) {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
    throw err;
  }
  log(`Agent Skill 已安装到 ${dstFile}`);
}

function main() {
  if (process.env.UESTC_CLI_NO_SKILL === '1') {
    log('检测到 UESTC_CLI_NO_SKILL=1，跳过 Skill 自动安装');
    return;
  }
  if (process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true') {
    return;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const srcFile = path.join(root, 'skills', 'uestc-cli', 'SKILL.md');
  if (!fs.existsSync(srcFile)) {
    return;
  }
  const home = os.homedir();
  const targets = [
    path.join(home, '.claude', 'skills', 'uestc-cli'),
    path.join(home, '.agents', 'skills', 'uestc-cli'),
  ];
  const optionalRoots = [
    path.join(home, '.codex'),
    path.join(home, '.cursor'),
    path.join(home, '.openclaw'),
    path.join(home, '.gemini', 'config'),
    path.join(home, '.gemini', 'antigravity'),
  ];
  for (const base of optionalRoots) {
    try {
      if (fs.existsSync(base) && !isSymlinkSafe(base)) {
        targets.push(path.join(base, 'skills', 'uestc-cli'));
      }
    } catch {
      // ignore
    }
  }
  const seen = new Set();
  for (const dir of targets) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    try {
      installTo(srcFile, home, dir);
    } catch (err) {
      log(`警告：安装 Skill 到 ${dir} 失败（不影响 CLI 使用）：${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

main();
