import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, runInNewContext } from 'node:vm';
import { campusPlus } from '../src/ui/campusPlus.js';
import { degreeView } from '../src/ui/degreeView.js';
import { coursePlan } from '../src/ui/coursePlan.js';
import { solveTimetables } from '../src/modules/timetable-solver.js';
import { demandEvidence,selectionOptions } from '../src/modules/selectionInsight.js';
import { graduationRoute, meritForecast } from '../src/ui/client/degree.js';

const course=(id:string,day:number,teacher='甲')=>({name:'课程'+id[0],id,teacher,credits:2,platform:'A',
  slots:[{start:1,end:2,day,weeks:[1,2],room:'清水河'}]});
const draft={courses:[course('A.01',1),course('B.01',2)],
  history:[{id:'A.03',teacher:'乙',minimum:30,term:'2025-1'}],
  alternatives:[course('A.02',2),course('A.03',3,'乙'),course('B.02',4)]};

test('排除落选且固定其余主班，保留原始草稿并核对教学周',()=>{
  const result=solveTimetables(draft,[],{preference:'减少早八',rejected:['A.01'],preserveOthers:true});
  assert.equal(result.solutions,1);
  assert.deepEqual(result.outcomes[0]!.plan.courses.map(c=>c.id),['A.03','B.01']);
  assert.equal(draft.courses[0]!.id,'A.01');
  assert(!result.outcomes[0]!.plan.alternatives?.some(c=>c.id==='A.01'));
  assert.throws(()=>solveTimetables(draft,[],{preference:'减少早八',rejected:['A.01','A.02','A.03']}));
});
test('竞争信息只用明确报名和容量，不把已选人数当报名，也不把未知当零',()=>{
  assert.equal(demandEvidence({enrolled:'80',capacity:'100'}).ratio,null);
  assert.equal(demandEvidence({applicants:'30',capacity:'0'}).ratio,null);
  assert.equal(demandEvidence({applicants:'0',capacity:'80'}).ratio,0);
  const choices=selectionOptions(draft,[],[{courseNo:'A.02',courseName:'课程A',teacher:'甲',capacity:'10',applicants:'21'}]);
  assert.equal(choices[0]!.choices[1]!.demand.ratio,2.1);
  assert.deepEqual(choices[0]!.terms,[{term:'2025-1',count:1}]);
  assert.deepEqual(choices[0]!.choices[2]!.scores,[30]);
  assert.equal(choices[0]!.reserve,'A.02');
  const excluded=selectionOptions(draft,[],[],new Set(['A.03']));
  assert.equal(excluded[0]!.reserve,'A.02');
  assert.equal(excluded[0]!.backup,undefined);
});
const unit=(code:string,prerequisite='无',group='必修')=>({code,name:code,credits:'3',earnedCredits:'0',passed:'否',group,prerequisite});
const options={semesters:3,start:1,cap:8,mode:'graduate' as const,gap:9};
test('按先修链倒推最晚学期并模拟交换、停开、挂科与重修',()=>{
  const a=[unit('A'),unit('B','A'),unit('C','B')];
  const {result,baseline}=graduationRoute(a,{...options,exchange:2});
  assert.equal(baseline.latest.get('course:A'),1);
  assert.equal(result.terms[1]!.away,true);
  assert.equal(result.short,3);
  assert.equal(result.latest.get('course:A'),0);
  assert.equal(graduationRoute(a,{...options,suspend:'course:B'}).result.short,6);
  const repeat=graduationRoute(a,{...options,enrolled:['course:A'],repeat:'course:A'});
  assert.equal(repeat.baseline.taken.get('course:A'),0);
  assert.equal(repeat.result.taken.get('course:A'),1);
  const seasonal=graduationRoute(a,{...options,seasonal:true,history:{'course:A':['2025-2026-2']}});
  assert.equal(seasonal.result.taken.get('course:A'),2);
});
test('选修门数和认定上限同时约束，不将子组规则猜测为已满足',()=>{
  const title='专业选修（任选2门，最多计入4学分）';
  const courses=['A','B','C'].map(code=>unit(code,'无',title));
  const groups=[{title,requiredCredits:'4',earnedCredits:'0'},{title:'选修课程（所有子项均应满足）'}];
  const {result}=graduationRoute(courses,{...options,groups});
  assert.equal(result.total,4);
  assert.equal(result.taken.size,2);
  assert.equal(result.electives[0]!.count,2);
  assert.equal(result.review.length,1);
  assert.equal(result.terms[0]!.load,6);
});
test('按学分加权预测绩点、成果封顶、排名按日期与人数计算',()=>{
  const base={credits:60,gpa:3};
  const rules={weights:[80,10,10],caps:[4,10,10],goal:85,rankLimit:10};
  const result=meritForecast(base,[{credits:20,gpa:4}],[{category:1,points:30},{category:2,points:2}],
    [{day:'2026-06-01',place:9,total:100},{day:'2025-12-31',place:22,total:90}],rules);
  assert.equal(result.gpa,3.25);
  assert.equal(result.total,77);
  assert.equal(result.short,8);
  assert.equal(result.rankMet,true);
  assert.throws(()=>meritForecast(base,[],[],[],{...rules,weights:[80,20,10]}));
  assert.equal(meritForecast(base,[],[],[],rules).rankMet,null);
});
test('教务变更排除同名其他课序号、周次、学期与错场考试',()=>{
  new Script(degreeView);
  const match=runInNewContext('('+campusPlus.slice(campusPlus.indexOf('function matchChanges('),campusPlus.indexOf('panels.impact ='))+')');
  const event={name:'同名课',kind:'课程',sectionId:'A.01',termKey:'2026-2027-1',date:'2026-12-31',from:'08:30',to:'10:05',occurrenceKey:'A.01|17|4|1|2'};
  const change={termKey:event.termKey,kind:'课表',target:{keys:[event.occurrenceKey],sectionId:event.sectionId}};
  const rows=[event,{...event,termKey:'2026-2027-2'},{...event,sectionId:'A.02'},{...event,occurrenceKey:'A.01|18|4|1|2'}];
  assert.deepEqual(match(change,rows,'2026-12-2508:33'),[event]);
  assert.equal(match({...change,target:undefined},rows,'2026-12-2508:33').length,0);
  assert.equal(match({...change,termStart:'2026-09-07'},[{...event,termStart:'2026-08-31'}],'2026-12-2508:33').length,0);
  const exam={...event,kind:'考试',examId:'paper'};
  const paper={...change,kind:'考表',target:{date:event.date,from:event.from,examId:'paper'}};
  assert.deepEqual(match(paper,[exam,{...exam,date:'2027-01-01'}],'2026-12-2508:33'),[exam]);
  const lib=runInNewContext(coursePlan.slice(coursePlan.indexOf('const occurrence'),coursePlan.indexOf('function changeNotice'))+
    ';({comparePlans})',{DAYS:['一','二','三','四','五','六','日']});
  const record={courseId:'A.01',courseName:'同名课',weeks:[17],slots:[{dayOfWeek:4,startSection:1,endSection:2}]};
  const changed=lib.comparePlans([record],[{...record,weeks:[17,18]}]);
  assert.equal(changed[0].length,3);
  assert.equal(changed[0].target.keys.join(''),'A.01|18|4|1|2');
  assert.equal(lib.comparePlans([record],[{...record,courseId:'A.02'}]).length,2);
  // Reducing the schedule by one week cannot mark retained classes as changed.
  assert.equal(lib.comparePlans([{...record,weeks:[17,18]}],[record])[0].target,undefined);
  const roomChange=lib.comparePlans([record],[{...record,room:'B',weeks:[17,18]}]);
  assert.equal(roomChange[0].target.keys.length,2);
});
