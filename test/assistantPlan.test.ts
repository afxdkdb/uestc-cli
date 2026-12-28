import { taskRules } from '../src/ui/taskRules.js';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { createAssistant } from '../src/ui/assistant.js';
import { assistantPlan } from '../src/ui/assistantPlan.js';
import { assistantCampus } from '../src/ui/assistantCampus.js';
import { planner } from '../src/ui/planner.js';
import { studyPlanner } from '../src/ui/studyPlanner.js';

it('accepts only complete numbered plans with consent and never streams instructions', async () => {
  let content: unknown = {steps:[{job:2,choice:1},{job:1,choice:2}]};
  let finish = 'stop', sent = 0, status = 200;
  const owner='fixture-owner';
  const record = {id:'local',enabled:true,analyze:false,model:'deepseek-flash',
    key:'sk-'+randomBytes(20).toString('hex')};
  const bot = createAssistant(async (url, init) => {
    sent++;
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const request=JSON.parse(String(init?.body));
    assert.equal(request.stream,false);
    assert.equal(request.response_format.type,'json_object');
    assert.ok(request.messages[0].content.includes('choice'));
    assert.ok(!JSON.stringify(request).includes(owner));
    return Response.json({choices:[{finish_reason:finish,message:{content:JSON.stringify(content)}}]}, {status});
  });
  const ask=(payload={})=>bot.request('client',owner,Buffer.from(JSON.stringify({
    op:'plan',owner,question:'帮我安排复习',context:'任务 1 备考，任务 2 待办',limits:[2,1],...payload,
  })),{load:()=>record,save:()=>{},forget:()=>{}},()=>assert.fail('no raw previews'));
  assert.ok(!('plan' in await ask()));
  record.analyze=true;
  record.id='changed';
  await assert.rejects(ask({owner:'different'}));
  await assert.rejects(ask({limits:[2,13]}));
  await assert.rejects(ask({limits:[]}));
  await assert.rejects(ask({context:''}));
  await ask({context:'测试学号 123456789'});
  assert.equal(sent,0);
  const result=await ask();
  assert.ok('plan' in result);
  assert.deepEqual(result.plan,content);
  finish='length';
  assert.ok(!('plan' in await ask()));
  finish='stop';
  for(content of [
    {steps:[{job:1,choice:1}]},
    {steps:[{job:1,choice:1},{job:1,choice:1}]},
    {steps:[{job:2,choice:1},{job:1,choice:1.5}]},
    {steps:[{job:2,choice:9},{job:1,choice:1}]},
    {steps:[{job:2,choice:1},{job:1,choice:1,url:'https://invalid.example/'}]},
    {steps:[{job:2,choice:1},{job:1,choice:1}], command:'other'},
    'not a plan',
  ]){
    const invalid=await ask();
    assert.ok(!('answer' in invalid)&&!('plan' in invalid));
  }
  status=402;
  const credit=await ask();
  assert.ok('insufficientBalance' in credit && credit.insufficientBalance && !credit.enabled);
  bot.clear();
});

// Exercise the dashboard's embedded planner and free-time calculation.
function check(script:string){
  const fixture=`
    const panels={}, state={brief:{principal:'local-only', displayName:'测试用户'}};
    let owner='account', vault=null;
    const nowDay='2026-12-23',nowTime='08:00';
    Date.now=()=>Date.parse(nowDay+'T08:00+08:00');
    const two=n=>String(n).padStart(2,'0');
    const dayShift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
    const weekDay=d=>(new Date(d+'T00:00:00Z').getUTCDay()+6)%7;
    const examDate=d=>d&&Number.isFinite(Date.parse(d))&&dayShift(d,0)===d;
    const minute=t=>+t.slice(0,2)*60 + +t.slice(3);
    const clock=m=>two(Math.floor(m/60))+':'+two(m%60);
    const task=(id,name,from,to)=>({kind:'其他',id,name,date:'2026-12-23',from,to,done:false});
    const prefs={tasks:[task('a','组会','09:00','10:00'),task('b','汇报','11:00','11:30'),task('c','测试用户','17:00','17:30')]};
    let index=[...prefs.tasks,{kind:'课程',name:'只在本机',date:'2026-12-24',from:'10:00',to:'11:00'},
      {kind:'考试',examId:'exam-only',name:'高数',date:'2026-12-27',from:'10:00',to:'12:00'}];
  `;
  return runInNewContext([fixture,taskRules,planner,studyPlanner,assistantCampus,assistantPlan,script].join('\n'),{assert,crypto:{randomUUID}});
}

it('coordinates new tasks, moves, completion and revision without sharing unrelated data or writing early',()=>{
  check(`
    const q='新增待办『交报告』明天 18:00；把『组会』移到后天 14:00；把『汇报』标为完成；安排未来三天的期末复习';
    const batch=taskPlan(q);
    assert.equal(batch.jobs.length,6);
    const summary=planSummary(batch.jobs,q);
    assert.ok(!/测试用户|只在本机|exam-only/.test(summary.context));
    const steps=batch.jobs.map((job,i)=>({job:i+1,choice:i===3?2:1})).reverse();
    const chosen=choosePlan(batch.jobs,{steps});
    assert.equal(chosen[0].job.action,'复习');
    const rows=applyPlan(batch,chosen);
    assert.equal(rows.length,7);
    assert.equal(rows[0].from,'14:00');
    assert.equal(rows[0].date,'2026-12-25');
    assert.equal(rows[0].to,'15:00');
    assert.equal(rows[1].done,true);
    assert.equal(rows.find(t=>t.name==='交报告').from,'18:00');
    assert.equal(rows.filter(t=>t.exam==='exam-only').length,3);
    assert.equal(prefs.tasks.length,3);
    assert.equal(prefs.tasks[1].done,false);
    assert.equal(choosePlan(batch.jobs,{steps,command:'anything'}),null);
    steps[0].choice=-1;
    assert.equal(choosePlan(batch.jobs,{steps}),null);
    owner='different';
    assert.equal(applyPlan(batch,chosen),null);
    owner='account';
    index.push({kind:'考试',date:'2026-12-25'});
    assert.equal(applyPlan(batch,chosen),null);
    index.pop();
    prefs.tasks[0].name='已更改';
    assert.equal(applyPlan(batch,chosen),null);
  `);
});

it('refuses ambiguous, invalid, overlapping or unsupported requests and solves safe combinations offline',()=>{
  check(`
    assert.equal(taskPlan('如何新增日程'),null);
    assert.equal(taskPlan('不要安排明天的复习'),null);
    for(const q of [
      '新增待办「迟到」今天 07:30','新增待办「汇报」明天 10:40','新增日程「汇报」明天 25:55',
      '把「只在本机」移到明天 20:00','新增日程「组会」明天 18:00；退课',
      '把「组会」改名为「会议」；把「组会」移到明天 18:00',
      '新增日程「组会」明天 18:00；说点别的','安排未来七天的复习并执行系统命令',
    ])assert.ok(taskPlan(q)?.error,q);
    const moved=taskPlan('把「组会」移到后天');
    assert.equal(moved.jobs[0].options[0].from,'09:00');
    const fixed=taskPlan('新增日程「讨论」2026-12-24 18:25-19:00');
    assert.equal(fixed.jobs[0].options[0].from,'18:25');
    assert.equal(fixed.jobs[0].options[0].to,'19:00');
    const conflict=taskPlan('新增日程「读书」明天 15:00；新增待办「交作业」明天 15:20');
    assert.equal(choosePlan(conflict.jobs),null);
    const group=taskPlan('新增日程「读书」明天下午；新增待办「交作业」明天 14:15；把「组会」改名为「会议」');
    const rejected=choosePlan(group.jobs,{steps:[{job:1,choice:1},{job:2,choice:1},{job:3,choice:1}]});
    assert.equal(rejected,null);
    const rows=applyPlan(group,choosePlan(group.jobs));
    assert.ok(rows.find(t=>t.name==='读书').from>'14:15');
    assert.equal(rows[0].name,'会议');
    prefs.tasks.push({...prefs.tasks[0],id:'other'});
    assert.ok(taskPlan('把「组会」改到明晚 18:00').error);
  `);
});

it('applies preview only after confirmation, rolls back on failure and refuses stale undo',()=>{
  check(`
    const inputs=[];const inp=()=>{const field={checked:true};inputs.push(field);return field;};const el=()=>card;
    const callbacks=new Map();
    const card={isConnected:true,append(){},replaceChildren(){}};
    const box=()=>card, node=()=>'', help=()=>'', updatesQuality=()=>'', flex=()=>'', $=()=>null;
    const btn=(label,fn)=>{callbacks.set(label,fn);return {};};
    todayStrip=()=>{};
    const redraw=()=>{},scheduleTray=()=>{},scheduleDeviceChange=()=>{};
    state.exams=[];
    const books=[], rebuildBooks=()=>{};
    let writes=0,success=true;
    let disk=JSON.parse(JSON.stringify(prefs));
    const read=()=>disk;
    const store=(k,v)=>{writes++;assert.equal(k,owner);if(success)disk=JSON.parse(JSON.stringify(v));return success;};
    const show=()=>previewPlan(taskPlan('把「组会」移到后天 14:00；把「汇报」标为完成'),card,()=>true);
    const confirm=()=>callbacks.get('确认应用 2 项')();
    const undo=()=>callbacks.get('撤销本次修改')();
    show();
    assert.equal(writes,0);
    owner='changed';
    confirm();
    assert.equal(writes,0);
    owner='account';
    callbacks.get('取消')();
    assert.equal(writes,0);
    success=false;
    show();confirm();
    assert.equal(writes,1);
    assert.equal(prefs.tasks[1].done,false);
    success=true;
    show();confirm();
    assert.equal(writes,2);
    assert.equal(prefs.tasks[1].done,true);
    assert.equal(prefs.tasks[0].from,'14:00');
    undo();
    assert.equal(writes,3);
    assert.equal(prefs.tasks[1].done,false);
    assert.equal(prefs.tasks[0].from,'09:00');
    show();
    inputs.at(-1).checked=false;
    inputs.at(-1).onchange();
    confirm();
    assert.equal(prefs.tasks[1].done,false);
    assert.equal(prefs.tasks[0].from,'14:00');
    prefs.tasks[0].name='编辑过';
    undo();
    assert.equal(writes,4);
    assert.equal(prefs.tasks[0].name,'编辑过');
    previewPlan(taskPlan('新增日程「报告」明天下午三点'),card,()=>true);
    disk.tasks[0].done=true;
    callbacks.get('确认添加 1 项')();
    assert.equal(writes,4);
  `);
});

it('respects study preferences, archived lessons and conflicts discovered after preview',()=>{
  check(`
    prefs.studyMemory={late:true,weekdays:true,minutes:45};
    agendaIndex=[...index,{kind:'课程',date:'2026-12-28',from:'10:00',to:'12:00',name:'跨学期课程'}];
    const batch=taskPlan('安排下周学习计划');
    assert.ok(batch.jobs,batch.error);
    assert.equal(batch.jobs.length,5);
    const picked=choosePlan(batch.jobs);
    for(const {task} of picked){
      assert.ok(task.from>='10:00');
      assert.equal(minute(task.to)-minute(task.from),45);
      if(task.date==='2026-12-28')assert.ok(task.from>='12:00');
    }
    assert.equal(applyPlan(batch,picked).length,prefs.tasks.length+5);
    agendaIndex.push({...picked[0].task,kind:'课程'});
    assert.equal(applyPlan(batch,picked),null);
  `);
});
