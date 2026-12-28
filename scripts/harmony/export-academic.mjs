import { writeFileSync } from 'node:fs';
import { ConfigStore } from '../../dist/core/config.js';
import { exportAcademicSnapshot } from '../../dist/ui/academicSnapshot.js';

if (process.argv.length !== 3 || !process.argv[2].endsWith('.json') || !process.stdout.isTTY) {
  console.error('请在本机交互式终端运行 node scripts/harmony/export-academic.mjs <新文件.json>');
  process.exitCode = 1;
} else {
  const { file, code } = exportAcademicSnapshot(new ConfigStore().loadAcademicCache());
  writeFileSync(process.argv[2], file, { flag: 'wx', mode: 0o600 });
  console.log('仅含本学期课表和考表。请在目标机输入导入码，勿分享文件或导入码。');
  console.log(code);
}
