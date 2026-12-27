import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

test('release bundle starts in each mobile mode without an account or a source tree', async () => {
  const cwd = fileURLToPath(new URL('../../', import.meta.url));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-mobile-check-'));
  const mobile = path.join(dir, 'mobile');
  const runtime = path.join(mobile, 'runtime');
  const main = path.join(runtime, 'main.mjs');
  try {
    execFileSync(process.execPath, ['scripts/build-mobile.mjs', mobile], { cwd, windowsHide:true });
    assert.deepEqual(fs.readdirSync(runtime).sort(), ['assets','main.mjs','package.json']);
    assert.deepEqual(fs.readdirSync(path.join(runtime,'assets')).sort(), ['uestc-dark.png','uestc-light.png']);
    const bundled = fs.readFileSync(main,'utf8');
    assert.ok(!bundled.includes('sourceMappingURL') && !bundled.includes(cwd));
    for (const file of ['read-table.js','sync-school.js']) {
      const js = fs.readFileSync(path.join(mobile,file),'utf8');
      assert.equal(typeof new Script('(' + js + ')').runInNewContext(), 'function');
    }
    const bridge = new Script(fs.readFileSync(path.join(mobile,'Bridge.js'),'utf8'));
    assert.equal(bridge.runInNewContext({ window: { top:null } }),false);
    for (const target of ['android','ios','harmony']) {
      const home = target === 'android' ? mobile : path.join(dir,target);
      if (target !== 'android') fs.mkdirSync(home);
      const ready = path.join(home,'ready');
      const args = target === 'harmony' ? [main,home,'harmony'] : target === 'ios' ? [main,home] : [main];
      const proc = spawn(process.execPath, args,
        {cwd:dir, windowsHide:true, stdio:'ignore'});
      const closed = once(proc, 'close');
      try {
        for (let i=0; i<200 && proc.exitCode === null && !fs.existsSync(ready); i++) await delay(50);
        assert.ok(fs.existsSync(ready), target + ' startup');
        const { base, cookie } = JSON.parse(fs.readFileSync(ready,'utf8'));
        fs.unlinkSync(ready);
        assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(base));
        assert.ok(/^uestc_ui_token=[a-f0-9]{48}; HttpOnly; SameSite=Strict; Path=\/$/.test(cookie));
        const headers = { cookie:cookie.split(';')[0] };
        assert.equal((await fetch(base)).status,401);
        const page = await (await fetch(base,{headers})).text();
        assert.ok(page.includes('id="phoneLogin"') && !page.includes(headers.cookie));
        const about = await (await fetch(base + '/api/desktop/about',{headers})).json() as {data:{platform:string;channel:string}};
        assert.equal(about.data.platform, target);
        if (target === 'harmony') assert.equal(about.data.channel, 'HarmonyOS 应用');
        const result = await (await fetch(base + '/api/session',{headers})).json() as {data:{health:string}};
        assert.equal(result.data.health,'signed-out');
        const post = base + '/api/login/account';
        assert.equal((await fetch(post,{method:'POST',headers,body:'{}'})).status,403);
        assert.equal((await fetch(post,{method:'POST',headers:{...headers,origin:base,'x-uestc-ui':'1'},body:'{}'})).status,400);
      } finally {
        if (proc.exitCode === null) proc.kill();
        await closed;
      }
    }
  } finally {
    fs.rmSync(dir, {recursive:true,force:true,maxRetries:3});
  }
});
