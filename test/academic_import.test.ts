import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { it } from 'node:test';
import { SubsystemManager } from '../src/auth/subsystem.js';
import type { AcademicCacheStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { SafeHttpClient } from '../src/core/http.js';
import { toWebVpnUrl } from '../src/core/webvpn.js';
import { currentAcademic } from '../src/modules/terms.js';
import { exportAcademicSnapshot } from '../src/ui/academicSnapshot.js';
import { importAcademic } from '../src/ui/academicImport.js';
import { startUiServer, type UiServerDeps } from '../src/ui/server.js';

const login = 'https://eams.uestc.edu.cn/eams/login.action';
const notice = (href: string) =>
  '<p>当前用户存在重复登录的情况，已将之前的登录踢出</p>请 <a href="' + href + '">点击此处</a> 继续';

function sso(vpn: boolean, link: string, next: Response) {
  const calls: string[] = [];
  const ready: string[] = [];
  const http = new SafeHttpClient({
    useWebVpn: vpn,
    fetchImpl: async (url) => {
      calls.push(String(url));
      if (calls.length === 1) return new Response(null, { status: 302, headers: { location: login } });
      if (calls.length === 2) return new Response(notice(link));
      return next;
    },
  });
  const auth = {
    http,
    cookies: { hasCookie: () => true },
    isSubsystemRecentlyReady: (key: string) => key === 'webvpn',
    markSubsystemReady: (key: string) => ready.push(key),
    persist: () => {},
  } as unknown as UiServerDeps['auth'];
  return { manager: new SubsystemManager(auth), calls, ready };
}

it('completes the EAMS duplicate login notice once, always over HTTPS on the selected route', async () => {
  for (const vpn of [true, false]) {
    const legacy = login.replace('https:', 'http:');
    const test = sso(vpn, vpn ? toWebVpnUrl(legacy) : legacy, new Response('教务主页'));
    await Promise.all([test.manager.ensureReady('eams'), test.manager.ensureReady('eams')]);
    assert.deepEqual(test.ready, [vpn ? 'eams:webvpn' : 'eams']);
    assert.equal(test.calls.length, 3);
    assert.equal(test.calls[2], vpn ? toWebVpnUrl(login) : login);
  }
});

it('rejects untrusted continuations, repeated login notices and gateway responses without marking ready', async () => {
  for (const href of [
    'https://example.org/eams/login.action',
    login + '?next=elsewhere',
    login.replace('login', 'logout'),
  ]) {
    const test = sso(false, href, new Response('unexpected'));
    await assert.rejects(test.manager.ensureReady('eams'), (e) => e instanceof AppError && e.kind === 'security');
    assert.equal(test.calls.length, 2);
    assert.deepEqual(test.ready, []);
  }
  for (const [next, kind] of [
    [new Response('请完成验证', { status: 202 }), 'captcha'],
    [new Response('pending', { status: 202 }), 'service'],
    [new Response(notice(login)), 'service'],
    [new Response('', { status: 403 }), 'security'],
  ] as const) {
    const test = sso(false, login, next);
    await assert.rejects(test.manager.ensureReady('eams'), (e) => e instanceof AppError && e.kind === kind);
    assert.equal(test.calls.length, 3);
    assert.deepEqual(test.ready, []);
  }
});

const owner = 'uestc-campus-v1-' + createHash('sha256').update('fixture').digest('base64');
const html = '<td id="TD12_0" rowspan="2" title="教师 课程(A01); (连1-3, 示例教室)">';
const exam =
  '<table><tr><th>课程代码</th><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考试地点</th><th>座位号</th><th>状态</th></tr>' +
  '<tr><td>B01</td><td>课程乙</td><td>2026-12-12</td><td>09:00-11:00</td><td>教室</td><td>8</td><td>正常</td></tr></table>';
function local() {
  let cache: AcademicCacheStore = {
    v: 1,
    principal: 'fixture',
    schedule: { semesterId: '123', semesterLabel: '2026-2027-1', syncedAt: 10, courses: [] },
  };
  const deps = {
    auth: {
      getPrincipal: () => 'fixture',
      getState: () => ({}),
      getCachedSemesters: () => undefined,
      store: {
        loadAcademicCache: () => cache,
        saveAcademicCache: (data: AcademicCacheStore) => {
          cache = data;
        },
      },
    },
    life: {
      getCalendar: () => ({
        currentTerm: { academicYear: '2026-2027', semester: '第1学期', startDate: '2026-08-31', totalWeeks: 20 },
      }),
    },
  } as unknown as UiServerDeps;
  const run = (kind: string, source: string, confirm?: string, user = owner) =>
    importAcademic(deps, Buffer.from(JSON.stringify({ owner: user, html: source, kind, confirm })));
  return { run, deps, current: () => cache };
}

function pairFixture() {
  const { run, current } = local();
  run('schedule', html, run('schedule', html).preview);
  run('1', exam, run('1', exam).preview);
  const source = current();
  source.exams!.examType = 'all';
  source.schedule!.syncedAt = 1000;
  source.exams!.syncedAt = 2000;
  source.academicSync = { route: 'direct', enabled: true };
  return source;
}

it('imports an encrypted schedule and exams together only after preview, keeping original dates and destination settings', () => {
  const source = pairFixture();
  const { deps, current } = local();
  const dest = current();
  dest.academicSync = { route: 'webvpn', enabled: false };
  const snapshot = exportAcademicSnapshot(source);
  assert.doesNotMatch(snapshot.file, /fixture|示例教室|课程乙/);
  const submit = (confirm?: string) =>
    importAcademic(deps, Buffer.from(JSON.stringify({ kind: 'snapshot', owner, ...snapshot, confirm })));
  const preview = submit();
  assert.equal(preview.rows?.length, 2);
  assert.equal(preview.previous, 0);
  assert.equal(current(), dest);
  dest.academicSync.enabled = true;
  assert.throws(() => submit(preview.preview), /变动/);
  assert.equal(current(), dest);
  assert.equal(submit(submit().preview).saved, true);
  assert.deepEqual(current().schedule, source.schedule);
  assert.deepEqual(current().exams, source.exams);
  assert.deepEqual(current().academicSync, dest.academicSync);
  assert.ok(!JSON.stringify(current()).includes(snapshot.code));
});

it('rejects wrong codes, other accounts or terms, invalid rows and outdated backups without writing either table', () => {
  const source = pairFixture();
  const { deps, current } = local();
  const dest = current();
  const submit = (pair: { file: string; code: string }) =>
    importAcademic(deps, Buffer.from(JSON.stringify({ kind: 'snapshot', owner, ...pair })));
  const pack = exportAcademicSnapshot(source);
  assert.throws(() => submit({ ...pack, code: 'not-a-code' }), /导入码/);
  assert.throws(() => submit({ ...pack, file: pack.file.slice(1) }), /无法打开/);
  assert.throws(() => submit({ ...pack, code: exportAcademicSnapshot(source).code }), /无法打开/);
  assert.throws(() => submit(exportAcademicSnapshot({ ...source, principal: 'different' })), /账号/);
  const schedule = source.schedule!;
  assert.throws(() => submit(exportAcademicSnapshot({ ...source, schedule: {
    ...schedule, semesterLabel: '2026-2027-2',
  } })), /学期/);
  const exams = source.exams!;
  assert.throws(() => exportAcademicSnapshot({ ...source, exams: { ...exams, examType: '1' } }), /完整/);
  assert.throws(() => exportAcademicSnapshot({ ...source, exams: { ...exams, exams: [] } }), /完整/);
  exams.exams[0]!.date = '2024-01-01';
  assert.throws(() => submit(exportAcademicSnapshot(source)), /未写入/);
  dest.schedule!.syncedAt = schedule.syncedAt + 1;
  assert.throws(() => submit(pack), /更新记录/);
  assert.equal(current(), dest);
  assert.equal(current().exams, undefined);
});

it('preserves disjoint weeks from the rendered timetable on a phone', () => {
  const { run, current } = local();
  const input = html.replace('连1-3, 示例教室', '连1-3,6-9周，示例教室');
  const preview = run('schedule', input);
  run('schedule', input, preview.preview);
  const course = current().schedule?.courses[0];
  assert.deepEqual(course?.weeks, [1, 2, 3, 6, 7, 8, 9]);
  assert.equal(course?.room, '示例教室');
});

it('previews and commits table rows only, binding confirmation to account, term, input and prior cache', () => {
  const { run, current } = local();
  const before = current();
  const source = html + '<script>throw new Error("unsafe")</script>';
  const preview = run('schedule', source);
  assert.equal(preview.rows?.length, 1);
  assert.equal(current(), before);
  assert.throws(() => run('schedule', source, preview.preview, 'other'), /账号/);
  assert.throws(() => run('schedule', html, preview.preview), /变动/);
  assert.throws(() => run('schedule', '<html>login</html>'), /节次/);
  assert.throws(() => run('1', exam.replace('2026-12', '2025-12')), /学期/);
  assert.throws(() => run('1', html), /完整表格/);
  assert.equal(current(), before);
  run('schedule', source, preview.preview);
  assert.equal(current().schedule?.imported, true);
  assert.equal(current().schedule?.courses[0]?.slots[0]?.endSection, 2);
  assert.ok(!JSON.stringify(current()).includes('unsafe'));
  assert.throws(() => run('schedule', source, preview.preview), /变动/);
  current().principal = 'other';
  assert.throws(() => run('1', exam), /账号/);
});

it('keeps other exam types and the schedule when importing a single exam table', () => {
  const { run, current } = local();
  const before = current().schedule;
  run('2', exam, run('2', exam).preview);
  const preview = run('1', exam);
  assert.equal(preview.retained, 1);
  assert.equal(preview.rows?.[0]?.[0], '课程乙');
  run('1', exam, preview.preview);
  assert.equal(current().schedule, before);
  assert.equal(current().exams?.examType, 'all');
  assert.equal(current().exams?.exams.length, 2);
  assert.equal(current().exams?.exams[1]?.courseName, '课程乙');
  assert.equal(current().exams?.exams[1]?.courseCode, 'B01');
  assert.equal(current().exams?.exams[1]?.seat, '8');
  run('1', exam, run('1', exam).preview);
  assert.equal(current().exams?.exams.length, 2);
});

it('allows a first import without a semester query and never displays it as a later term', () => {
  const { run, current } = local();
  delete current().schedule;
  run('1', exam, run('1', exam).preview);
  const term = { academicYear: '2026-2027', semester: '第1学期' };
  assert.equal(currentAcademic(current(), term, [{ id: '123', label: '2026-2027-1' }]).exams?.exams.length, 1);
  assert.equal(currentAcademic(current(), { ...term, semester: '第2学期' }).exams, undefined);
  run('schedule', html, run('schedule', html).preview);
  assert.equal(currentAcademic(current(), term).schedule?.semesterId, '2026-2027-1');
  assert.equal(currentAcademic(current(), { ...term, semester: '第2学期' }).schedule, undefined);
});

it('enforces the dashboard session and origin on imports, never needs a school request', async () => {
  const { deps, current } = local();
  const ui = await startUiServer(deps, { port: 0 });
  try {
    const url = ui.baseUrl + '/api/academic/import';
    const entry = await fetch(ui.launchUrl, { redirect: 'manual' });
    const cookie = entry.headers.get('set-cookie')!.split(';')[0]!;
    const body = JSON.stringify({ kind: 'schedule', owner, html });
    assert.equal((await fetch(url, { method: 'POST', body })).status, 401);
    assert.equal((await fetch(url, { method: 'POST', body, headers: { cookie } })).status, 403);
    const headers = { cookie, origin: ui.baseUrl, 'x-uestc-ui': '1' };
    const preview = await fetch(url, { method: 'POST', body, headers });
    assert.equal(preview.status, 200);
    assert.equal(current().schedule?.syncedAt, 10);
    const result = (await preview.json()) as { data: { preview: string } };
    const commit = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ kind: 'schedule', owner, html, confirm: result.data.preview }),
    });
    assert.equal(commit.status, 200);
    assert.equal(current().schedule?.imported, true);
  } finally {
    await ui.close();
  }
});
