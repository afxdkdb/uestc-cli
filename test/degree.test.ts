import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEamsPlanCompletion } from '../src/modules/eams.js';
import { creditState, draftProgress, remainingPlan, targetGpa, type PlanCourse } from '../src/ui/client/degree.js';

const source = `<table><tr><td>学号:</td><td>2026000000001</td><td>姓名:</td><td>演示</td></tr>
  <tr><td>要求学分/实修学分:</td><td>150 / 70</td><td>GPA:</td><td>3.30</td></tr></table>
<table><tr><th>课程</th><th>代码</th><th>名称</th><th>学分</th><th>完成学分</th><th>成绩</th><th>通过否</th><th>先修课程</th><th>备注</th></tr>
  <tr><td>一 专业必修</td><td>41</td><td>12</td><td></td><td>缺29分</td><td></td></tr>
  <tr><td>1</td><td>A101</td><td>数学</td><td>3</td><td>3</td><td>90</td><td>是</td><td></td><td></td></tr>
  <tr><td>2</td><td>A201</td><td>计算方法</td><td>2</td><td>0</td><td></td><td>否</td><td>数学</td><td>限本专业</td></tr></table>`;

test('keeps degree groups, notes and prerequisites separate and checks completion conservatively', () => {
  const { courses } = parseEamsPlanCompletion(source);
  assert.equal(courses.length, 2);
  assert.equal(courses[1]?.group, '一 专业必修');
  assert.equal(courses[1]?.prerequisite, '数学');
  assert.equal(courses[1]?.note, '限本专业');
  const pending = courses[1]!;
  const rows: PlanCourse[] = [...courses,
    {...pending, code:'B', prerequisite:'数学或物理'},
    {...pending, code:'C', prerequisite:'数学、物理'},
    {...pending, code:'D', prerequisite:'', note:'先修：A101'},
    {...pending, code:'E', passed:'', earnedCredits:''},
  ];
  const results = remainingPlan(rows);
  assert.deepEqual(results.filter(r => r.ready).map(r => r.course.code), ['A201', 'D']);
  assert.equal(results.find(r => r.course.code === 'C')?.reason, '缺先修 · 物理');
  assert.equal(creditState(rows.at(-1)!), 'unknown');
  const edited = remainingPlan(rows, {'course:B':'无'}, ['物理']);
  assert.deepEqual(edited.filter(r => r.ready).map(r => r.course.code), ['A201', 'B', 'C', 'D']);
});

test('only credits an unambiguous outstanding course once, capped to its gap', () => {
  const { courses } = parseEamsPlanCompletion(source);
  const pending = courses[1]!;
  const draft = [
    {id:'A201.02', name:'计算方法', credits:5},
    {id:'A201.01', name:'计算方法', credits:2},
    {id:'A101.01', name:'数学', credits:3},
    {id:'ZZ', name:'软件选修', credits:2},
  ];
  assert.deepEqual(draftProgress(courses, draft), {matched:['计算方法'], credits:2});
  const ambiguous = [...courses, {...pending, code:'C',name:'软件选修'}, {...pending, code:'D',name:'软件选修'}];
  assert.deepEqual(draftProgress(ambiguous, draft), {matched:['计算方法'], credits:2});
  assert.deepEqual(draftProgress(courses, []), {matched:[], credits:0});
});

test('weighted goal calculator handles completed degrees and invalid inputs', () => {
  assert.equal(targetGpa(3, 60, 3.25, 30), 3.75);
  assert.equal(targetGpa(4, 60, 1, 10), 0);
  assert.equal(targetGpa(3, 60, 3, 0), null);
  assert.equal(targetGpa(NaN, 60, 3, 10), null);
});
