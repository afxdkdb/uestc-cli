#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') {
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const rel of [
  ['dist', 'bin', 'uestc.js'],
  ['scripts', 'campus-macos.command'],
]) {
  const targetPath = path.join(root, ...rel);
  if (!fs.existsSync(targetPath)) continue;
  const st = fs.lstatSync(targetPath);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Refusing to chmod non-regular file or symlink: ${targetPath}`);
  }
  fs.chmodSync(targetPath, 0o755);
}
