import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePlannerSchedule, planCourses } from '../src/modules/course-planner.js';

const a = {
  id: 'X.01',
  teacher: '甲',
  name: '甲课',
  platform: 'A',
  credits: 2,
  slots: [{ day: 1, start: 1, end: 2, weeks: [1, 3] }],
};
const b = { ...a, id: 'Y.01', slots: [{ day: 1, start: 2, end: 3, weeks: [2, 4] }] };
test('planner parses split weeks, trailing separators and odd/even EAMS meetings', () => {
  const result = parsePlannerSchedule(
    '星期四 5-6 [10] | 星期四 5-6 [7-9单] | 星期四 5-6 [3] | 星期四 5-6 [2-6双] | 星期四 5-6 [1] |',
  );
  assert.deepEqual(result.slots.map((s) => s.weeks), [[10], [7, 9], [3], [2, 4, 6], [1]]);
  assert.equal(result.partialSchedule, undefined);
  assert.deepEqual(parsePlannerSchedule('周日 第12节 ［1，3-5，5］ | 周二 1-2 [1-4双] |', '甲室 | 乙室 |').slots, [
    { day: 7, start: 12, end: 12, weeks: [1, 3, 4, 5], room: '甲室' },
    { day: 2, start: 1, end: 2, weeks: [2, 4], room: '乙室' },
  ]);
});

test('planner checks only verified time slots and keeps incomplete schedules flagged', () => {
  for (const spec of ['', '待定', '周八 1-2 [1]', '周一 1-13 [1]', '周三 2-1 [1]', '周一 1 [0,1]', '周一 1 [1-54]', '周一 1 [3-1]', '周五 1-2 [1,待定]'])
    assert.deepEqual(parsePlannerSchedule(spec), { slots: [] });
  const partial = parsePlannerSchedule('周一 2 [3] | 待定', '甲室');
  assert.deepEqual(partial.slots, [{ day: 1, start: 2, end: 2, weeks: [3] }]);
  const result = planCourses({ courses: [a, { ...b, ...partial }], alternatives: [{ ...b, id: 'Y.02' }] });
  assert.deepEqual(result.unknownSchedule, ['Y.01']);
  assert.deepEqual(result.conflicts[0]?.weeks, [3]);
  assert.deepEqual(result.alternatives[0]?.unknownSchedule, []);
});

test('independent budgets, fixed classes and largest remainder', () => {
  const p = planCourses({
    courses: [
      a,
      b,
      { ...a, id: 'Z' },
      { ...a, id: 'B', platform: 'B', weight: 100 },
      { ...a, id: 'F', platform: 'fixed', slots: [] },
    ],
    creditLimit: 9,
  });
  assert.deepEqual(
    p.selections.map((s) => s.weight),
    [34, 33, 33, 100, null],
  );
  assert.deepEqual(p.unknownSchedule, ['F']);
  assert.equal(p.overLimit, true);
  assert.equal(p.budgets[2]?.remaining, 100);
});
test('week intersections, duplicate courses and exam boundaries', () => {
  const exam = ['2027-06-01T10:00', '2027-06-01T12:00'];
  const first = { ...a, exam };
  assert.deepEqual(
    planCourses({ courses: [first, { ...b, exam: [exam[1], '2027-06-01T13:00'] }] }).conflicts,
    [],
  );
  const p = planCourses({ courses: [first, { ...first, id: 'X.02' }] });
  assert.deepEqual(
    p.conflicts.map((c) => c.kind),
    ['重复课程', '考试', '上课'],
  );
  assert.deepEqual(p.conflicts[2]?.weeks, [1, 3]);
});
test('match teacher and course, keep zero distinct from unknown', () => {
  const h = { id: 'X.09', teacher: '甲', term: '2025-2', minimum: 0 };
  const p = planCourses({ courses: [a, b], history: [h, { ...h, teacher: '乙', minimum: 80 }] });
  assert.deepEqual(
    p.selections.map((c) => c.reference),
    [0, null],
  );
  assert.deepEqual(
    p.selections.map((c) => c.weight),
    [9, 91],
  );
});
test('reject invalid input and overcommitment', () => {
  for (const c of [
    { weight: -1 },
    { priority: 0 },
    { slots: [{ day: 8 }] },
    { exam: ['bad', 'time'] },
    { weight: 51 },
  ])
    assert.throws(() =>
      planCourses({
        courses: [
          { ...a, ...c },
          { ...b, weight: 50 },
        ],
      }),
    );
});
test('compare alternatives without inheriting old exams or changing selected classes', () => {
  const p = planCourses({
    courses: [{ ...a, exam: ['2027-01-01T09:00', '2027-01-01T10:00'] }, b],
    alternatives: [
      { ...b, id: 'X.02' },
      { ...a, id: 'X.03' },
    ],
  });
  assert.equal(p.alternatives[0]?.candidate?.id, 'X.03');
  assert.equal(p.alternatives[1]?.conflicts.length, 1);
  assert.equal(p.selections[0]?.id, 'X.01');
  assert.ok(p.alternatives[0]?.unknownExams.includes('X.03'));
});
test('a new reference can rebalance the entire platform', () => {
  const p = planCourses({
    courses: [a, b],
    history: [{ id: 'X.10', teacher: '乙', minimum: 29, term: '2025-2' }],
    alternatives: [{ ...a, id: 'X.02', teacher: '乙' }],
  });
  assert.deepEqual(p.selections.map(s => s.weight), [50, 50]);
  assert.deepEqual(p.alternatives[0]?.platformWeights, [{ id: 'X.02', weight: 75 }, { id: 'Y.01', weight: 25 }]);
});
test('reject ambiguous class identifiers, duplicate alternatives and repeated weeks', () => {
  for (const id of ['.01', 'X.01 ', 'X..2']) assert.throws(() => planCourses({ courses: [{ ...a, id }] }));
  const alt = { ...a, id: 'X.02' };
  assert.throws(() => planCourses({ courses: [a], alternatives: [alt, alt] }));
  assert.throws(() => planCourses({ courses: [{ ...a, slots: [{ ...a.slots[0], weeks: [1, 1] }] }] }));
});
