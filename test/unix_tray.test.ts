import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { trayBridge } from '../src/ui/trayBridge.js';
import { trayPayload } from '../src/ui/tray.js';

async function display(host: 'linux' | 'darwin', notify: boolean, privacy = false, details = true) {
  const owner = 'test';
  const now = Date.now();
  let display;
  const controls: string[] = [];
  const context = {
    owner,
    state: {
      hasTray: true, health: 'active',
      brief: { ecard: {balanceCny: 137.8}, power: {remainingEnergyKwh: 39} },
    },
    deskInfo: { trayHost: host, trayNotifications: notify },
    layout: { private: privacy },
    prefs: { background: true, trayDetails: details, persistTray: true },
    $: () => ({ open: false }),
    index: [
      { kind:'考试', date:'today', name:'期末考试', from:'18:00', to:'19:00' },
      { kind:'课程', date:'today', name:'示例课程', from:'18:00', to:'19:00' },
      { kind:'复习', date:'today', name:'复习示例', from:'18:00', to:'19:00' },
    ],
    nowDay: 'today',
    when: (_day: string, hour: string) => now + (hour === '18:00' ? 600000 : 4200000),
    dayShift: () => 'tomorrow',
    nextTrip: () => '',
    additions: () => [],
    digest: async () => 'abcdefghijklmnop',
    check: (_label: string, id: string) => controls.push(id),
    flex: () => {}, box: () => {}, help: () => {},
    apiPost: async (path: string, body: unknown) => {
      assert.equal(path, '/api/tray');
      display = trayPayload(Buffer.from(JSON.stringify(body)), owner);
      return {ready: true};
    },
  };
  const online = await runInNewContext(trayBridge +
    '\n(async()=>{trayControls(); await syncTray();return trayOnline;})()', context);
  assert.ok(display);
  return { data: display as ReturnType<typeof trayPayload>, controls, online };
}

it('only offers desktop notifications when Linux reports delivery and keeps balances and disk persistence off', async () => {
  const { data, controls, online } = await display('linux', true);
  assert.equal(online, true);
  assert.equal(data.persist, false);
  assert.equal(data.balance, '');
  assert.equal(data.power, '');
  assert.equal(data.events.length, 4);
  assert.deepEqual(controls, ['background', 'trayDetails']);
  for (const platform of ['darwin', 'linux'] as const) {
    const result = await display(platform, false);
    assert.deepEqual(result.controls, ['trayDetails']);
    assert.equal(result.online, false);
    assert.equal(result.data.enabled, false);
    assert.equal(result.data.events.length, 3);
    assert.ok(result.data.events.some((row: unknown[]) => row[2] === '复习示例'));
    assert.equal((await display(platform, false, true)).data.events.length, 0);
  }
});

it('never sends event titles to the Linux tray without details or in private mode', async () => {
  for (const [privateMode, details] of [[false, false], [true, true]] as const) {
    const { data } = await display('linux', true, privateMode, details);
    assert.equal(data.private, privateMode);
    assert.equal(data.details, false);
    assert.ok(data.events.every((row: unknown[]) => row[2] === ''));
    assert.ok(!JSON.stringify(data).includes('示例'));
  }
});
