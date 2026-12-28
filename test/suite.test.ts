import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { academicHub } from '../src/ui/academicHub.js';
import { createDesktopCheck } from '../src/ui/desktopSync.js';
import { dataTools } from '../src/ui/dataTools.js';
import { deskCore } from '../src/ui/deskCore.js';
import { lifeInsights } from '../src/ui/lifeInsights.js';
import { study } from '../src/ui/study.js';
import { startUiServer, type UiServerDeps } from '../src/ui/server.js';

it('keeps desktop checks account-local and reports counts without names, even across transient errors', async () => {
  const saved = new Map<string,unknown>();
  let user = 'first',
    score = '80',
    notice = '1',
    error = false,
    stopped = false;
  const events: object[] = [];
  const deps = {
    auth: {
      store: { desktopRecord:(id:string,_kind:string,value?:unknown) => {
        if(value!==undefined)saved.set(id,value);
        return saved.get(id);
      } },
      getPrincipal: () => user,
      authBase: 'https://example.org/authserver',
      personCenterUrl: 'https://example.org/home',
      cookies: { hasCookie: () => true, serialize: () => [] },
      http: {
        useWebVpn: true,
        clone: () => ({ get: async () => ({ status: 200, url: 'https://example.org/home' }) }),
      },
    },
    eams: {
      getSchedule: async () => {
        if (error) throw Error('offline');
      },
      getExams: async () => ({}),
      getGrades: async () => {
        if (error) throw Error('offline');
        return { items: [{ courseName: 'fixture', finalScore: score }] };
      },
    },
    life: { getPortalNotices: async () => ({ notices: [{ id: notice }] }) },
  } as unknown as UiServerDeps;
  const check = createDesktopCheck(
    deps,
    (event) => events.push(event),
    () => stopped
  );
  await check(user);
  await check(user);
  error = true;
  notice = '2';
  await check(user);
  error = false;
  score = '88';
  await check(user);
  const restarted = createDesktopCheck(deps, e=>events.push(e), ()=>stopped, ()=>true);
  score='89';
  notice='3';
  await restarted(user);
  await restarted(user);
  assert.ok(!JSON.stringify([...saved.values()]).includes('fixture'));
  user = 'second';
  score = '90';
  await check(user);
  stopped = true;
  score = '92';
  await check(user);
  assert.deepEqual(events, [
    { synced: true },
    { change: '通知', count: 1 },
    { change: '成绩', count: 1 },
    { change: '成绩', count: 1 },
    { change: '通知', count: 1 },
    { synced: true },
  ]);
});

function client(expression: string, additions: Record<string, unknown> = {}) {
  const code = [
    deskCore.slice(deskCore.indexOf('const two ='), deskCore.indexOf('const fmt =')),
    study.slice(0, study.indexOf('const digest =')),
    'function planningRows(){return index}',
    academicHub,
    lifeInsights,
    dataTools,
    expression,
  ];
  return runInNewContext(code.join('\n'), {
    panels: {},
    prefs: {},
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    ...additions,
  });
}
it('weights GPA by credits and omits unknown grades and zero-credit classes', () => {
  const impact = client('weightedImpact');
  const rows = [
    { gpa: '4', credit: '3' },
    { gpa: '2', credit: '1' },
    { gpa: '--', credit: '6' },
    { gpa: '3', credit: '0' },
  ];
  const result = impact(rows);
  assert.equal(result.length, 2);
  assert.equal(result[0].impact, 1.5);
  assert.equal(result[1].impact, -0.5);
  assert.equal(impact(rows.slice(0, 1)).length, 0);
});
it('excludes conflicts, stops before gaps and handles periods 9–12 numerically', () => {
  const date = '2026-12-16';
  const slots = client('freeSessions', {
    nowDay: date,
    nowTime: '08:20',
    index: [{ date, kind: '课程', from: '14:30', to: '16:05', place: '教学楼 A' }],
    PERIODS: [
      '08:30',
      '09:20',
      '10:20',
      '11:10',
      '14:30',
      '15:20',
      '16:20',
      '17:10',
      '19:30',
      '20:20',
      '21:10',
      '22:00',
    ].map((s, i) => [String(i + 1), s]),
  });
  const rows = slots(date, 2);
  assert.equal(rows.find((r: { first: string }) => r.first === '3').last, '4');
  assert.equal(rows.find((r: { first: string }) => r.first === '9').last, '11');
  assert.equal(rows.find((r: { first: string }) => r.first === '10').last, '12');
  assert.equal(rows[0].near, '教学楼');
  assert.ok(rows.every((r: { from: string; to: string }) => r.to <= '14:30' || r.from >= '16:05'));
  assert.equal(slots('2026-12-15', 2).length, 0);
});
it('finds the last feasible bus, indicates the next missed connection, and respects the previous class', () => {
  const pick = client('tripAdvice', { shuttleTimes: { out: { weekend: ['08:10', '09:00', '12:00'] } } });
  const result = pick('out', '2026-12-16', 510, 600, 60, 'weekend');
  assert.equal(result.best, '09:00');
  assert.equal(result.backup, '12:00');
  assert.equal(pick('out', '2026-12-16', 541, 600, 60, 'weekend').best, undefined);
});
it('restores only allowed records for the original account and rejects a changed backup', async () => {
  const { sealPlans, recoverPlans } = client('({sealPlans,recoverPlans})');
  const phrase = 'fixture passphrase';
  const archive = await sealPlans(phrase, 'one', {
    tasks: [],
    budget: 325,
    mail: 'private',
    grades: 'private',
    savedPassword: 'private',
  });
  assert.ok(!JSON.stringify(archive).includes('private'));
  const records = await recoverPlans(phrase, 'one', archive);
  assert.deepEqual(JSON.parse(JSON.stringify(records)), { tasks: [], budget: 325 });
  await assert.rejects(recoverPlans(phrase, 'two', archive), /account/);
  const malformed = await sealPlans(phrase, 'one', { payments: [null] });
  await assert.rejects(recoverPlans(phrase, 'one', malformed), /payments/);
  await assert.rejects(
    recoverPlans(phrase, 'one', { ...archive, body: (archive.body[0] === 'A' ? 'B' : 'A') + archive.body.slice(1) })
  );
});
for (const mode of ['offline', 'demo'] as const)
  it('protects ' + mode + ' viewing with a session and blocks server writes', async () => {
    const deps = {
      auth: {
        getState: () => ({}),
        http: { useWebVpn: true },
        getCachedSemesters: () => null,
        store: { loadAcademicCache: () => ({}) },
        cookies: { hasCookie: () => false },
      },
      life: { getNextBusSchedule: () => [], getCalendar: () => ({ terms: [] }) },
      today: {
        buildBrief: async (opts: unknown) => {
          assert.deepEqual(opts, { offline: true });
          return { term: null };
        },
      },
    } as unknown as UiServerDeps;
    const ui = await startUiServer(deps, { port: 0, mode });
    try {
      const url = ui.baseUrl + '/api/dashboard';
      assert.equal((await fetch(url)).status, 401);
      const start = await fetch(ui.launchUrl, { redirect: 'manual' });
      const cookie = start.headers.get('set-cookie')!.split(';')[0]!;
      const dash = await fetch(url, { headers: { cookie } });
      assert.equal(dash.status, 200);
      const result = (await dash.json()) as { data: { mode: string; courses: unknown[] } };
      assert.equal(result.data.mode, mode);
      assert.equal(result.data.courses.length, mode === 'demo' ? 6 : 0);
      const write = await fetch(ui.baseUrl + '/api/login/start', {
        method: 'POST',
        headers: { cookie, origin: ui.baseUrl, 'x-uestc-ui': '1' },
      });
      assert.equal(write.status, 400);
    } finally {
      await ui.close();
    }
  });

it('merges device records without duplicating tasks or silently replacing local edits', () => {
  const merge = client('mergePortable');
  const local = { tasks: [{ id: 'a', title: 'local' }], rooms: ['A'], budget: 50, internal: 1 };
  const incoming = { tasks: [{ id: 'a', title: 'other' }, { id: 'b' }], rooms: ['B', 'A'] };
  const next = merge(local, incoming, 'merge');
  assert.equal(next.tasks[0].title, 'local');
  assert.equal(merge(next, incoming, 'merge').tasks.length, 2);
  assert.equal(next.rooms.join(','), 'A,B');
  assert.equal(local.tasks.length, 1);
  const replacement = merge(local, incoming, 'replace');
  assert.equal(replacement.tasks[0].title, 'other');
  assert.equal(replacement.budget, undefined);
  assert.equal(replacement.internal, 1);
});
