import assert from 'node:assert/strict';
import { it } from 'node:test';
import { renderCalendarCsv } from '../src/core/calendar-table.js';

it('exports a Chinese CSV with stable local dates, RFC-style quoting and literal cell values', () => {
  const csv = renderCalendarCsv([
    { uidSeed: 'late', date: '20261215', startTime: '1930', endTime: '2155', summary: '晚课, "实验"', location: '教室\n二楼' },
    { uidSeed: 'early', date: '20261215', startTime: '0830', endTime: '1005', summary: '数学', description: '第1周' },
    { uidSeed: 'all', date: '20261216', summary: '全天' },
  ]);
  assert.equal(csv, [
    '\uFEFF日期,星期,开始时间,结束时间,日程,地点,备注',
    '"2026-12-15","周二","08:30","10:05","数学","","第1周"',
    '"2026-12-15","周二","19:30","21:55","晚课, ""实验""","教室\r\n二楼",""',
    '"2026-12-16","周三","全天","全天","全天","",""',
    '',
  ].join('\r\n'));
  for (const raw of ['=1+1', '+1', '-1', '@test', '  =1', '\t=1', '＝1']) {
    const data = renderCalendarCsv([{ uidSeed: 'course', date: '20261215', summary: raw }]);
    assert.ok(data.includes(`"'${raw}"`));
  }
});
