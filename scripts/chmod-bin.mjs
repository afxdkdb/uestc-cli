#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const binPath = path.join(root, 'dist', 'bin', 'uestc.js');
if (fs.existsSync(binPath)) {
  try {
    fs.chmodSync(binPath, 0o755);
  } catch {
    // Windows 等不支持 POSIX chmod 的平台静默跳过
  }
}
