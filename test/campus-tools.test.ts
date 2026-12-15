import assert from 'node:assert/strict';
import { it } from 'node:test';
import { parseEamsGrades, parseEamsUsualGrades, selectAcademic, updateAcademic, type ExamItem } from '../src/modules/eams.js';
import { computeUpcomingExams, filterClassesForDay } from '../src/modules/today.js';
import { extraNotices, studentNotice } from '../src/modules/news.js';
import { SafeHttpClient } from '../src/core/http.js';
import { parseEcardLedger } from '../src/modules/life.js';
import { CookieJar } from '../src/core/cookies.js';

it('skips GPA summaries and never presents the final grade as a GPA', () => {
  const summary = '<table><tr><th>平均绩点</th></tr><tr><td>3</td></tr></table>';
  const head = ['学年学期', '课程代码', '序号', '课程名称', '课程类别', '学分', '总评成绩', '最终'];
  const row = ['学期', 'A', '1', '测试课程', '选修', '2', '80', '81'];
  const detail =
    '<table><tr><th>' +
    head.join('</th><th>') +
    '</th></tr><tr><td>' +
    row.join('</td><td>') +
    '</td></tr></table>';
  const result = parseEamsGrades(summary + detail);
  assert.equal(result.length, 1);
  assert.equal(result[0]?.finalScore, '81');
  assert.equal(result[0]?.gpa, '');
});

it('keeps exam, overall, resit, final and usual grades distinct across EAMS views', () => {
  const html = (cols: string[], values: string[]) =>
    '<table><tr><th>学年学期</th><th>课程代码</th><th>课程序号</th><th>课程名称</th>' +
    '<th>课程类别</th><th>学分</th><th>' + cols.join('</th><th>') + '</th></tr>' +
    '<tr><td>2025-2026 1</td><td>A101</td><td>A101.01</td><td>数学</td><td>必修</td><td>4</td><td>' +
    values.join('</td><td>') + '</td></tr></table>';
  const term = parseEamsGrades(html(
    ['期末成绩', '总评成绩', '补考总评', '最终', '绩点'], ['50', '59', '70', '60', '1.0']
  ))[0];
  assert.equal(term?.courseSerial, 'A101.01');
  assert.equal(term?.examScore, '50');
  assert.equal(term?.overall, '59');
  assert.equal(term?.resit, '70');
  assert.equal(term?.finalScore, '60');
  assert.equal(term?.gpa, '1.0');
  const partial = parseEamsGrades(html(['期末成绩', '补考总评', '最终'], ['50', '70', '60']))[0];
  assert.equal(partial?.overall, '');
  const usual = parseEamsUsualGrades(html(['平时成绩', '操作'], ['良好', '查看']))[0];
  assert.equal(usual?.courseCode, 'A101');
  assert.equal(usual?.courseSerial, 'A101.01');
  assert.equal(usual?.semester, term?.semester);
  assert.equal(usual?.usualScore, '良好');
});

it('only treats dated transactions as a ledger, filters inclusive dates and rejects login forms', () => {
  const html =
    '<select name="selType"><option selected="true">消费</option></select>' +
    '<table><tr><th>交易日期</th><th>交易时间</th><th>交易设备</th><th>交易金额</th></tr>' +
    '<tr><td>20260603</td><td>090000</td><td>模拟食堂</td><td>8</td></tr>' +
    '<tr><td>20260604</td><td>080000</td><td>模拟超市</td><td>5</td></tr></table>';
  const rows = parseEcardLedger(html, '2026-06-03', '2026-06-03');
  assert.equal(rows?.length, 1);
  assert.equal(rows?.[0]?.['交易类型'], '消费');
  assert.equal(parseEcardLedger('<div class="login_wrap"></div>' + html), undefined);
  assert.equal(parseEcardLedger('<table><tr><td>登录</td></tr></table>'), undefined);
});

it('preserves each term and exam type independently without replacing the active schedule', () => {
  const s = (semesterId: string) => ({ semesterId, semesterLabel: 'term-' + semesterId, syncedAt: 1, courses: [] });
  const e = (semesterId: string, examType: string) => ({ semesterId, examType, syncedAt: 1, exams: [] });
  const a = updateAcademic({ v: 1, schedule: s('2'), exams: e('2', 'all') }, { v: 1, schedule: s('1') }, false);
  const b = updateAcademic(a, { v: 1, exams: e('1', 'all') }, false);
  const c = updateAcademic(b, { v: 1, exams: e('2', '2') });
  assert.equal(c.schedule?.semesterId, '2');
  assert.equal(c.exams?.examType, '2');
  assert.equal(selectAcademic(c, 'term-1', 'all').exams?.semesterId, '1');
  assert.equal(selectAcademic(c, '2', 'all').exams?.examType, 'all');
  assert.equal(selectAcademic(c, '1').schedule?.semesterLabel, 'term-1');
  const updated = updateAcademic(c, { v: 1, exams: { ...e('1', 'all'), syncedAt: 2 } }, false);
  assert.equal(selectAcademic(updated, '1', 'all').exams?.syncedAt, 2);
  assert.equal(updated.papers?.length, 2);
});

it('expires courses and exams at the end minute and orders same-day papers by time', () => {
  const date = '2026-12-15';
  const event = (timeRange: string): ExamItem => ({
    courseName: 'Exam',
    date,
    timeRange,
    address: '',
    seat: '',
    examType: 1,
    examTypeName: '',
    status: '',
  });
  const all = [event('14:00-16:00'), event('9:00-11:00')];
  assert.equal(computeUpcomingExams(all, date, 659)[0]?.timeRange, '9:00-11:00');
  assert.equal(computeUpcomingExams(all, date, 660).length, 1);
  assert.equal(computeUpcomingExams(all, date, 960).length, 0);
  assert.equal(
    filterClassesForDay(
      [
        {
          courseId: 'c',
          courseName: 'C',
          teacher: '',
          room: '',
          weeks: [1],
          weeksText: '',
          slots: [{ dayOfWeek: 1, startSection: 1, endSection: 1 }],
        },
      ],
      1,
      1,
      555
    )[0]?.status,
    'finished'
  );
});

it('isolates student affairs and practice announcements with a partial outage', async () => {
  const id = 'a'.repeat(32);
  const cookies = new CookieJar();
  cookies.setManual({
    name: 'local',
    value: 'example',
    domain: 'xgb.uestc.edu.cn',
    path: '/',
    hostOnly: true,
    secure: true,
    httpOnly: true,
  });
  const http = new SafeHttpClient({
    cookies,
    fetchImpl: async (input, init) => {
      assert.equal(new Headers(init?.headers).get('cookie'), null);
      const url = new URL(String(input));
      if (url.hostname === 'xgb.uestc.edu.cn')
        return new Response(
          url.pathname === '/'
            ? '<a href="/notice/detail/' + id + '">Test</a>'
            : '<div class="info">2026-12-15</div><div class="detail-content"><p>Result</p></div>'
        );
      if (url.pathname.endsWith('xkjs.htm')) return new Response('unavailable', { status: 502 });
      return new Response('<a href="/info/1127/12345.htm"><h3>大创申报</h3><span>2026-12-14</span></a>');
    },
  });
  const result = await extraNotices(http);
  assert.deepEqual(result.unavailable, ['学科竞赛']);
  assert.deepEqual(
    result.notices.map((n) => n.source),
    ['学工部', '大创']
  );
  assert.equal(result.notices[0]?.publishTime, '2026-12-15');
  await assert.rejects(studentNotice(http, 'xgb:' + id + '/other'));
});
