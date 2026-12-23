// Assemble an allowlisted release payload for both native clients. No source
// tree, TypeScript, CLI, account directory, debug maps or build scripts ship.
import { build, transform } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'scripts/android');
if (!process.argv[2]) throw Error('Specify a new staging directory');
const dest = path.resolve(process.argv[2]);
const runtime = path.join(dest, 'runtime');
mkdirSync(dest);
mkdirSync(path.join(runtime, 'assets'), { recursive: true });

const result = await build({
  stdin: { contents: readFileSync(path.join(source, 'main.mjs'), 'utf8'), resolveDir: root, sourcefile: 'main.mjs' },
  bundle: true, platform: 'node', format: 'esm', target: 'node20', minify: true,
  write: false, sourcemap: false, legalComments: 'eof', metafile: true,
});
const outputs = Object.values(result.metafile.outputs);
if (result.outputFiles.length !== 1 || outputs.some(o => o.imports.some(i => !i.path.startsWith('node:'))))
  throw Error('Unexpected mobile runtime dependency');
writeFileSync(path.join(runtime, 'main.mjs'), result.outputFiles[0].contents);
writeFileSync(path.join(runtime, 'package.json'), JSON.stringify({
  private: true, type: 'module', imports: { '#campus-assets/*': './assets/*' },
}));
for (const name of ['uestc-light.png', 'uestc-dark.png'])
  copyFileSync(path.join(root, 'assets', name), path.join(runtime, 'assets', name));

// The native wrappers call these as parenthesized expressions. Keep the
// expression shape and validate syntax after removing local names/comments.
for (const name of ['read-table.js', 'sync-school.js', 'Bridge.js']) {
  const file = name === 'Bridge.js' ? path.join(root, 'scripts/ios/App', name) : path.join(source, name);
  const text = readFileSync(file, 'utf8');
  const { code } = await transform(text, {
    minifyWhitespace: true, minifyIdentifiers: true, treeShaking: false, legalComments: 'none',
  });
  const script = code.trim().replace(/;$/, '');
  if (!script) throw Error('Empty mobile script: ' + name);
  new Script('(' + script + ')', { filename: name });
  writeFileSync(path.join(dest, name), script);
}
console.log('Mobile runtime built, ' + result.outputFiles[0].contents.length + ' bytes');
