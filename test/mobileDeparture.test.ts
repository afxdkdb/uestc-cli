import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { mobileWidgets } from '../src/ui/mobileWidgets.js';

const now=Date.parse('2026-01-10T08:00:00+08:00');
const when=(day:string,time:string)=>Date.parse(day+'T'+time+':00+08:00');
const courses=[
  {kind:'课程',date:'2026-01-10',from:'09:00',name:'私人课程'},
  {kind:'考试',date:'2026-01-10',from:'14:00',name:'私人考试'},
  {kind:'作业',date:'2026-01-10',from:'17:00',id:'task',name:'私人作业'},
  {kind:'课程',date:'2026-01-11',from:'07:30',name:'私人早课'}
];

function schedule(options:Record<string,number|boolean>,items=courses, harmony=false){
  return JSON.parse(runInNewContext(mobileWidgets+
    '\nharmonyDevice=harmony;const diagnostic={};JSON.stringify({plan:phoneSnapshot(items,options,now,diagnostic),diagnostic})',
    {$:()=>null,when,now,layout:{private:true},prefs:{travel:35},state:{brief:{}},items,options,harmony}));
}
it('keeps departure alerts opt-in, honors quiet periods, and sends no details or diagnostics',()=>{
  const ordinary=schedule({notify:true});
  assert.equal(ordinary.plan.alarms.length,3);
  assert.doesNotMatch(JSON.stringify(ordinary.plan),/depart|私人/);
  const options={notify:true,depart:true,leaveClass:15};
  const {plan,diagnostic}=schedule(options);
  assert.equal(plan.alarms.length,4);
  assert.equal(diagnostic.quiet,1);
  assert.deepEqual(plan.alarms.map((a:{at:number;depart?:boolean})=>[(a.at-now)/60000,!!a.depart]),
    [[45,true],[240,false],[325,true],[480,false]]);
  assert.doesNotMatch(JSON.stringify(plan),/私人|quiet|overflow|merged|taskLead/);
  assert.deepEqual(schedule({...options,notify:false}).plan.alarms,[]);
  assert.deepEqual(schedule({...options,leaveClass:0,leaveExam:0}).plan,ordinary.plan);
});

it('distinguishes local suppression, duplicate time slots, queue caps, and optional reserve on HarmonyOS',()=>{
  const rows=Array.from({length:40},(_,i)=>({...courses[0]!,from:'09:'+String(i).padStart(2,'0')}));
  const {plan,diagnostic}=schedule({notify:true},[...rows,...rows],true);
  assert.equal(plan.alarms.length,30);
  assert.equal(plan.reserve,undefined);
  assert.deepEqual(diagnostic,{quiet:0,merged:40,overflow:10});
  const extended=schedule({notify:true,extend:true},rows,true);
  assert.equal(extended.plan.reserve.length,10);
  assert.equal(extended.diagnostic.overflow,0);
});
