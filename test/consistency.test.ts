import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { EamsService, buildExamIcsEvents, parseEamsExams } from '../src/modules/eams.js';
import * as examData from '../src/modules/examData.js';
import { parseEcardLedger } from '../src/modules/life.js';
import { excludeOccupancy } from '../src/modules/roomOccupancy.js';
import { computeUpcomingExams } from '../src/modules/today.js';
import { examRows } from '../src/ui/academicImport.js';
import { assistantCampus } from '../src/ui/assistantCampus.js';
import { coursePlan } from '../src/ui/coursePlan.js';
import { deskCore } from '../src/ui/deskCore.js';
import { desktopView } from '../src/ui/desktopView.js';
import { examViews } from '../src/ui/examViews.js';
import { importPanel } from '../src/ui/importPanel.js';
import { spending } from '../src/ui/spending.js';
import { study } from '../src/ui/study.js';
import { syncTools } from '../src/ui/syncTools.js';

function part(code: string, from: string, to: string) {
  const start = code.indexOf(from);
  const end = code.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start);
  return code.slice(start, end);
}

function table(headers: string[], ...rows: string[][]) {
  const tr = (cells: string[], tag: string) =>
    '<tr>' + cells.map(s => '<' + tag + '>' + s + '</' + tag + '>').join('') + '</tr>';
  return '<table>' + tr(headers, 'th') + rows.map(r => tr(r, 'td')).join('') + '</table>';
}
const day = '2026-12-24';
const headers = ['课程序号', '课程名称', '考试日期', '考试时间', '考试地点', '座位', '状态'];
const record = ['A101', '示例课', day, '10:20-11:55', '研究院大楼114', '3', '正常'];

it('keeps existing tables on HTTP 200 maintenance, malformed rows and empty categories', async () => {
  const semesterId = '201';
  const old = {
    v: 1, principal: 'demo',
    schedule: { semesterId, courses: [{ courseName: '原课程' }] },
    exams: { semesterId, examType: 'all', exams: [{ examType: 2, courseName: '原考试' }] },
  };
  let saves = 0;
  const maintenance = '<main>服务维护中</main>';
  let exam = maintenance;
  const ok = (body: string) => ({ status: 200, url: 'https://example.org/', headers: new Headers(), body });
  const auth = {
    getPrincipal: () => 'demo',
    getCachedSemesters: () => ({ items: [{ id: semesterId, label: '2026-2027-1' }] }),
    setCachedSemesters() {},
    cookies: { setManual() {} },
    store: { loadAcademicCache: () => old, saveAcademicCache: () => { saves++; } },
    http: {
      get: async (url: string) => ok(url.includes('courseTableForStd') ? '<span>"ids":"888"</span>'
        : url.includes('examType.id=2') ? '<p>暂无考试安排</p>' : exam),
      postForm: async (url: string) => ok(url.includes('dataQuery')
        ? JSON.stringify({ semesters: { terms: [{ id: 201, schoolYear: '2026-2027', name: '1' }] } }) : maintenance),
    },
  };
  type Init = ConstructorParameters<typeof EamsService>;
  const retry = { withReadRetry: (_: string, run: () => unknown) => run() };
  const service = new EamsService(auth as unknown as Init[0], retry as unknown as Init[1]);
  const result = await service.syncAcademicCache(undefined, 'all');
  assert.equal(result.warnings.length, 2);
  assert.ok(result.warnings.every(w => w.includes('已保留')));
  assert.throws(() => parseEamsExams(table(headers, record, ['坏行']), 1, true), /已保留/);
  assert.deepEqual(parseEamsExams('<p>暂无考试安排</p>', 1, true), []);
  assert.throws(() => parseEamsExams(table(headers.slice(0, 3), record.slice(0, 3)), 1, true), /已保留/);
  const legacy = '<table><tr>' + [...record, ''].map(v => '<td>' + v + '</td>').join('') + '</tr></table>';
  assert.equal(parseEamsExams(legacy, 1, true)[0]?.seat, '3');
  exam = table(headers, record);
  await assert.rejects(service.getExams({ semesterId, examType: 'all', refresh: true, requireResults: true }), /已保留/);
  assert.equal(saves, 0);
});

it('reads EAMS 考试安排 in nine-column tables with td headers, including empty categories', () => {
  const labels = ['课程序号', '课程名称', '考试日期', '考试安排', '考试地点', '座位号', '考试情况', '考试类型', '备注'];
  const values = ['A101', '示例课', day, '第17周 星期四(' + day + ') 09:00-11:00', '教室甲', '3', '正常', '期末', ''];
  const page = (...rows: string[][]) => table(labels, ...rows).replaceAll('<th>', '<td>').replaceAll('</th>', '</td>');
  const [exam] = parseEamsExams(page(values), 1, true);
  assert.ok(exam);
  assert.equal(exam.timeRange, '第17周 星期四 09:00-11:00');
  assert.equal(exam.date, day);
  assert.equal(exam.address, '教室甲');
  assert.equal(exam.seat, '3');
  assert.equal(exam.status, '正常');
  const [event] = buildExamIcsEvents([exam]).events;
  assert.equal(event?.startTime, '0900');
  assert.equal(event?.endTime, '1100');
  const fragment = runInNewContext(part(importPanel, 'function tableFragment', 'function openAcademicImport') + ';tableFragment');
  assert.deepEqual(examRows(fragment(page(values), false), 1, '2026-09-07', 20), [exam]);
  for (const type of [2, 3, 4]) assert.deepEqual(parseEamsExams(page(), type, true), []);
  assert.throws(() => parseEamsExams(page(values, ['坏行']), 1, true), /已保留/);
  assert.throws(() => parseEamsExams(page(values).replace('考试安排', '考试安排说明'), 1, true), /已保留/);
  const both = table([...labels, '考试时间'], [...values, '14:00-16:00']);
  assert.equal(parseEamsExams(both, 1, true)[0]?.timeRange, '14:00-16:00');
});

it('reads short and reordered exam tables and interprets imported and cached dates alike', () => {
  const classify = runInNewContext(part(examViews, 'function examDate', 'const examFilter') + ';termExam',
    { __uestcClient: examData });
  for (const date of [day, '2026年12月24日', '2026/12/24', '2026.12.24']) {
    const data = [...record];
    data[2] = date;
    for (const columns of [[0,1,2,3,4,5,6], [0,1,2,3,4,5], [1,3,4,2,6]]) {
      const html = table(columns.map(i => headers[i]!), columns.map(i => data[i]!));
      const [row] = examRows(html, 1, '2026-09-07', 20);
      assert.equal(row?.date, day);
      assert.equal(row?.seat, columns.includes(5) ? '3' : '');
      assert.equal(row?.status, columns.includes(6) ? '正常' : '');
      const cached = { ...row!, date };
      assert.equal(classify(cached, day, '11:55').finished, true);
      assert.equal(computeUpcomingExams([cached], '2026-12-23')[0]?.daysLeft, 1);
      assert.equal(buildExamIcsEvents([cached]).events[0]?.date, '20261224');
    }
  }
  assert.equal(examData.examDay('待定'), '');
  assert.equal(examData.examDay('2026年2月30日'), '');
});

it('canceled exams stop counting and blocking rooms, with restoration when made active', () => {
  const row = parseEamsExams(table(headers, record), 1)[0]!;
  for (const status of ['正常', '已取消', '作废', '正常']) {
    const exams = [{ ...row, status }];
    const expected = status === '正常' ? 1 : 0;
    assert.equal(exams.filter(examData.isActiveExam).length, expected);
    assert.equal(computeUpcomingExams(exams, '2026-12-23').length, expected);
    const { events } = buildExamIcsEvents(exams);
    assert.equal(events.length, expected);
    const rooms = [{ 教室名称: '研究院大楼-１１４' }, { 教室名称: '立人楼114' }];
    const free = excludeOccupancy(rooms, day, 16, 3, 4, events, { items: [], complete: true });
    assert.deepEqual(free.classrooms, rooms.slice(expected));
  }
});

it('includes the same transaction in daily totals for all supported date separators', () => {
  const billRows = runInNewContext(part(spending, 'function billRows', 'panels.bill') + ';billRows', { prefs: {} });
  for (const d of ['20261224', day, '2026.12.24', '2026/12/24']) {
    const html = table(['日期', '商户', '交易类型', '交易金额'], [d, '食堂', '消费', '12.50']);
    const rows = parseEcardLedger(html, day, day);
    assert.equal(rows?.[0]?.['日期'], day);
    for (const records of [rows, [{ ...rows?.[0], 日期: d }]]) {
      const [item] = billRows(records);
      assert.equal(item.date, day);
      assert.equal(item.expense, true);
      assert.equal(item.amt, 1250);
    }
  }
});

const term = { startDate: '2026-09-07', academicYear: '2026-2027', semester: '第1学期', currentWeek: 16 };
const questionCode = [
  part(deskCore, 'const two =', 'const fmt ='),
  part(study, 'const numeric', 'const digest'),
  part(study, 'const termKey', 'function gradeTable'),
  assistantCampus,
].join('\n');

it('matches the specified volume before term filtering and counts only failures', () => {
  const report = runInNewContext(questionCode + ';assistantGradeReport', { state: { brief: { term } } });
  const items = [
    { semester: '2025-2026-1', courseCode: 'MA111', courseName: '高等数学（上）', finalScore: '55' },
    { semester: '2025-2026-2', courseCode: 'MA112', courseName: '高等数学（下）', finalScore: '90' },
    { semester: '2026-2027-1', courseCode: 'EN123', courseName: '大学英语', finalScore: '70' },
  ];
  for (const q of ['我的高等数学（上）成绩', '高数(上)成绩', '我的MA111成绩']) {
    const text = report({ items }, q);
    assert.match(text, /55/);
    assert.doesNotMatch(text, /90/);
  }
  assert.match(report({ items }, '上学期高等数学（上）考了多少分'), /暂无可核实/);
  assert.match(report({ items }, '我有几门挂科'), /共 3 门，未通过 1 门/);
  items[0]!.finalScore = '未出分';
  assert.match(report({ items }, '我有几门挂科'), /未通过 0 门/);
  items[0]!.finalScore = '不合格';
  assert.match(report({ items }, '我有几门挂科'), /未通过 1 门/);
});

it('uses the next start time and intersects numbered weeks with requested weekdays', async () => {
  const index = [
    { date: day, from: '08:30', to: '10:05', name: '高等数学' },
    { date: day, from: '10:20', to: '11:55', name: '数据结构' },
    { date: '2026-12-25', from: '08:30', to: '10:05', name: '大学英语' },
  ].map(e => ({ ...e, kind: '课程' }));
  const context = {
    state: { mode: 'offline', brief: { term }, courses: index.map(e => ({ courseName: e.name })), exams: [] },
    index, nowDay: day, nowTime: '09:00', owner: 'demo', prefs: {}, layout: {}, DAYS: [...'一二三四五六日'],
  };
  const facts = runInNewContext(questionCode + ';campusFacts', context);
  const ask = async (q: string) => (await facts(q, 'auto', { aborted: false }))[0].text;
  assert.match(await ask('正在上什么课'), /高等数学/);
  for (const time of ['09:00', '10:05', '10:06']) {
    context.nowTime = time;
    assert.match(await ask('下一节课'), /数据结构/);
    assert.match(await ask('今天下一节课'), /数据结构/);
  }
  context.nowTime = '12:00';
  assert.match(await ask('今天下一节课'), /没有匹配/);
  for (const q of ['第16周星期五有什么课', '第16周周五有什么课', '第16周五有什么课']) {
    const answer = await ask(q);
    assert.match(answer, /大学英语/);
    assert.doesNotMatch(answer, /数据结构|高等数学/);
  }
});

it('applies a tray revision atomically and reloads each web snapshot only on a new table stamp', async () => {
  const old = { courseName: '原课程', weeks: [15], slots: [] };
  const fresh = { courseName: '调课后', weeks: [16], slots: [{ dayOfWeek: 4, startSection: 1, endSection: 2 }] };
  const brief = {
    principal: 'demo', term: { ...term, currentWeek: 15 }, dayOfWeek: 3, tomorrowWeek: 15,
    todayClasses: [old], tomorrowClasses: [old], alerts: [], cacheStatus: { semesterId: '42' },
  };
  const state = {
    hasTray: true, windowTag: ' [demo]', academic: { autoSync: true },
    currentWeek: 15, selectedWeek: 15, brief, courses: [old], exams: [], scheduleTerms: [] as { label: string }[],
  };
  const route = { autoSync: true, completedAt: 0, scheduleAt: 20, examsAt: 0 };
  const data = () => ({
    brief: { ...brief, term, dayOfWeek: 4, tomorrowWeek: 16, todayClasses: [fresh], tomorrowClasses: [],
      cacheStatus: { semesterId: '42', scheduleSyncedAt: route.scheduleAt, examsSyncedAt: route.examsAt } },
    courses: [fresh], exams: [{ status: '作废' }], academic: route,
    scheduleTerms: [{ label: '2024-2025-2', id: '41', courses: [old] }],
  });
  let reads = 0;
  const noop = () => {};
  const context = {
    termHelp: { hidden: false },
    state, __uestcClient: examData, busy: false, prefs: {}, pendingMessageReads: new Set(), stamps: { schedule: 10, exams: 0 },
    document: { hidden: false, querySelector: () => null }, $: () => ({ open: false }), modal: { open: false },
    desktopTimer: 0, desktopSeq: 0, seenRevision: 0, lastMinute: '', clearTimeout: noop, setTimeout: noop,
    previousAcademics: noop, resetExamCheck: noop, changeNotice: noop, comparePlans: noop, computeMaxWeek: () => 20,
    compareAcademics: noop, makeIndex: noop, updateTrips: noop, showUpdates: noop, todayStrip: noop, renderAll: noop,
    scheduleTray: noop, get: async () => { reads++; return data(); },
    apiGet: async (url: string) => url.endsWith('/poll') ? { backgroundRevision: 1, tag: 'demo' }
      : url.endsWith('/local') ? data() : route,
  };
  const api = runInNewContext([
    part(coursePlan, 'let original', 'const lessonText'),
    part(syncTools, 'function applyAcademicData', "document.addEventListener('visibilitychange', readAutoSync"),
    part(desktopView, 'async function desktopPoll()', 'const defaultTabs'),
    '({ desktopPoll, readAutoSync })',
  ].join('\n'), context);
  await api.desktopPoll();
  assert.equal(context.seenRevision, 1);
  assert.equal(state.courses[0]?.courseName, '调课后');
  assert.equal(state.scheduleTerms[0]?.label, '2024-2025-2');
  assert.equal(context.termHelp.hidden, true);
  assert.equal(brief.todayClasses[0]?.courseName, '调课后');
  assert.equal(brief.tomorrowClasses.length, 0);
  assert.equal(brief.tomorrowWeek, 16);
  assert.equal(state.selectedWeek, 16);
  assert.equal(state.exams.length, 0);
  route.scheduleAt++;
  await api.readAutoSync();
  assert.equal(reads, 1);
  route.completedAt = 10;
  route.examsAt = 22;
  await api.readAutoSync();
  await api.readAutoSync();
  assert.equal(reads, 2);
  state.selectedWeek = 10;
  route.scheduleAt++;
  await api.readAutoSync();
  assert.equal(state.selectedWeek, 10);
  assert.equal(reads, 3);
});

it('handles Android back in layer order and honors a canceled dialog event', () => {
  const source = readFileSync(new URL('../../scripts/android/src/MainActivity.java', import.meta.url), 'utf8');
  const body = part(source, 'void onBackPressed()', ', closed ->');
  const code = [...body.slice(body.indexOf('browser.evaluateJavascript(')).matchAll(/"[^"]*"/g)]
    .map(m => JSON.parse(m[0])).join('');
  const closed: string[] = [];
  let cancel = true;
  const parent = { close: () => closed.push('parent'), dispatchEvent: () => true };
  const layers = new Map<string, object>([
    ['dialog[open]', parent],
    ['#confirmDialog[open]', { close: () => closed.push('confirm'), dispatchEvent: () => !cancel }],
    ['.cselect.is-open .cselect-trigger', { click: () => closed.push('menu') }],
  ]);
  const back = () => runInNewContext(code, { document: { querySelector: (selector: string) => layers.get(selector) }, Event });
  assert.equal(back(), true);
  layers.delete('.cselect.is-open .cselect-trigger');
  assert.equal(back(), true);
  assert.deepEqual(closed, ['menu']);
  cancel = false;
  back();
  layers.delete('#confirmDialog[open]');
  back();
  assert.deepEqual(closed, ['menu', 'confirm', 'parent']);
  layers.clear();
  assert.equal(back(), false);
});
