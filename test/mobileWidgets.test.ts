import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { mobileWidgets } from '../src/ui/mobileWidgets.js';

const now = Date.parse('2026-01-09T10:00:00+08:00');
const items = [
  { kind: '课程', from: '08:00', date: '2026-01-09', name: '早课' },
  { kind: '课程', from: '11:00', date: '2026-01-09', name: '下一节课', teacher: '教师姓名' },
  { kind: '作业', from: '15:00', date: '2026-01-09', name: '个人任务' },
  { kind: '作业', from: '16:00', date: '2026-01-09', done: true },
  { kind: '课程', from: '07:00', date: '2026-01-10', name: '早课' },
  { kind: '考试', from: '14:00', date: '2026-01-12', name: '模拟考试', place: '教学楼 座位 20' },
  { kind: '课程', from: '11:00', date: '2026-02-02', name: '远期课程' },
];

function prepare(options: Record<string,boolean> = {widget: true, notify: true}, hidden = false) {
  const data = runInNewContext(mobileWidgets + '\n JSON.stringify(phoneSnapshot(items, options, now))', {
    $: () => null, when: (day:string,time:string) => Date.parse(day + 'T' + time + ':00+08:00'),
    stamps: { schedule: 123, exams: 456 }, layout: { private: hidden }, prefs: {},
    state: { brief: { principal: '账号', power: {remainingEnergyKwh: 78.5}, ecard: {balanceCny: 14.3} } },
    items, options, now,
  });
  return JSON.parse(data);
}

it('mobile widget shares only display fields, strips task text and seats, and keeps today’s earlier classes', () => {
  const data = prepare();
  assert.equal(data.balance,'14.30');
  assert.equal(data.power,'78.5');
  assert.equal(data.events.length,5);
  assert.equal(data.events[0].name, '早课');
  assert.equal(data.events.at(-1).place, '教学楼');
  assert.equal(data.examsAt,456);
  assert.doesNotMatch(JSON.stringify(data), /个人任务|账号|座位|教师姓名|远期课程/);
});

it('reminders respect Beijing quiet hours, completion, both exam offsets and the rolling seven-day window', () => {
  const data = prepare({notify:true, widget:true},true);
  assert.deepEqual(data.events,[]);
  assert.equal(data.widget,false);
  assert.equal(data.balance,'');
  assert.equal(data.scheduleAt,0);
  assert.deepEqual(data.alarms.map((a:{at:number})=>(a.at - now)/60000),[45,240,3120,4440]);
  assert.doesNotMatch(JSON.stringify(data), /教学楼|个人任务|账号|模拟考试|下一节课/);
  assert.deepEqual(prepare({}).alarms,[]);
});

it('account reset clears widgets and native alarms immediately without forwarding the owner or course details', () => {
  const events: Record<string,(e?:unknown)=>void> = {};
  const addEventListener = (k:string, fn:(e?:unknown)=>void) => { events[k] = fn; };
  const messages:string[] = [];
  runInNewContext(mobileWidgets, {
    $: () => ({}), window:{addEventListener}, document:{addEventListener}, location:{origin:'http://127.0.0.1'},
    owner:'test-owner', state:{brief:{}}, layout:{}, prefs:{}, setTimeout, clearTimeout, index:items, stamps:{},
    read: () => ({notify:true,widget:true}),
  });
  const port = {postMessage:(message:string)=>messages.push(message)};
  events.message!({ data:'campus-reminders', ports:[port], origin:'https://example.org' });
  events['selection-reset']!();
  assert.equal(messages.length,0);
  events.message!({ data:'campus-reminders', ports:[port], origin:'null' });
  events['selection-reset']!();
  assert.equal(messages.length,1);
  const reset = JSON.parse(messages[0]!);
  assert.equal(reset.widget,false);
  assert.deepEqual(reset.events,[]);
  assert.deepEqual(reset.alarms,[]);
  assert.doesNotMatch(messages[0]!, /test-owner/);
});

it('iPhone sends widgets separately from alarms and clears the shared snapshot on privacy, reset and sign-out', () => {
  const messages: {topic:string;payload:string}[] = [];
  const events: Record<string,()=>void> = {};
  const addEventListener = (k:string,fn:()=>void) => { events[k] = fn; };
  const bridge = { async postMessage(message:{topic:string;payload:string}) {
    messages.push(message);
    return true;
  } };
  const layout = { private:false };
  const state = {brief:{power:{remainingEnergyKwh: 33}, ecard:{balanceCny:21}},health:'active'};
  const context = {
    $: () => ({}), window:{addEventListener,webkit:{messageHandlers:{campus:bridge}}}, document:{addEventListener},
    owner:'test-owner', state,layout,prefs:{},setTimeout,clearTimeout,index:items,stamps:{schedule:123},
    when:(day:string,time:string)=>Date.parse(day+'T'+time+':00+08:00'),
    Date:class extends Date { static override now() { return now; } },
    read:()=>({notify:true,widget:true}),
  };
  const controls = runInNewContext(mobileWidgets + '\n({sendPhoneSnapshot,scheduleMobileWidgets})',context);
  controls.sendPhoneSnapshot(false);
  const data=messages.find(m=>m.topic==='campus-widget')!.payload;
  assert.match(data,/下一节课/);
  assert.doesNotMatch(data,/test-owner|账号|教师姓名|个人任务|座位|alarms/);
  assert.doesNotMatch(messages.find(m=>m.topic==='campus-reminders')!.payload,/balance|place|name|下一节课/);
  layout.private=true;
  controls.scheduleMobileWidgets();
  assert.deepEqual(messages.filter(m=>m.topic==='campus-widget').map(m=>m.payload),[data,'clear']);
  layout.private=false;
  controls.sendPhoneSnapshot(false);
  events['selection-reset']!();
  controls.sendPhoneSnapshot(false);
  state.health='signed-out';
  events['mobile-account-cleared']!();
  assert.deepEqual(messages.filter(m=>m.topic==='campus-widget').map(m=>m.payload),[data,'clear',data,'clear',data,'clear']);
  assert.deepEqual(JSON.parse(messages.at(-1)!.payload),{alarms:[]});
});

it('background refill is optional, time-only, bounded, and leaves the seven-day schedule intact', () => {
  const data = prepare({notify:true,extend:true},true);
  assert.equal(data.alarms.length,4);
  assert.equal(data.reserve.length,1);
  assert.equal(data.reserve[0].kind,'class');
  assert.deepEqual(Object.keys(data.reserve[0]).sort(),['at','kind','start']);
  assert.ok(data.reserve[0].at > now + 7*86400000);
  assert.equal(prepare({notify:true}).reserve,undefined);
  assert.deepEqual(prepare({extend:true}).reserve,[]);
});

it('mobile reminder planning caps the rolling queue and keeps alarm times unique', () => {
  const many = Array.from({length:400},(_,n) => {
    const t = new Date(now + 8*3600000 + (n+20)*60000).toISOString();
    return {kind:'课程',from:t.slice(11,16),date:t.slice(0,10),name:'本地内容'};
  });
  const data = JSON.parse(runInNewContext(mobileWidgets + '\n JSON.stringify(phoneSnapshot(items, options, now))', {
    $: () => null, when:(day:string,time:string)=>Date.parse(day+'T'+time+':00+08:00'),
    layout:{private:true},prefs:{},state:{brief:{}},items:many.concat(many),options:{notify:true,extend:true},now,
  }));
  assert.equal(data.alarms.length,60);
  assert.equal(data.reserve.length,300);
  assert.equal(new Set([...data.alarms,...data.reserve].map(a => a.at)).size,360);
  assert.doesNotMatch(JSON.stringify(data),/本地内容/);
});
