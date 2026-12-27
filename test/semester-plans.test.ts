import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  otherSections, packPlans, planMetrics, publishedTimes, rankPlans, readPlans,
  type Scenario,
} from '../src/modules/semester-plans.js';

function lesson(id: string, start: number, room: string, day=1) {
  return {id, name:'示例课',teacher:'',platform:'A',credits:2,
    slots:[{day,start,end:start+1,weeks:[1,3],room}]};
}
function make(label:string, courses:ReturnType<typeof lesson>[]):Scenario {
  return { label, term:'1', plan:{courses} };
}
const a = make('方案 A',[lesson('X.01',1,'清水河'),lesson('Y.01',5,'沙河')]);
const b = make('方案 B',[lesson('X.02',3,'清水河'),lesson('Y.01',5,'沙河',2)]);

test('legacy draft opens as an independent scenario and comparison round-trips without nesting', () => {
  const initial = readPlans(a.plan);
  assert.equal(initial.active.label, a.label);
  assert.equal(initial.saved.length, 0);
  const expected = {active:b,saved:[a],preference:'集中上课'} as const;
  const stored = packPlans({...expected,saved:[a]});
  assert.deepEqual(stored.courses, b.plan.courses);
  assert.deepEqual(readPlans(JSON.parse(JSON.stringify(stored))), expected);
  stored.comparison.saved[0]!.plan.courses[0]!.name = '修改';
  assert.equal(a.plan.courses[0]!.name,'示例课');
  assert.throws(() => readPlans({...stored, comparison:{...stored.comparison, saved:[b]}}));
  assert.throws(() => readPlans({...stored, comparison:{...stored.comparison, saved:[{...a,plan:stored}]}}));
  assert.throws(() => readPlans({...stored, comparison:{...stored.comparison, saved:[{...a,plan:{courses:[]}}]}}));
});

test('counts actual teaching weeks and same-day transfers, then ranks by preference', () => {
  const metrics = planMetrics(a.plan,16);
  assert.deepEqual([metrics.credits, metrics.early, metrics.free, metrics.trips], [4,2/16,7-2/16,2/16]);
  assert.equal(rankPlans([a,b],'减少早八').leaders[0]?.item, b);
  assert.equal(rankPlans([a,b],'集中上课').leaders[0]?.item, a);
  assert.equal(rankPlans([a,b],'减少跨校区').leaders[0]?.item,b);
  assert.equal(rankPlans([a,b],'毕业优先').leaders.length,0);
  assert.equal(rankPlans([a,b],'毕业优先',p=>p===a.plan?2:1).leaders[0]?.item,a);
});

test('excludes conflicts, missing times and unknown campuses from relevant recommendations', () => {
  const c = make('冲突',[lesson('X.02',3,'沙河'),lesson('Y.01',4,'沙河')]);
  const d = make('未知校区',[lesson('X.01',3,'教室')]);
  const e = make('时间待核对',[{...lesson('Z.01',3,'沙河'),slots:[]}]);
  assert.equal(rankPlans([a,c,d,e],'减少跨校区').leaders[0]?.item,a);
  assert.equal(rankPlans([a,c,e],'减少早八').leaders[0]?.item,a);
  assert.equal(publishedTimes({campus:'沙河校区',schedule:'周一 1-2 [1-3]'}).slots[0]?.room,'沙河');
});

test('replacement sections use the same course code, respect odd weeks and flag missing personal timetables', () => {
  const rows = ['X.01','X.02','X.03','XA.03'].map((courseNo,i) => ({
    courseNo,schedule:'周一 1-2 ['+(i===2?'2-4双':'1-3单')+']',
  }));
  const sections = otherSections('X.01',rows,[{ courseName:'乙课',courseId:'Y.01',weeks:[3],
    slots:[{dayOfWeek:1,startSection:2,endSection:3}] }]);
  assert.deepEqual(sections.map(r => [r.item.courseNo,r.conflicts]), [['X.03',[]],['X.02',['乙课']]]);
  assert.equal(otherSections('X.01',rows)[0]?.incomplete,true);
  assert.equal(otherSections('X.01',rows,[])[0]?.incomplete,false);
});
