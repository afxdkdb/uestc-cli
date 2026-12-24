import assert from 'node:assert/strict';
import { it } from 'node:test';
import { currentAcademic, calendarEntry } from '../src/modules/terms.js';
import { profileFingerprint, trayPayload } from '../src/ui/tray.js';
import { renderBillsXlsx } from '../src/core/calendar-xlsx.js';

it('only matches complete normalized student number and name pairs', () => {
  const id = profileFingerprint('A12345', '林同学');
  assert.match(id!, /^[0-9a-f]{64}$/);
  assert.equal(id, profileFingerprint(' ａ１２３４５ ', '林 同学'));
  assert.notEqual(id, profileFingerprint('A12346', '林同学'));
  assert.notEqual(id, profileFingerprint('A12345', '许同学'));
  assert.equal(profileFingerprint('A12345', '林*学'), undefined);
  assert.equal(profileFingerprint('', '林同学'), undefined);
  assert.equal(profileFingerprint('A12345', '  '), undefined);
});

it('matches a different academic term without reusing a stale exam list', () => {
  const current = calendarEntry('2027-2028-1', '2027-09-06', 20);
  const old = { semesterId: '5', semesterLabel: '2026-2027-2', syncedAt: 1, courses: [] };
  const schedule = { ...old, semesterId: '6', semesterLabel: '2027-2028-1' };
  const exams = { semesterId: '5', syncedAt: 1, examType: 'all', exams: [] };
  const selected = currentAcademic({ v: 1, schedule: old, schedules: [schedule], exams }, current);
  assert.equal(selected.schedule, schedule);
  assert.equal(selected.exams, undefined);
  assert.equal(currentAcademic({ v: 1, schedule: old, exams }, current).schedule, undefined);
  assert.throws(() => calendarEntry('2026-2027-1', '2027-09-06', 20));
  assert.throws(() => calendarEntry('2027-2028-1', '2027-09-07', 20));
  assert.throws(() => calendarEntry('2027-2028-1', '2027-09-06', 31));
});

it('limits tray events and discards extraneous launcher properties', () => {
  const data = {
    owner: 'fixture',
    balance: '28.00',
    quiet: ['22:30', '07:30'],
    events: [['考试', 1893456000000, '数学', 15]],
    url: 'ignored',
  };
  const input = Buffer.from(JSON.stringify(data));
  assert.equal(trayPayload(input, 'fixture').events.length, 1);
  assert.ok(!('url' in trayPayload(input, 'fixture')));
  assert.throws(() => trayPayload(input, 'other'));
  assert.throws(() =>
    trayPayload(Buffer.from(JSON.stringify({ ...data, events: Array(73).fill(data.events[0]) })), 'fixture')
  );
  assert.throws(() => trayPayload(Buffer.from('{}'), 'fixture'));
});

it('keeps formulas in the ledger as text', () => {
  const b = renderBillsXlsx([{ 商家: '=1+2', 金额: '-15.20' }]);
  assert.equal(b.toString('ascii', 0, 2), 'PK');
  assert.ok(!b.includes(Buffer.from('<f>')));
});
