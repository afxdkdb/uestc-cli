import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext, Script } from 'node:vm';
import { ConfigStore, scheduleVersions, type AcademicCacheStore } from '../src/core/config.js';
import { planMetrics, rankPlans, readPlans, packPlans, type Scenario } from '../src/modules/semester-plans.js';
import { solveTimetables } from '../src/modules/timetable-solver.js';
import { scheduleLibrary } from '../src/ui/termSchedules.js';
import { coursePlan } from '../src/ui/coursePlan.js';
import { campusPlus } from '../src/ui/campusPlus.js';
import { lessonLedger } from '../src/ui/lessonLedger.js';
import { impactActions } from '../src/ui/impactActions.js';
import { studyPlanner } from '../src/ui/studyPlanner.js';

const schedule=(syncedAt:number,room:string,semesterId='15',semesterLabel='2026-2027-1')=>({
  syncedAt,semesterId,semesterLabel,courses:[{courseId:'X.01',courseName:'示例课',teacher:'甲',room,
    weeks:[1,2],weeksText:'1-2',slots:[{dayOfWeek:1,startSection:1,endSection:2}]}]});
const cache=(at:number,room:string):AcademicCacheStore=>({v:1,principal:'sample',schedule:schedule(at,room)});

test('only replaced schedules create encrypted, bounded, same-account and same-term versions',()=>{
  const folder=mkdtempSync(join(tmpdir(),'campus-history-'));
  try{
    const store=new ConfigStore(join(folder,'local'));
    store.saveAcademicCache(cache(1,'示例甲'));
    store.saveAcademicCache(cache(2,'示例甲'));
    assert.equal(store.loadAcademicCache().scheduleHistory,undefined);
    store.saveAcademicCache(cache(3,'示例乙'));
    const records=store.loadAcademicCache();
    assert.equal(records.scheduleHistory?.length,1);
    assert.equal(scheduleLibrary(records)[0]?.history?.[0]?.courses[0]?.room,'示例甲');
    assert.doesNotMatch(readFileSync(store.academicCachePath,'utf8'),/示例甲|示例乙/);
    assert.deepEqual(scheduleVersions(records,{...cache(4,'示例丙'),principal:'other'}),[]);
    assert.deepEqual(scheduleVersions(records,{...cache(4,'示例丙'),schedule:schedule(4,'异学期','16','2026-2027-2')}),[]);
    const changed={...cache(4,'示例丙'),schedules:[schedule(5,'另一门课','16','2026-2027-2')]};
    store.saveAcademicCache(changed);
    const all=scheduleLibrary(store.loadAcademicCache());
    assert.equal(all[0]?.history,undefined);
    assert.deepEqual(all[1]?.history?.map(t=>t.syncedAt),[3,2]);
    const restore=runInNewContext(lessonLedger+'\nlessonVersion',{termKey:(label:string)=>label,
      prefs:{lessonRestore:{'2026-2027-1':{version:2,base:4}}}});
    assert.equal(restore(all[1]).courses[0].room,'示例甲');
    assert.equal(restore(all[0]),undefined);
    assert.equal(restore({...all[1],syncedAt:6}),undefined);
    const old=[...Array(16)].map((_,i)=>schedule(i,'A'+i));
    assert.equal(scheduleVersions({...cache(16,'A16'),scheduleHistory:old},cache(17,'A17')).length,8);
    store.saveAcademicCache({...cache(6,'新账号'),principal:'second'});
    assert.equal(store.loadAcademicCache().scheduleHistory,undefined);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});

test('leave and cancellation exclusions and risk rules respect unmarked meetings',()=>{
  new Script(coursePlan);new Script(campusPlus);
  const calc=runInNewContext(lessonLedger+'\nattendanceSummary');
  const rows=['a','b','c','d','e'].map(occurrenceKey=>({occurrenceKey}));
  const log={a:{status:'到课'},b:{status:'缺课'},c:{status:'请假'},d:{status:'停课'}};
  const actual=calc(rows,log,{floor:50,includeLeave:false});
  assert.equal(actual.rate,50);
  assert.equal(actual.pending,1);
  assert.equal(actual.warning,false);
  assert.equal(calc(rows,log,{floor:50,includeLeave:true}).warning,true);
  assert.equal(calc(rows,{},{}).rate,null);
});

test('impact preview avoids other terms and deadlines and undoes only an untouched batch',()=>{
  const prelude=`
    const nowDay='2026-12-28',nowTime='07:00';
    Date.now=()=>Date.parse(nowDay+'T07:00+08:00');
    const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
    const minute=t=>+t.slice(0,2)*60+ +t.slice(3);
    const when=(d,t)=>Date.parse(d+'T'+t+':00+08:00');
    const dayShift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
    const row={id:'a',kind:'复习',name:'复习',date:nowDay,from:'09:00',to:'10:00',done:false};
    const prefs={tasks:[row,{...row,id:'b'},{...row,id:'c',kind:'作业'}]};
    const index=[...prefs.tasks,{kind:'课程',date:nowDay,from:'08:00',to:'10:00',termKey:'old'},
      {kind:'课程',date:nowDay,from:'10:00',to:'11:00',termKey:'new'}];
    const writeTasks=t=>{prefs.tasks=t;return true},scheduleTray=()=>{},currentTerm=()=>'15';
  `;
  runInNewContext([prelude,studyPlanner,impactActions,`
    const {proposals,held}=shiftCandidates(prefs.tasks);
    assert.equal(proposals.length,2);assert.equal(held[0].id,'c');
    assert.equal(proposals[0].after.from,'11:00');
    assert.equal(proposals[1].after.from,'14:00');
    assert.equal(prefs.tasks[0].from,'09:00');
    assert.equal(commitShift(proposals,false),true);
    assert.equal(prefs.tasks[0].from,'11:00');
    prefs.tasks[1].name='修改';
    assert.equal(commitShift(prefs.shiftUndo.moves,true),false);
    assert.equal(prefs.tasks[0].from,'11:00');
    prefs.tasks[1].name='复习';
    assert.equal(commitShift(prefs.shiftUndo.moves,true),true);
    assert.equal(prefs.tasks[0].from,'09:00');
  `].join('\n'),{assert,panels:{}});
});

test('weekly study preferences choose different plans without double-counting alternate weeks',()=>{
  const lesson=(id:string,day:number,start:number,room:string,weeks=[1,2])=>({
    id,platform:'A',name:id[0]!,teacher:'甲',credits:2,slots:[{day,start,end:start+1,weeks,room}]});
  const a=lesson('A.01',1,1,'清水河品A301'),b=lesson('B.01',1,3,'清水河品B202');
  const alt=lesson('B.02',2,3,'清水河品A302');
  const dense:Scenario={label:'集中',term:'15',plan:{courses:[a,b]}};
  const even={...dense,label:'分散',plan:{courses:[a,alt]}};
  const metric=planMetrics(dense.plan,2);
  assert.deepEqual([metric.moves,metric.peak,metric.consecutive,metric.spare,metric.fixedPairs,metric.research],[1,4,4,4,28,9]);
  assert.equal(rankPlans([dense,even],'均衡学习').leaders[0]?.item,even);
  assert.equal(rankPlans([dense,even],'通勤优先').leaders[0]?.item,even);
  assert.equal(rankPlans([dense,even],'科研优先').leaders[0]?.item,dense);
  assert.equal(solveTimetables(dense.plan,[alt],{preference:'均衡学习'}).outcomes[0]?.plan.courses[1]?.id,'B.02');
  const odd={...dense,label:'单双周',plan:{courses:[{...a,slots:[{...a.slots[0]!,weeks:[1]}]},
    lesson('B.03',1,1,'清水河品A301',[2])]}};
  assert.equal(rankPlans([odd,dense],'考研优先').leaders[0]?.item,odd);
  assert.equal(readPlans(packPlans({active:odd,saved:[dense],preference:'科研优先'})).preference,'科研优先');
});
