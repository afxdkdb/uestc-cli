import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/** Keep the sentinel in a separate directory so a junction never points up the test tree. */
export function sentinelFile(root: string, name: string, content: string): string {
  const file = path.join(fs.mkdtempSync(path.join(root, 'sentinel-')), name);
  fs.writeFileSync(file, content);
  return file;
}

export function linkFixture(target: string, link: string, type: 'file' | 'dir' = 'file'): void {
  try {
    fs.symlinkSync(target, link, type);
  } catch (err) {
    // Windows without symlink privileges can still exercise the lstat refusal
    // with a real junction. File symlinks remain covered on privileged hosts and Unix.
    if (process.platform !== 'win32' || (err as NodeJS.ErrnoException).code !== 'EPERM') throw err;
    fs.symlinkSync(type === 'dir' ? target : path.dirname(target), link, 'junction');
  }
  assert.ok(fs.lstatSync(link).isSymbolicLink(), 'fixture must be a link');
}
