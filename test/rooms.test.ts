import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { AcademicCacheStore } from '../src/core/config.js';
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
function fixture(
  responses: (string | number)[],
  data: AcademicCacheStore = { v: 1 },
  borrow: (string | number)[] = []
) {
  const borrowCalls: URLSearchParams[] = [];
  const calls: { url: string; body: URLSearchParams }[] = [];
  let owner = 'demo';
  const http = new SafeHttpClient({
    fetchImpl: async (url, init) => {
      if (String(url).endsWith('/classroom/apply/student-activity!search.action')) {
        borrowCalls.push(new URLSearchParams(String(init?.body ?? '')));
        const loan = borrow.shift() ?? 403;
        return typeof loan === 'number' ? new Response('', { status: loan }) : new Response(loan);
      }
      calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? '')) });
      const next = responses.shift();
      assert.notEqual(next, undefined, 'unexpected request');
      return typeof next === 'number' ? new Response('error', { status: next }) : new Response(next);
    },
  });
  const auth = {
    http,
    store: { loadAcademicCache: () => data },
    getPrincipal: () => owner,
    isSubsystemRecentlyReady: () => true,
  } as unknown as UestcAuth;
  const eams = new EamsService(auth, new SubsystemManager(auth));
  return {
    eams,
    calls,
    borrowCalls,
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

it('stops on a denied or incomplete page and never silently drops a building filter', async () => {
  for (const status of [403, 202]) {
    const { eams, calls } = fixture([menu, page([lesson], 1, 1, 2), status]);
    await assert.rejects(
      eams.queryFreeClassrooms({ date, campusId: '2' }),
      (e) => e instanceof AppError && e.kind === (status === 403 ? 'security' : 'service')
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

const allDay = page([
  row('星期一 1-2 [1]', '品学楼A101'),
  row('星期一 1-2 [1]', '品学楼A102'),
  row('星期一 1-2 [1]', '立人楼B202'),
]);
const loanRow = (
  room: string,
  status = '审核通过',
  date = '2026年09月07~2026年09月07',
  time = '第[2]周 星期一 3-4'
) =>
  '<tr><td>不应显示的借用说明</td><td>' +
  time +
  '</td><td>' +
  room +
  '</td><td>' +
  date +
  '</td><td>审核通过</td><td>' +
  status +
  '</td></tr>';
const loans = (rows: string[], n = 1, size = rows.length, total = rows.length) =>
  '<table><tr>' +
  '<th></th>'.repeat(6) +
  '</tr><tr><th>借用说明</th><th>借用时间</th><th>使用教室</th><th>借用日期</th><th>院系审核</th><th>教务处审核</th></tr>' +
  rows.join('') +
  '</table><script>grid.pageInfo(' +
  [n, size, total].join(',') +
  ')</script>';
const exam = {
  courseName: '示例',
  examType: 1,
  examTypeName: '期末',
  date: '2026年9月7日',
  timeRange: '第2周 星期一 10:20–12:20',
  address: '清水河校区 品学楼Ａ-101',
  seat: '1',
  status: '正常',
};
const exams = { semesterId: '7', examType: 'all', exams: [exam], syncedAt: 1 };
const cache = { v: 1 as const, principal: 'demo', exams };

it('removes only overlapping exam rooms and approved loans and labels other periods without disclosing details', async () => {
  const { eams, borrowCalls } = fixture([menu, allDay], cache, [
    loans([
      loanRow('立人楼B202'),
      loanRow('品学楼A102', '未通过'),
      loanRow('品学楼A102', '审核通过', '2026年9月14'),
      loanRow('品学楼A102', '待审核'),
    ]),
  ]);
  const [during, later] = await Promise.all(
    ['2-3', '5'].map((sections) => eams.queryFreeClassrooms({ date, sections }))
  );
  assert.deepEqual(
    during!.classrooms.map((r) => r.教室名称),
    ['品学楼A102']
  );
  assert.match(during!.note!, /额外排除 2 间/);
  assert.equal(borrowCalls.length, 1);
  assert.equal(later!.classrooms.length, 3);
  assert.equal(later!.classrooms.find((r) => r.教室名称 === '品学楼A101')?.考试节次, '3,4');
  assert.equal(later!.classrooms.find((r) => r.教室名称 === '立人楼B202')?.借用节次, '3,4');
  assert.doesNotMatch(JSON.stringify(later), /借用说明|座位|示例/);
});

it('does not carry exams or loans across accounts, and uses newer per-type cancellations', async () => {
  const { eams, switchAccount, borrowCalls } = fixture([menu, allDay, menu, allDay], cache, [
    loans([loanRow('立人楼B202')]),
    403,
  ]);
  const options = { date, sections: '3-4' };
  assert.equal((await eams.queryFreeClassrooms(options)).classrooms.length, 1);
  switchAccount();
  const other = await eams.queryFreeClassrooms(options);
  assert.equal(other.classrooms.length, 3);
  assert.match(other.note!, /未同步个人考表.*借用未完全核实/);
  assert.equal(borrowCalls.length, 2);
  const latest = fixture([menu, allDay], {
    ...cache,
    papers: [
      { ...exams, examType: '1', syncedAt: 2, exams: [{ ...exam, status: '已取消' }] },
      { ...exams, semesterId: '9', syncedAt: 3 },
    ],
  });
  assert.equal((await latest.eams.queryFreeClassrooms(options)).classrooms.length, 3);
});

it('honors partial overlaps and ignores exams ending exactly at the beginning of a period', async () => {
  const { eams } = fixture([menu, allDay], {
    ...cache,
    exams: {
      ...exams,
      exams: [
        { ...exam, timeRange: '09:30-10:20' },
        { ...exam, address: '品学楼A102', timeRange: '10:19-10:21' },
        { ...exam, address: '立人楼B202', timeRange: '11:05-12:00' },
      ],
    },
  });
  const r = await eams.queryFreeClassrooms({ date, sections: '3' });
  assert.deepEqual(r.classrooms.map((r) => r.教室名称).sort(), ['品学楼A101', '立人楼B202'].sort());
});

it('keeps confirmed approved rooms excluded after a partial or denied second page and makes no writes', async () => {
  const { eams, borrowCalls } = fixture([menu, allDay], cache, [loans([loanRow('立人楼B202')], 1, 1, 2), 403]);
  const r = await eams.queryFreeClassrooms({ date, sections: '3' });
  assert.match(r.note!, /借用未完全核实/);
  assert.deepEqual(
    r.classrooms.map((r) => r.教室名称),
    ['品学楼A102']
  );
  assert.equal(borrowCalls.length, 2);
  assert.deepEqual(
    borrowCalls.map((b) => Object.fromEntries(b)),
    [
      { pageNo: '1', pageSize: '100' },
      { pageNo: '2', pageSize: '100' },
    ]
  );
});

it('avoids only published exam areas and windows, including the prior viewing slot', async () => {
  const locations = ['品学楼A101', '品学楼A401', '品学楼B403', '品学楼C101', '第二教学楼110', '第二教学楼210'];
  for (const [day, weekday, unit, other] of [
    ['2026-12-18', '五', '7', '6'],
    ['2026-12-19', '六', '1', '9'],
    ['2026-12-20', '日', '5', '8'],
  ] as const) {
    const { eams } = fixture([menu, page(locations.map((room) => row('星期' + weekday + ' 1-2 [1]', room)))]);
    const r = await eams.queryFreeClassrooms({ date: day, sections: unit });
    assert.deepEqual(r.classrooms.map((r) => r.教室名称).sort(), [locations[1], locations[3], locations[5]].sort());
    assert.ok(r.examNotice?.url.startsWith('https://yz.uestc.edu.cn/'));
    const after = await eams.queryFreeClassrooms({ date: day, sections: other });
    assert.equal(after.classrooms.length, 6);
    assert.ok(after.classrooms.find((r) => r.教室名称 === locations[0])?.考区节次?.includes(unit));
  }
});

it('also applies known exam conflicts to an explicit building result', async () => {
  const { eams } = fixture(
    ['<table><tr><th>教室名称</th></tr><tr><td>品学楼A101</td></tr><tr><td>品学楼A102</td></tr></table>'],
    cache
  );
  assert.deepEqual((await eams.queryFreeClassrooms({ date, sections: '4', buildingId: '2' })).classrooms, [
    { 教室名称: '品学楼A102' },
  ]);
});
