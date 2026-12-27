import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { deskCore } from '../src/ui/deskCore.js';
import { examWatch } from '../src/ui/examWatch.js';
import { finance } from '../src/ui/finance.js';
import { noticeExtras } from '../src/ui/noticeExtras.js';
import { studyPlanner } from '../src/ui/studyPlanner.js';
import { planner } from '../src/ui/planner.js';
import * as examData from '../src/modules/examData.js';
import { examViews } from '../src/ui/examViews.js';
import { EamsService } from '../src/modules/eams.js';
import { trayPayload } from '../src/ui/tray.js';

const nowDay = '2026-12-16';
function section(code: string, start: string, end: string) {
  const i = code.indexOf(start),
    j = code.indexOf(end, i + 1);
  assert.ok(i >= 0 && j > i);
  return code.slice(i, j);
}
function evaluate(expression: string, data: Record<string, unknown> = {}) {
  // Execute the same embedded client functions the browser receives, with a fixed Beijing clock.
  const sandbox = { __uestcClient: examData, nowDay, panels: {}, prefs: {}, state: {}, index: [], ...data };
  const libs = [
    section(deskCore, 'const two =', 'const fmt ='),
    section(examViews, 'function examDate', 'const examFilter'),
    section(noticeExtras, 'function detectDates', 'const orderNews'),
    section(planner, 'const when =', 'const periodStart'),
    examWatch,
    studyPlanner,
    finance,
  ];
  return runInNewContext(
    [...libs, "Date.now=()=>Date.parse(nowDay+'T08:00:00+08:00');", expression].join('\n'),
    sandbox
  );
}

it('recognizes explicit and implied next year deadlines, preserving explicit years', () => {
  const detect = evaluate('detectDates');
  for (const s of ['次年', '明年', '翌年', '']) {
    const [t] = detect('请于' + s + '1月5日17:00前报名', nowDay);
    assert.equal(t.date, '2027-01-05');
    assert.equal(t.from, '17:00');
    assert.ok(t.guess);
  }
  assert.equal(detect('截止日期 2026年1月5日', nowDay)[0].date, '2026-01-05');
  assert.equal(detect('截止日期 今年1月5日', nowDay)[0].date, '2026-01-05');
  assert.equal(detect('截止日期 2月30日', nowDay).length, 0);
});
it('replaces explicitly superseded notice deadlines without folding unrelated dates',()=>{
  const detect=evaluate('detectDates');
  const changed=detect('原截止日期为2026年12月20日17:00，现延期至2026年12月26日18:00',nowDay);
  assert.equal(changed.length,1);
  assert.equal(changed[0].type,'截止');
  assert.equal(changed[0].date,'2026-12-26');
  assert.equal(changed[0].from,'18:00');
  assert.equal(detect('报名截止12月20日。材料提交截止12月26日',nowDay).length,2);
});
it('apportions irregular power samples across midnight without classifying steady usage as a spike', () => {
  const energy = evaluate('energyUsage');
  const samples = [0, 6, 30, 54, 78, 101].map((h) => ({
    ts: Date.parse('2026-12-01T18:00:00+08:00') + h * 3600000,
    remainingEnergy: 200 - h,
    remainingMoney: 200 - h,
    roomName: 'test',
  }));
  const { bars, spike, avg } = energy(samples);
  assert.equal(JSON.stringify(bars.map((r: number[]) => r[1])), '[6,24,24,24,23]');
  assert.equal(spike, false);
  assert.equal(avg, 24);
  samples[5]!.remainingEnergy = 31;
  assert.equal(energy(samples).spike, true);
  assert.equal(energy([samples[0], samples[3]]).bars.length, 0);
});
it('migrates progress across exam rescheduling but separates semesters and repeated papers', () => {
  const paper = {
    courseName: '示例课',
    courseCode: 'CS',
    examTypeName: '期末',
    day: '2026-12-18',
    start: '10:00',
    end: '12:00',
    seat: '3',
    address: 'A',
  };
  const later = { ...paper, day: '2027-01-04', seat: '4', address: 'B' };
  const state = {
    brief: { term: { startDate: '2026-08-31', totalWeeks: 20 } },
    exams: [later],
    examScope: { term: '5' },
  };
  const task = { exam: 'CS|示例课|期末|2026-12-18|10:00', done: true };
  const lib = evaluate('({examDiff,examKey,bindReviews})', {
    state,
    prefs: { tasks: [task] },
    save: () => {},
    toExam: (r: unknown) => r,
  });
  lib.bindReviews();
  assert.equal(task.exam, lib.examKey(later));
  assert.ok(task.done);
  assert.equal(lib.examKey(paper), lib.examKey(later));
  assert.equal(lib.examDiff([paper], [later]).length, 3);
  assert.notEqual(lib.examKey(paper, [paper, later]), lib.examKey(later, [paper, later]));
  state.examScope.term = '6';
  assert.notEqual(task.exam, lib.examKey(later));
});
it('schedules only open periods before departure, leaving breaks and occupied slots intact', () => {
  const index = [
    { date: nowDay, from: '08:00', to: '10:00' },
    { date: nowDay, from: '09:30', to: '11:00' },
    { date: nowDay, from: '14:00', to: '15:15' },
  ];
  const lib = evaluate('({studyBlocks,chooseSessions})', { index });
  const blocks = lib.studyBlocks({ day: nowDay, start: '17:00' });
  const slots = lib.chooseSessions(blocks, 45, 5);
  assert.equal(slots.length, 2);
  assert.equal(slots[0].from, '11:00');
  assert.equal(slots[1].from, '15:15');
  assert.ok(slots[1].to <= '16:30');
  assert.equal(lib.studyBlocks({ day: nowDay, start: '10:00' }).length, 0);
});
it('reads exam changes without writing and protects the cache if confirmation returns no rows', async () => {
  const body =
    '<table><tr><th>编号</th><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考试地点</th><th>座位</th><th>状态</th></tr><tr><td>CS</td><td>示例课</td><td>2027-01-02</td><td>10:00-12:00</td><td>A</td><td>4</td><td>正常</td></tr></table>';
  let html = body,
    writes = 0;
  const auth = {
    getPrincipal: () => 'example',
    store: {
      loadAcademicCache: () => ({ v: 1 }),
      saveAcademicCache: () => {
        writes++;
      },
    },
    http: {
      get: async () => ({ body: html, status: 200, url: 'https://example.org/tests', headers: new Headers() }),
    },
  };
  const subsystem = { withReadRetry: (_key: string, execute: () => Promise<unknown>) => execute() };
  type Init = ConstructorParameters<typeof EamsService>;
  const service = new EamsService(auth as unknown as Init[0], subsystem as unknown as Init[1]);
  const args = { semesterId: '23', refresh: true };
  const preview = await service.getExams({ ...args, preview: true });
  assert.equal(preview.exams[0]?.seat, '4');
  assert.equal(writes, 0);
  html = '<table></table>';
  await assert.rejects(service.getExams({ ...args, requireResults: true }), /已保留/);
  assert.equal(writes, 0);
  html = body;
  await service.getExams({ ...args, requireResults: true });
  assert.equal(writes, 1);
});

it('accepts distinct opaque reminder ids, rejects malformed ids or backwards end times', () => {
  const base = ['考试', 1893456000000, '模拟', 60];
  const payload = (id: string, end: number) =>
    Buffer.from(
      JSON.stringify({
        owner: 'mock',
        balance: '',
        quiet: ['21:00', '08:00'],
        persist: true,
        health: 'active',
        events: [[...base, id, end]],
      })
    );
  const id = 'a'.repeat(16);
  const row = trayPayload(payload(id, 1893456120000), 'mock');
  assert.equal(row.events[0]?.[4], id);
  assert.equal(row.persist, true);
  assert.throws(() => trayPayload(payload('bad', 1893456120000), 'mock'));
  assert.throws(() => trayPayload(payload(id, 0), 'mock'));
});
