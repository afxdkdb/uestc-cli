import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { it } from 'node:test';
import type { AcademicCacheStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { createAcademicAccess } from '../src/ui/academicAccess.js';
import { createSchoolSync } from '../src/ui/schoolSync.js';
import { createAcademicSync } from '../src/ui/academicSync.js';
import { startUiServer, type UiServerDeps } from '../src/ui/server.js';

const owner = 'uestc-campus-v1-' + createHash('sha256').update('fixture').digest('base64');
const label = '2026-2027-1';
const interval = 6 * 3600000;
function setup() {
  const state = { account: 'fixture', busy: false, expired: false, problem: '', reads: 0, writes: 0 };
  let cache: AcademicCacheStore = { v: 1, principal: state.account, calendar: [] };
  const service = {
    getSchedule: async (options: Record<string, unknown>) => {
      state.reads++;
      assert.deepEqual(options, { refresh: true, preview: true, requireResults: true, semesterId: label });
      if (state.problem === 'captcha') throw new AppError('captcha', '202', {details:{status:202}});
      if (state.problem === 'vpn') throw new AppError('unauthenticated', '302', {details:{authScope:'webvpn',status:302}});
      if (state.problem === 'pending') throw new AppError('service', '202', {details:{status:202}});
      return { semesterId: '42', fromCache: false, courses: [{ courseName: state.problem === 'newCourse' ? 'updated' : 'example' }] };
    },
    getExams: async (options: Record<string, unknown>) => {
      state.reads++;
      assert.deepEqual(options, {
        refresh: true,
        preview: true,
        requireResults: true,
        semesterId: '42',
        examType: 'all',
      });
      if (state.problem === 'pendingExam') throw new AppError('service', '202', {details:{status:202}});
      if (state.problem === 'account') state.account = 'another';
      if (state.problem === 'edit') delete cache.calendar;
      if (state.problem === 'service') throw new AppError('service', 'unavailable');
      return {
        semesterId: state.problem === 'term' ? '1' : '42',
        fromCache: state.problem === 'cache',
        exams: ['empty','newCourse'].includes(state.problem) ? [] : [{ courseName: 'example' }],
      };
    },
  };
  const deps = {
    auth: {
      getPrincipal: () => state.account,
      getState: () => ({}),
      http: {
        useWebVpn: false,
        clone: () => ({ get: async () => ({ status: 200, url: 'https://example.org/home' }) }),
      },
      authBase: 'https://example.org/authserver',
      personCenterUrl: 'https://example.org/home',
      cookies: { hasCookie: () => !state.expired, serialize: () => [] },
      getCachedSemesters: () => ({ items: [{ id: '42', label }] }),
      store: {
        loadAcademicCache: () => structuredClone(cache),
        saveAcademicCache: (c: AcademicCacheStore) => {
          cache = c;
          state.writes++;
        },
      },
    },
    life: { getCalendar: () => ({ currentTerm: { academicYear: '2026-2027', semester: '第1学期', startDate: '2026-09-07', totalWeeks: 20 } }) },
    eams: service,
  } as unknown as UiServerDeps;
  const create = () => {
    const access = createAcademicAccess(deps);
    const app = createAcademicSync(
      { ...deps, academicAccess: access },
      () => !state.busy,
      (b) => (state.busy = b)
    );
    app.restore();
    return app;
  };
  return { state, create, cache: () => cache, deps };
}

it('persists the selected route for this account only and respects explicit startup flags', async () => {
  const { create, deps, state } = setup();
  const app = create();
  assert.throws(() => app.configure('webvpn', true, 'wrong'), /账号/);
  app.configure('webvpn', true, owner);
  assert.equal(create().info().mode, 'webvpn');
  assert.equal(create().info().autoSync, true);
  deps.directEams = true;
  assert.equal(create().info().mode, 'direct');
  deps.directEams = false;
  state.account = 'another';
  const switched = create();
  await switched.check();
  assert.equal(switched.info().mode, 'auto');
  assert.equal(switched.info().autoSync, false);
  assert.equal(state.reads, 0);
});

it('runs a single live pair per six hours, including across restarts, and saves both at once', async () => {
  const { create, state, cache } = setup();
  const app = create();
  await app.check();
  assert.equal(state.reads, 0);
  app.configure('direct', true, owner);
  await Promise.all([app.check(), app.check()]);
  const time = app.info().completedAt;
  assert.ok(time > 0);
  assert.equal(state.reads, 2);
  assert.equal(state.writes, 2);
  assert.equal(cache().schedule?.syncedAt, time);
  assert.equal(cache().exams?.syncedAt, time);
  assert.equal(cache().exams?.examType, 'all');
  assert.equal(cache().schedule?.semesterLabel, label);
  const another = create();
  await another.check(time + interval - 1);
  assert.equal(state.reads, 2);
  await another.check(time + interval);
  assert.equal(state.reads, 4);
  another.configure('direct', false, owner);
  await another.check(time + 2 * interval);
  assert.equal(state.reads, 4);
  assert.equal(create().info().autoSync, false);
});

it('protects both tables on failed, cached, empty, concurrent or cross-account reads and does not replay 202', async () => {
  for (const problem of [
    'empty',
    'service',
    'account',
    'term',
    'cache',
    'edit',
    'captcha',
    'pending',
    'pendingExam',
    'vpn',
    'expired',
    'busy',
    'stopped',
  ]) {
    const { create, state, cache } = setup();
    const app = create();
    app.configure('direct', true, owner);
    await app.check();
    const before = cache(),
      time = app.info().completedAt;
    state.problem = problem;
    if (problem === 'expired') state.expired = true;
    if (problem === 'busy') state.busy = true;
    if (problem === 'stopped') app.stop();
    await app.check(time + interval);
    await app.check(time + interval + 60000);
    assert.equal(state.writes, 2, problem);
    assert.deepEqual(cache().exams, before.exams, problem);
    assert.deepEqual(cache().schedule, before.schedule, problem);
    if (problem === 'captcha') {
      assert.equal(state.reads, 3);
      assert.match(app.info().message, /安全验证/);
      assert.equal(app.info().http202, 'verification');
    }
    if (problem === 'vpn') {
      assert.equal(state.reads, 3);
      assert.match(app.info().message, /WebVPN/);
      assert.doesNotMatch(app.info().message, /重新登录/);
    }
    if (problem.startsWith('pending')) {
      assert.equal(state.reads, problem === 'pending' ? 3 : 4);
      assert.match(app.info().message, /HTTP 202/);
      assert.doesNotMatch(app.info().message, /验证/);
      assert.equal(app.info().http202, 'incomplete');
      state.problem = '';
      await app.check(time + 2 * interval);
      assert.equal(state.writes, 3);
      assert.equal(app.info().http202, undefined);
      assert.equal(app.info().message, '');
    }
    if (problem === 'expired') assert.match(app.info().message, /重新登录/);
    if (['expired', 'stopped', 'busy'].includes(problem)) assert.equal(state.reads, 2);
  }
});

it('saves the authenticated dashboard preference and reloads it in another server', async () => {
  const { deps } = setup();
  for (const first of [true, false]) {
    const ui = await startUiServer(deps, { port: 0 });
    try {
      const url = ui.baseUrl + '/api/academic/route';
      const entry = await fetch(ui.launchUrl, { redirect: 'manual' });
      const cookie = entry.headers.get('set-cookie')!.split(';')[0]!;
      const headers = { cookie, origin: ui.baseUrl, 'x-uestc-ui': '1' };
      if (first) {
        const change = (identity: string) =>
          fetch(url + '?mode=webvpn', {
            method: 'POST',
            headers,
            body: JSON.stringify({ autoSync: true, owner: identity }),
          });
        assert.equal((await change('wrong')).status, 400);
        assert.equal((await change(owner)).status, 200);
      }
      const result = (await (await fetch(url, { headers })).json()) as {
        data: { autoSync: boolean; mode: string };
      };
      assert.equal(result.data.mode, 'webvpn');
      assert.equal(result.data.autoSync, true);
    } finally {
      await ui.close();
    }
  }
});

it('keeps the last exam while saving a changed schedule and retries an offline preflight', async () => {
  const { create, state, cache, deps } = setup();
  const app = create();
  app.configure('direct', true, owner);
  const original = deps.auth.http.clone;
  deps.auth.http.clone = () => { throw new TypeError('offline'); };
  const at = Date.now();
  await app.check(at);
  assert.equal(app.info().nextAt, at + 120000);
  app.reconnect('other', at + 5000);
  assert.equal(app.info().nextAt, at + 120000);
  app.reconnect(owner, at + 5000);
  assert.equal(app.info().nextAt, at + 30000);
  deps.auth.http.clone = original;
  await app.check(at + 30000);
  const scheduled = app.info().nextAt;
  app.reconnect(owner, at + 61000);
  assert.equal(app.info().nextAt, scheduled);
  const last = cache().exams;
  assert.ok(last);
  state.problem = 'newCourse';
  await app.check(app.info().nextAt);
  assert.deepEqual(cache().exams, last);
  assert.equal(cache().schedule?.courses[0]?.courseName, 'updated');
  assert.match(app.info().message, /考表未取得/);
});

const pair = {
  student: owner.slice('uestc-campus-v1-'.length), label, semesterId: '42',
  schedule: 'activity = new TaskActivity("1","教师","100","示例课(A01)","2","教室","01110"); index = 0 * unitCount + 0;',
  exams: [
    '<table><tr><th>课程代码</th><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考试地点</th><th>座位号</th><th>状态</th></tr>' +
    '<tr><td>B01</td><td>课程乙</td><td>2026-12-12</td><td>09:00-11:00</td><td>教室</td><td>8</td><td>正常</td></tr></table>',
    null, null, null,
  ],
};
function phoneSetup() {
  const fixture = setup();
  const web = createSchoolSync(fixture.deps);
  const begin = (interactive = true) =>
    web.request(Buffer.from(JSON.stringify({ action: 'begin', owner, interactive }))).id;
  const complete = (id: string | undefined, result: unknown = pair) =>
    web.request(Buffer.from(JSON.stringify({ action: 'complete', owner, id, result })));
  return { ...fixture, begin, complete, cancel: web.cancel };
}

it('Android school sync needs one opt-in, persists, skips independent polling and respects opt-out', async () => {
  const { begin, complete, create, cache, state } = phoneSetup();
  assert.throws(() => begin(false), /启用/);
  const id = begin();
  assert.deepEqual(complete(id), { saved: true, courses: 1, exams: 1, retained: 0 });
  assert.throws(() => complete(id), /失效/);
  const app = create();
  assert.equal(app.info().schoolWeb, true);
  await app.check(Date.now() + interval);
  assert.equal(state.reads, 0);
  const next = { ...pair, schedule: pair.schedule.replace('示例课', '新课'), exams: [null, null, null, null] };
  assert.equal(complete(begin(false), next).retained, 1);
  assert.equal(cache().schedule?.courses[0]?.courseName, '新课');
  assert.equal(cache().exams?.exams[0]?.courseName, '课程乙');
  assert.equal(state.writes, 2);
  app.configure('direct', false, owner);
  assert.throws(() => begin(false), /启用/);
  assert.equal(create().info().autoSync, false);
});

it('Android school sync rejects incomplete data, changes of account, term or cache and cancelled jobs', () => {
  const { begin, complete, cancel, cache, state } = phoneSetup();
  complete(begin());
  const original = structuredClone(cache());
  for (const patch of [
    { student: 'other' }, { label: '2026-2027-2' }, { semesterId: '123' }, { schedule: 'HTTP 202' },
    { schedule: pair.schedule + 'activity = new TaskActivity();' }, { exams: pair.exams.slice(1) },
    { exams: [pair.exams[0], '<form>安全验证</form>', null, null] },
  ]) {
    assert.throws(() => complete(begin(false), { ...pair, ...patch }), AppError);
    assert.deepEqual(cache(), original);
  }
  const cancelled = begin();
  cancel();
  assert.throws(() => complete(cancelled), /失效/);
  const changed = begin();
  delete cache().calendar;
  assert.throws(() => complete(changed), /变化/);
  const switched = begin();
  state.account = 'switched';
  assert.throws(() => complete(switched), /账号/);
  assert.equal(state.writes, 1);
});

it('exposes school sync only to an authenticated Android dashboard with a matching account', async () => {
  for (const android of [false, true]) {
    const { deps } = setup();
    const ui = await startUiServer(deps, { port: 0, android });
    try {
      const entry = await fetch(ui.launchUrl, { redirect: 'manual' });
      const cookie = entry.headers.get('set-cookie')!.split(';')[0]!;
      const post = (session: string, account: string) => fetch(ui.baseUrl + '/api/academic/school', {
        method: 'POST', headers: { cookie: session, origin: ui.baseUrl, 'x-uestc-ui': '1' },
        body: JSON.stringify({ action: 'begin', owner: account, interactive: true }),
      });
      assert.equal((await post('', owner)).status, 401);
      assert.equal((await post(cookie, 'wrong')).status, android ? 400 : 404);
      assert.equal((await post(cookie, owner)).status, android ? 200 : 404);
    } finally {
      await ui.close();
    }
  }
});
