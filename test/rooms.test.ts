import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { AppError } from '../src/core/errors.js';
import { SafeHttpClient } from '../src/core/http.js';
import { EamsService } from '../src/modules/eams.js';

const date = '2026-09-07'; // Monday of week 2
const menu =
  '<select name="semester.id"><option value="4" selected>2026-2027学年第2学期</option><option value="7">2026-2027学年第1学期</option></select><select name="lesson.campus.id"><option value="2">清水河校区</option></select>';
const row = (time: string, place: string) =>
  '<tr><td>清水河校区</td><td>' + time + '<br></td><td>' + place + '<br></td></tr>';
const page = (rows: string[], n = 1, size = rows.length, total = size) =>
  '<table><tr><th>校区</th><th>上课时间</th><th>上课地点</th></tr>' +
  rows.join('') +
  '</table><script>grid.pageInfo(' +
  [n, size, total].join(',') +
  ')</script>';
const lesson = row(
  '星期一 1-2 [1-9单,10-14]<br>星期一 5-6 [2-6双]<br>星期二 1-2 [2]',
  '品学楼A101<br>品学楼A101<br>立人楼B202'
);
function fixture(responses: (string | number)[]) {
  const calls: { url: string; body: URLSearchParams }[] = [];
  let owner = 'demo';
  const http = new SafeHttpClient({
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? '')) });
      const next = responses.shift();
      assert.notEqual(next, undefined, 'unexpected request');
      return typeof next === 'number' ? new Response('error', { status: next }) : new Response(next);
    },
  });
  const auth = {
    http,
    store: { loadAcademicCache: () => ({ v: 1 }) },
    getPrincipal: () => owner,
    isSubsystemRecentlyReady: () => true,
  } as unknown as UestcAuth;
  const eams = new EamsService(auth, new SubsystemManager(auth));
  return {
    eams,
    calls,
    switchAccount: () => {
      owner = 'other';
    },
  };
}

it('uses the selected academic week and all pages, matching each location to its own schedule', async () => {
  const { eams, calls, switchAccount } = fixture([
    menu,
    page([lesson, row('星期一 1-2 [1]', '立人楼B202')], 1, 2, 3),
    page([row('星期一 2-4 [1-4双]', '立人楼B202')], 2, 2, 3),
    menu,
    page([lesson]),
  ]);
  const [a, b] = await Promise.all(['1-2', '4-5'].map((sections) => eams.queryFreeClassrooms({ date, sections })));
  assert.equal(calls.length, 3);
  assert.ok(calls[0]?.url.endsWith('/publicSearch.action'));
  assert.ok(calls[1]?.url.endsWith('/publicSearch!search.action'));
  assert.equal(calls[1]?.body.get('lesson.semester.id'), '7');
  assert.equal(calls[1]?.body.get('fake.time.weekday'), '1');
  assert.equal(calls[2]?.body.get('pageNo'), '2');
  assert.deepEqual(a?.classrooms, [
    { 教室名称: '品学楼A101', 校区: '清水河校区', 状态: '未排课', 有课节次: '5,6' },
  ]);
  assert.match(a!.note!, /第 2 周.*现场确认/);
  assert.deepEqual(b?.classrooms, []);
  assert.equal((await eams.queryFreeClassrooms({ date, sections: '12' })).classrooms.length, 2);
  assert.equal(calls.length, 3);
  switchAccount();
  assert.equal((await eams.queryFreeClassrooms({ date })).classrooms.length, 1);
  assert.equal(calls.length, 5);
});

it('excludes virtual locations, conflicting schedules, unknown weeks and misaligned rooms', async () => {
  const { eams } = fixture([
    menu,
    page([
      lesson,
      row('星期一 3-4 [待定]', '品学楼A101'),
      row('星期一 3-4 [1]', '网上虚拟教室'),
      row('星期一 3-4 [2]', '公共实验楼101'),
      row('星期一 7-8 [1]', '立人楼B202'),
      row('星期一 1-1 [2]<br>星期一 2-2 [4]', '立人楼B202'),
    ]),
  ]);
  assert.deepEqual((await eams.queryFreeClassrooms({ date })).classrooms, []);
});

it('discards partial pages and permits a later fresh lookup', async () => {
  const { eams, calls } = fixture([menu, page([lesson], 1, 1, 2), page([lesson], 1, 1, 2), menu, page([lesson])]);
  await assert.rejects(eams.queryFreeClassrooms({ date }), { kind: 'schema_changed' });
  assert.equal((await eams.queryFreeClassrooms({ date })).classrooms.length, 1);
  assert.equal(calls.length, 5);
});

it('stops on a denied or challenged page and never silently drops a building filter', async () => {
  for (const status of [403, 202]) {
    const { eams, calls } = fixture([menu, page([lesson], 1, 1, 2), status]);
    await assert.rejects(
      eams.queryFreeClassrooms({ date, campusId: '2' }),
      (e) => e instanceof AppError && e.kind === (status === 403 ? 'security' : 'captcha')
    );
    assert.equal(calls.length, 3);
    assert.equal(calls[1]?.body.get('lesson.campus.id'), '2');
  }
  const { eams, calls } = fixture([403]);
  await assert.rejects(eams.queryFreeClassrooms({ date, buildingId: '3' }), { kind: 'security' });
  assert.equal(calls[0]?.body.get('classroom.building.id'), '3');
  assert.equal(calls.length, 1);
});

it('refuses invalid sections and missing calendar or semester information', async () => {
  const { eams, calls } = fixture(['<select name="semester.id"></select>']);
  for (const input of [
    { date, sections: '2-1' },
    { date, sections: '13' },
    { date: '2026-08-29' },
    { date, campusId: 'x' },
  ]) {
    await assert.rejects(eams.queryFreeClassrooms(input), { kind: 'input' });
  }
  assert.equal(calls.length, 0);
  await assert.rejects(eams.queryFreeClassrooms({ date }), { kind: 'input' });
  assert.equal(calls.length, 1);
});
