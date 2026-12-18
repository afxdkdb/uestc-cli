import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import type { MessagePort } from 'node:worker_threads';
import { Script } from 'node:vm';
import { renderDashboardHtml } from '../src/ui/dashboard.js';
import { startUiServer, type UiServerDeps } from '../src/ui/server.js';

const bridge = new Script(readFileSync(new URL('../../scripts/ios/App/Bridge.js', import.meta.url), 'utf8'));

it('iPhone serves the same mobile dashboard as Android and gates school operations', async () => {
  const deps = {
    auth: {
      getPrincipal: () => undefined, getState: () => ({}),
      cookies: { serialize: () => [] }, http: { useWebVpn: false },
      store: { loadAcademicCache: () => ({ v: 1 }) },
    },
  } as unknown as UiServerDeps;
  const ui = await startUiServer(deps, { port: 0, android: false, ios: true });
  try {
    const entry = await fetch(ui.launchUrl, { redirect: 'manual' });
    const cookie = entry.headers.get('set-cookie')!.split(';')[0]!;
    const headers = { cookie, origin: ui.baseUrl, 'x-uestc-ui': '1' };
    assert.equal((await fetch(ui.baseUrl)).status, 401);
    const page = await (await fetch(ui.baseUrl, { headers })).text();
    assert.match(page, /id="phoneLogin"/);
    assert.match(page, /验证并开启自动同步/);
    const nonce = 'mobileTest123';
    assert.equal(renderDashboardHtml({ nonce, mobile: true }) === renderDashboardHtml({ nonce, android: true }), true);
    const route = ui.baseUrl + '/api/academic/school';
    assert.equal((await fetch(route, { method:'POST', headers:{ cookie }, body:'{}' })).status, 403);
    assert.equal((await fetch(route, { method:'POST', headers, body:'{}' })).status, 400);
  } finally {
    await ui.close();
  }
});

it('iPhone binds only three local main frame ports, once, and fails closed if native calls reject', async () => {
  const events: Record<string, MessagePort> = {};
  const calls: string[] = [];
  const win = {
    top: null as unknown, __campusPorts: undefined as MessagePort[] | undefined,
    dispatchEvent: (message: { data: string; ports: MessagePort[] }) => { events[message.data] = message.ports[0]!; },
    webkit: { messageHandlers: { campus: { async postMessage({topic}: {topic:string}) {
      calls.push(topic);
      if (topic === 'campus-sync') throw Error('unavailable');
      return 'read';
    } } } },
  };
  function run(hostname: string) {
    return bridge.runInNewContext({
      window: win, document: { getElementById: () => ({}) },
      MessageChannel, MessageEvent: class {
        constructor(_name: string, init: unknown) { Object.assign(this, init); }
      }, location: {protocol:'http:', hostname},
    });
  }
  assert.equal(run('127.0.0.1'), false);
  win.top = win;
  assert.equal(run('example.org'), false);
  assert.deepEqual(Object.keys(events), []);
  try {
    assert.equal(run('127.0.0.1'), true);
    const first = events['campus-sync'];
    assert.equal(run('127.0.0.1'), true);
    assert.equal(events['campus-sync'], first);
    assert.deepEqual(Object.keys(events), ['campus-save', 'campus-school', 'campus-sync']);
    const receive = (topic: string) => new Promise(resolve => {
      const port = events[topic]!;
      port.once('message', resolve);
      port.postMessage('payload');
    });
    assert.equal(await receive('campus-school'), 'read');
    assert.equal(await receive('campus-sync'), 'unavailable');
    assert.deepEqual(calls, ['campus-school','campus-sync']);
  } finally {
    for (const port of [...Object.values(events), ...(win.__campusPorts ?? [])]) port.close();
  }
});
