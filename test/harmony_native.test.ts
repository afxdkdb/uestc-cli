import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { mobileWidgets } from '../src/ui/mobileWidgets.js';

const now = Date.parse('2026-03-01T08:00:00+08:00');
const hour = 3_600_000;
const origin = 'http://127.0.0.1';

it('accepts only the local HarmonyOS channel, uses the combined agenda and removes sensitive fields', () => {
  const handlers: Record<string,(e?:unknown)=>void> = {};
  const addEventListener = (event:string, fn:(e?:unknown)=>void) => { handlers[event] = fn; };
  const layout = {private:false};
  const messages: string[] = [];
  const port = {postMessage:(text:string) => messages.push(text)};
  const send = runInNewContext(mobileWidgets + '\nsendPhoneSnapshot', {
    $: () => ({}), window:{addEventListener}, document:{addEventListener}, location:{origin},
    state:{brief:{ecard:{balanceCny:44},power:{remainingEnergyKwh:21}}}, owner:'private-id',
    setTimeout, clearTimeout, layout, prefs:{}, index:[], stamps:{}, Date:class extends Date { static override now() {return now;} },
    read: () => ({notify:true,widget:true,extend:true}), when:()=>now+hour,
    agendaIndex:[{kind:'课程',name:'下一学期',place:'教学楼 座位 4',from:'09:00',teacher:'教师'}],
  });
  const channel = {data:'campus-harmony',ports:[port],origin};
  handlers.message!({...channel,origin:'https://example.org'});
  handlers.message!({...channel,source:{}});
  handlers.message!({...channel,ports:[port,port]});
  send(false);
  assert.equal(messages.length,0);
  handlers.message!(channel);
  send(false);
  const payload = JSON.parse(messages[0]!);
  assert.deepEqual(Object.keys(payload).sort(),['alarms','events','reserve','widget']);
  assert.equal(payload.events[0].name,'下一学期');
  assert.doesNotMatch(messages[0]!,/余额|power|教师|座位|private-id/);
  layout.private = true;
  send(false);
  assert.deepEqual(JSON.parse(messages[1]!).events,[]);
  handlers['mobile-account-cleared']!();
  assert.deepEqual(JSON.parse(messages[2]!),{widget:false,events:[],alarms:[]});
});

// Run the ArkTS data logic against fake system services. DevEco separately
// compiles the UI, kit interfaces, manifest, and actual on-device extensions.
function native(kit: Record<string,unknown> = {}) {
  const store = new Map<string,unknown>();
  const db = {
    getSync:(key:string, fallback:unknown)=>store.get(key) ?? fallback,
    hasSync:(key:string)=>store.has(key),
    putSync:(key:string, value:unknown)=>store.set(key,value),
    deleteSync:(key:string)=>store.delete(key),
    flushSync:()=>{},
  };
  const file = (name: string) => readFileSync(
    new URL('../../scripts/harmony/project/entry/src/main/ets/native/'+name+'.ets', import.meta.url),'utf8'
  ).replace(/^import .+$/gm,'');
  const js = transpileModule(['LocalData','Cards','Alarms','Calendar'].map(file).join('\n'), {
    compilerOptions:{module:ModuleKind.CommonJS,target:ScriptTarget.ES2022},
  }).outputText;
  const ops = runInNewContext(js + '\nexports', {
    exports:{}, Date:class extends Date { static override now() {return now;} },
    preferences:{getPreferencesSync:()=>db}, formBindingData:{createFormBindingData:(card:unknown)=>card},
    ...kit,
  });
  return {store,ops};
}

it('routes only the six supported native destinations and constrains launcher shortcuts', () => {
  const {ops}=native();
  const shortcuts=JSON.parse(readFileSync(new URL('../../scripts/harmony/project/entry/src/main/resources/base/profile/shortcuts.json',import.meta.url),'utf8'));
  assert.equal(shortcuts.shortcuts.length,4);
  for(const item of shortcuts.shortcuts)assert.equal(ops.isCampusShortcut(item.wants[0].parameters.campusTarget),true);
  for(const key of ['plan','revision','room','knowledge','degree','todos'])assert.equal(ops.isCampusShortcut(key),true);
  for(const key of ['','other','todos?x=1','profile','knowledge/','toString'])assert.equal(ops.isCampusShortcut(key),false);
});

it('displays the nearest dated class or exam, omits personal task names, clears details on opt-out', () => {
  const {ops,store} = native();
  const events = [
    {kind:'task',start:now+hour,name:'仅本人可见'},
    {kind:'exam',start:now+2*hour,name:'模拟考试',place:'A 座位 6'},
    {kind:'class',start:now+4*hour,name:'课程'},
  ];
  ops.saveWidget({}, {widget:true,events});
  const card = ops.renderCard({});
  assert.equal(card.title,'模拟考试');
  assert.equal(card.time,'03/01 10:00');
  assert.equal(card.detail,'A · 待办 1');
  assert.equal(card.examTime,'03/01 10:00');
  assert.equal(card.examPlace,'A');
  assert.equal(card.later,'03/01 12:00  课程');
  assert.equal(card.following,'');
  assert.doesNotMatch(JSON.stringify(store.get('events')), /仅本人可见|座位/);
  ops.saveWidget({}, {widget:false,events});
  assert.equal(store.has('events'),false);
  assert.equal(ops.renderCard({}).time,'未开启');
  assert.equal(ops.renderCard({}).examTime,'未开启');
  assert.equal(ops.renderCard({}).later,'');
});

it('limits timer slots, preserves unrelated reminders, retries cancellation, and never saves task content', async () => {
  let failCancel = false;
  let jobs = 0;
  const active = new Map<number,unknown>([[0,{groupId:'other'}]]);
  const {ops,store} = native({
    notificationManager:{isNotificationEnabled:async()=>true},
    reminderAgentManager:{
      ReminderType:{REMINDER_TYPE_TIMER:1},
      getAllValidReminders:async()=>Array.from(active,([reminderId,reminderReq])=>({reminderId,reminderReq})),
      publishReminder:async(req:unknown)=>active.set(active.size,req),
      cancelReminder:async(id:number)=>{ if (failCancel) throw Error('temporary'); active.delete(id); },
    },
    workScheduler:{
      obtainAllWorks:async()=>jobs ? [{workId:221}] : [],
      startWork:()=>{jobs++;}, stopWork:()=>{jobs=0;},
    },
  });
  const alarms = Array.from({length:32},(_,n)=>({at:now+(n+1)*hour,start:now+(n+2)*hour,kind:n===0?'exam':'task',depart:true,name:'个人事项'}));
  await ops.receiveAlarms({}, {alarms,reserve:[{at:now+10*24*hour,kind:'class'}]});
  await ops.applyAlarms({});
  assert.equal(jobs,1);
  assert.equal(active.size,31);
  assert.match((active.get(1) as {content:string}).content,/北京时间 03\/01 10:00/);
  assert.match((active.get(1) as {title:string}).title,/出发提醒/);
  assert.doesNotMatch((active.get(2) as {title:string}).title,/出发提醒/);
  assert.doesNotMatch(JSON.stringify([store.get('alarms'),...active.values()]), /个人事项/);
  failCancel = true;
  await assert.rejects(ops.receiveAlarms({}, {alarms:[]}));
  assert.equal(jobs,0);
  assert.equal(store.has('alarms'),false);
  failCancel = false;
  await ops.receiveAlarms({}, {alarms:[]});
  assert.deepEqual([...active.keys()],[0]);
});

it('edits only matching calendar entries, avoids deleting stale entries on write failure, rejects invalid ranges', async () => {
  const account = 'a'.repeat(32);
  const start = now-8*hour;
  const prefix = 'io.github.uestccli.campus.'+account+'.';
  const calls: string[] = [];
  const rows = [prefix+'a'.repeat(32),prefix+'b'.repeat(32),'unrelated',
    prefix.replace(account,'c'.repeat(32))+'b'.repeat(32)].map((identifier,id)=>({identifier,id,startTime:now}));
  const calendar = {
    getEvents:async()=>rows, updateEvent:async(row:{id:number})=>calls.push('update:'+row.id),
    addEvent:async()=>{throw Error('write failed');},
    deleteEvents:async(ids:number[])=>calls.push('delete:'+ids.join(',')),
  };
  const {ops} = native({
    abilityAccessCtrl:{createAtManager:()=>({requestPermissionsFromUser:async()=>({authResults:[0,0]})})},
    calendarManager:{getCalendarManager:()=>({getCalendar:async()=>calendar}),EventType:{NORMAL:0},
      EventFilter:{filterByTime:()=>({})}},
  });
  const item = {key:'a'.repeat(32),title:'计算机网络',place:'教学楼',from:now,to:now+hour};
  const request = {op:'calendar',start,end:start+30*24*hour,account,events:[item]};
  assert.equal(await ops.editCalendar({}, {...request,end:now}),false);
  assert.equal(await ops.editCalendar({}, {...request,account:'invalid'}),false);
  await assert.rejects(ops.editCalendar({}, {...request,events:[{...item,key:'e'.repeat(32)}]}));
  assert.deepEqual(calls,[]);
  assert.equal(await ops.editCalendar({}, request),true);
  assert.deepEqual(calls,['update:0','delete:1']);
  await ops.editCalendar({}, {...request,op:'clear',events:[]});
  assert.equal(calls.at(-1),'delete:0,1');
});
