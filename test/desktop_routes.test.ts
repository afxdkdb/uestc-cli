import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createAcademicAccess } from '../src/ui/academicAccess.js';
import type { UiServerDeps } from '../src/ui/server.js';
import { parsePowerResponseBody } from '../src/modules/power.js';

test('desktop launchers leave academic route selection to the shared dashboard', () => {
  for (const file of ['windows/campus.mjs', 'macos/main.swift']) {
    const launcher = readFileSync(new URL('../../scripts/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(launcher, /UESTC_CLI_(?:EAMS_)?WEBVPN|--webvpn/);
  }
});

test('EAMS-only WebVPN keeps portal direct even after route restore', async () => {
  let clones = 0;
  const http = { useWebVpn: false, clone: (options: {useWebVpn:boolean}) => {
    assert.equal(options.useWebVpn, true);
    clones++;
    return {useWebVpn:true};
  }};
  const deps = {auth:{http}, eams:{}, preferEamsVpn:true} as unknown as UiServerDeps;
  const access = createAcademicAccess(deps);
  access.reset();
  assert.deepEqual(access.info(), {mode:'webvpn',selected:'webvpn',fixed:true});
  const service = await access.service();
  assert.notEqual(service,deps.eams);
  assert.equal(service,await access.service());
  assert.equal(clones,1);
  assert.equal(http.useWebVpn,false);
  assert.equal(await createAcademicAccess({...deps,directEams:true}).service(),deps.eams);
});
test('room lookup failure is not presented as success', () => {
  assert.equal(parsePowerResponseBody(JSON.stringify({e:0,m:'操作成功',d:'学生住宿信息不存在'}),200,'portal').businessError,'学生住宿信息不存在');
});
