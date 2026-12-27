import { webcrypto } from 'node:crypto';
import { deviceSync } from '../src/ui/deviceSync.js';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { editBoard, joinBoard, startDorm, validBoard, dormTotals, removeAttendee } from '../src/modules/studyRoom.js';
import { dataTools } from '../src/ui/dataTools.js';

const rules = runInNewContext(dataTools + '\n({taskGraphError,taskDates,taskQuadrant,noticeTaskMatch,portableDiff,mergePortable,backupKeys})',{
  panels:{},
  dayShift:(day:string,n:number)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10),
  weekDay:(day:string)=>(new Date(day).getUTCDay()+6)%7
});
const date='2028-02-29';
it('splits integer cents among selected dorm residents and posts a repayment only once after acceptance',()=>{
  const b=startDorm();
  joinBoard(b,1);joinBoard(b,2);
  const record=(by:number,bill:object)=>editBoard(b,by,{op:'record',text:'宿舍',date,bill});
  assert.ok(record(1,{kind:'pay',cents:100,split:[2,0,1]}));
  assert.ok(record(0,{kind:'power',units:6.7}));
  assert.ok(record(2,{kind:'settle',cents:33,recipient:1,accepted:true}));
  assert.deepEqual([...dormTotals(b).net.values()],[-34,67,-33]);
  for(const sender of [0,2,9])assert.equal(editBoard(b,sender,{op:'accept',id:2}),false);
  assert.equal(editBoard(b,1,{op:'accept',id:2}),true);
  assert.equal(editBoard(b,1,{op:'accept',id:2}),false);
  assert.equal(editBoard(b,2,{op:'cancel',id:2}),false);
  const tally=dormTotals(b);
  assert.equal(tally.power,6.7);
  assert.equal(tally.paid,100);
  assert.deepEqual([...tally.net.values()],[-34,34,0]);
  assert.ok(validBoard(structuredClone(b)));
  assert.equal(removeAttendee(b,1),false);
  assert.equal(record(0,{kind:'pay',cents:1.1,split:[1]}),false);
  assert.equal(record(0,{kind:'pay',cents:1,split:[1,1]}),false);
  assert.equal(record(0,{kind:'pay',cents:1,split:[1,42]}),false);
  assert.equal(record(0,{kind:'power',units:-5}),false);
  assert.equal(record(0,{kind:'settle',cents:1,recipient:0}),false);
});
it('rejects unknown pairing fields in restored rooms and limits task assignment and completion to the relevant members',()=>{
  const b=startDorm();
  joinBoard(b,1);joinBoard(b,2);joinBoard(b,3);
  assert.equal(editBoard(b,1,{op:'rename',name:'星光'}),true);
  assert.equal(editBoard(b,2,{op:'rename',name:'星光'}),false);
  assert.equal(editBoard(b,1,{op:'add',text:'备好物品'}),true);
  const assignment={op:'assign',id:0,kind:'purchase',due:date,assignee:2};
  assert.equal(editBoard(b,3,assignment),false);
  assert.equal(editBoard(b,1,{...assignment,due:'2027-02-29'}),false);
  assert.equal(editBoard(b,1,{...assignment,assignee:7}),false);
  assert.equal(editBoard(b,1,assignment),true);
  assert.equal(editBoard(b,3,{op:'mark',id:0,done:true}),false);
  assert.equal(editBoard(b,2,{op:'mark',id:0,done:true}),true);
  assert.equal(removeAttendee(b,2),false);
  assert.equal(removeAttendee(b,3),true);
  assert.ok(validBoard(JSON.parse(JSON.stringify(b))));
  assert.equal(validBoard({...b,sdp:'private'}),false);
  assert.equal(validBoard({...b,tasks:[{...b.tasks[0],unknown:'value'}]}),false);
  assert.equal(rules.backupKeys.includes('roomHistory'),false);
});
it('handles weekends, leap months, original month anchors and bounded repeat dates',()=>{
  assert.equal(rules.taskDates('2028-01-31','month',4).join(','),'2028-01-31,2028-02-29,2028-03-31,2028-04-30');
  assert.equal(rules.taskDates('2028-03-03','weekday',3).join(','),'2028-03-03,2028-03-06,2028-03-07');
  assert.equal(rules.taskDates('2028-02-29','week',2)[1],'2028-03-07');
  assert.throws(()=>rules.taskDates('2099-12-31','day',2));
  assert.throws(()=>rules.taskDates(date,'day',53));
  assert.throws(()=>rules.taskDates(date,'week',3.2));
  assert.equal(rules.taskQuadrant({id:'a',date,priority:'high'},date),0);
  assert.equal(rules.taskQuadrant({id:'b',date,priority:'high',urgency:'later'},date),1);
  assert.equal(rules.taskQuadrant({id:'c',date},date),2);
  assert.equal(rules.taskQuadrant({id:'d',date},'2028-02-28'),3);
});
it('checks task dependency graphs before finishing tasks, reopening a prerequisite or applying mixed restores',()=>{
  const a={id:'a',done:false}, b={id:'b',done:false,dependsOn:['a']};
  const issue=rules.taskGraphError;
  assert.equal(issue([a,b]),'');
  assert.match(issue([b]),/缺失/);
  assert.match(issue([a,{...b,done:true}]),/前置/);
  assert.match(issue([{...a,dependsOn:['b']},b]),/循环/);
  assert.match(issue([{...a,subtasks:[{name:'read',done:false}],done:true}]),/子任务/);
  assert.equal(issue([{...a,done:true},{...b,done:true}]),'');
  const source={tasks:[a,b]}, target={tasks:[{...a,dependsOn:['b']},{id:'b'}]};
  const choices=rules.portableDiff(source,target);
  choices[0].side='remote';
  assert.throws(()=>rules.mergePortable(source,target,{choices}),/dependencies/);
});
it('identifies unique notice extensions, keeps manual rescheduling and avoids merging multiple deadlines',()=>{
  const task={id:'a',sourceWhen:date+' 09:30',notice:'notice',date:'2028-03-05',kind:'作业',from:'07:30'};
  const source={key:'notice'}, deadline={type:'截止',date,from:'09:30'};
  const match=rules.noticeTaskMatch;
  assert.equal(match([task],source,deadline,true).change,false);
  const changed={...deadline,date:'2028-03-09'};
  assert.equal(match([task],source,changed,true).change,true);
  assert.equal(match([task],source,changed,false),null);
  assert.equal(match([task],{key:'other'},changed,true),null);
  assert.equal(match([task,{...task,id:'b'}],source,changed,true),null);
});
it('chooses individual records, including local-only deletes, without syncing derived fields or modifying unrelated data',()=>{
  const local={
    tasks:[{id:'a',name:'local',conflict:true},{id:'b',name:'unchanged',conflict:false}],
    courseNotes:{abc:{notes:'keep'},def:{notes:'remove'}}, budget:80, locked:'private'
  };
  const incoming={
    tasks:[{id:'a',name:'remote'},{id:'b',name:'unchanged'},{id:'c',name:'new'}],
    courseNotes:{abc:{notes:'cloud'}}, budget:55, locked:'never'
  };
  const choices=rules.portableDiff(local,incoming);
  assert.equal(choices.length,5);
  for(const row of choices)if(row.key==='tasks'||row.id==='def')row.side='remote';
  const next=rules.mergePortable(local,incoming,{choices});
  assert.equal(next.locked,'private');
  assert.equal(next.budget,80);
  assert.equal(next.tasks[0].name,'remote');
  assert.equal(next.tasks.length,3);
  assert.equal(next.courseNotes.abc.notes,'keep');
  assert.equal(next.courseNotes.def,undefined);
  assert.equal(local.tasks[0]?.name,'local');
  assert.equal(local.courseNotes.def.notes,'remove');
});

it('rejects a changed encrypted snapshot, damaged fields, duplicate ids and invalid dependency graphs before any restore',async()=>{
  const {sealPlans,recoverPlans}=runInNewContext(dataTools+'\n({sealPlans,recoverPlans})',{
    crypto:webcrypto,TextDecoder,TextEncoder,btoa,atob,panels:{},validTime:()=>true,examDate:()=>true
  });
  const phrase='fixture-only-encryption', owner='fixture';
  const original={tasks:[{id:'a',name:'first'}]};
  const signed=await sealPlans(phrase,owner,original);
  const copy={...signed,body:(signed.body[0]==='x'?'y':'x')+signed.body.slice(1)};
  await assert.rejects(recoverPlans(phrase,owner,copy));
  for(const damaged of [{budget:'abc'},{focusLog:{bad:'value'}},{tasks:[...original.tasks,...original.tasks]},
      {tasks:[{id:'a',name:'broken',dependsOn:['missing']}]}]){
    const archive=await sealPlans(phrase,owner,damaged);
    await assert.rejects(recoverPlans(phrase,owner,archive));
  }
});
it('prevents stale draft writes and restores the previous draft if storing preferences fails',async()=>{
  for(const fail of ['stale','disk','race','none']){
    let saved={n:1},writes=0;
    const local={budget:80};
    const context={
      owner:'account',panels:{},queueMicrotask,prefs:local,document:new EventTarget(),window:new EventTarget(),Event,
      state:{health:'active'},layout:{private:false},vault:null,
      $:()=>null,makeIndex:()=>{},todayStrip:()=>{},scheduleTray:()=>{},
      store:()=>{writes++;return fail==='none';},
      digest:(text:string)=>text,
      fetch:async(_url:string,options:{body:string;headers:Record<string,string>})=>{
        assert.equal(options.headers['X-Selection-Owner'],'current');
        if(fail==='stale')saved={n:9};
        if(options.headers['X-Selection-Base']!==JSON.stringify(saved))return {ok:false};
        saved=JSON.parse(options.body);
        if(fail==='race')saved={n:7};
        return {ok:true,json:async()=>({ok:true})};
      }
    };
    const apply=runInNewContext(deviceSync+'\n()=>installDeviceVersion(owner,{budget:55},()=>true,{owner:"current",draft:{n:1}},{n:2})',context);
    if(fail==='none')await apply();else await assert.rejects(apply());
    assert.equal(context.prefs.budget,fail==='none'?55:80);
    assert.equal(writes,fail==='stale'?0:1);
    assert.equal(saved.n,fail==='stale'?9:fail==='race'?7:fail==='none'?2:1);
  }
});
