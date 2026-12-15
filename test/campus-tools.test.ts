import assert from 'node:assert/strict';
import { it } from 'node:test';
import { selectAcademic, updateAcademic, type ExamItem } from '../src/modules/eams.js';
import { computeUpcomingExams, filterClassesForDay } from '../src/modules/today.js';
import { extraNotices, studentNotice } from '../src/modules/news.js';
import { SafeHttpClient } from '../src/core/http.js';
import { CookieJar } from '../src/core/cookies.js';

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
