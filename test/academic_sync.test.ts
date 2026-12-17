import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { it } from 'node:test';
import type { AcademicCacheStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { createAcademicAccess } from '../src/ui/academicAccess.js';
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
      if (state.problem === 'captcha') throw new AppError('captcha', '202');
      return { semesterId: '42', fromCache: false, courses: [{ courseName: 'example' }] };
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
      if (state.problem === 'account') state.account = 'another';
      if (state.problem === 'edit') delete cache.calendar;
      if (state.problem === 'service') throw new AppError('service', 'unavailable');
      return {
        semesterId: state.problem === 'term' ? '1' : '42',
        fromCache: state.problem === 'cache',
        exams: state.problem === 'empty' ? [] : [{ courseName: 'example' }],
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
    life: { getCalendar: () => ({ currentTerm: { academicYear: '2026-2027', semester: '第1学期' } }) },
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
    }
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
