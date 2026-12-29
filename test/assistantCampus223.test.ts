import { it } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { assistantCampus } from '../src/ui/assistantCampus.js';
import { spending } from '../src/ui/spending.js';

type Fact={title:string;text:string;share:boolean};
function fixture(reply:(url:URL)=>unknown) {
  const calls:URL[]=[];
  const layout={private:false};
  const state={brief:{principal:'fixture'},courses:[{courseCode:'CS1001.02',courseName:'数据结构'}]};
  const prefs={roomHolds:[{date:'2027-01-06',name:'品学楼C205',campus:'清水河',start:7,end:7}]};
  const dayOf=(d:Date)=>d.toISOString().slice(0,10);
  const world={
    layout,state,prefs,panels:{},bills:[],URLSearchParams,dayOf,
    nowDay:'2027-01-06',nowTime:'09:30',owner:'fixture',
    gradeText:(s:unknown)=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,''),
    numeric:(n:unknown)=>/^\d+(\.\d+)?$/.test(String(n))?Number(n):null,
    money:(n:number)=>'¥ '+n.toFixed(2),weekDay:()=>2,
    dayShift:(day:string,n:number)=>dayOf(new Date(Date.parse(day+'T00:00:00Z')+86400000*n)),
    PERIODS:['08:30','09:20','10:20','11:10','14:30','15:20','16:20','17:10','19:30','20:20','21:10','22:00']
      .map((t,i)=>[i+1,t]),
    minute:(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3)),
    clock:(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),
    apiGet:(s:string)=>{
      const url=new URL(s,'https://example.org/');
      calls.push(url);
      return reply(url);
    },
  };
  const ask=runInNewContext(spending+'\n'+assistantCampus+'\ncampusFacts',world) as
    (q:string,scope:string,signal:AbortSignal)=>Promise<Fact[]>;
  return {calls,layout,ask:(q:string)=>ask(q,'auto',new AbortController().signal)};
}

it('limits drop advice to the named module and never subtracts credits already earned',async()=>{
  const target={code:'CS1001',name:'数据结构',group:'专业必修',credits:'3',passed:'否'};
  const data={courses:[target,{...target,code:'CS2002',name:'应急实践'}],
    summary:{requiredCredits:140,earnedCredits:120},groups:[{title:'专业必修',earnedCredits:'21',requiredCredits:'24'}]};
  const {ask,calls}=fixture(()=>data);
  const q='如果我退掉数据结构课会影响毕业吗？';
  const [fact]=await ask(q);
  assert.ok(fact);
  assert.match(fact.text,/总缺口可降至 17 学分.+退掉后仍差 20 学分/);
  assert.match(fact.text,/所属模块还差 3 学分/);
  assert.match(fact.text,/必修，退课有毕业风险/);
  assert.doesNotMatch(fact.text,/应急实践/);
  target.passed='是';
  assert.doesNotMatch((await ask(q))[0]!.text,/缺口可降至/);
  assert.match((await ask('退掉未知课程会影响毕业吗'))[0]!.text,/准确课号/);
  assert.deepEqual(calls.map(r=>r.pathname),Array(3).fill('/api/campus/plan'));
});

it('checks every overlapping section for a continuous block including local holds',async()=>{
  const room=(name:string,extra={})=>({教室名称:name,校区:'清水河',状态:'未排课',...extra});
  const {ask,calls}=fixture(()=>({rooms:[room('品学楼C201'),room('品C202',{有课节次:'3,6'}),
    room('品学楼C203',{借用节次:'8'}),room('品C204',{状态:'未知'}),room('品C205'),room('品A206')]}));
  const [fact]=await ask('找一个今天下午能连续自习四小时的品 C 教室');
  assert.equal(calls.length,1);
  assert.equal(calls[0]!.pathname,'/api/campus/rooms');
  assert.equal(calls[0]!.searchParams.get('sections'),'5-8');
  assert.equal(calls[0]!.searchParams.get('date'),'2027-01-06');
  assert.ok(fact);
  assert.equal(fact.share,false);
  assert.match(fact.text,/14:00–18:00/);
  assert.match(fact.text,/品学楼C201/);
  assert.doesNotMatch(fact.text,/[CA]20[2-6]/);
  assert.match(fact.text,/无法保证连续开放/);
  assert.match((await ask('找今天下午连续自习6小时的品C教室'))[0]!.text,/调整日期/);
  assert.equal(calls.length,1);
});

it('compares known spending for matching calendar dates across years and excludes incoming transactions',async()=>{
  const cost=(日期:string,金额:number,商户:string,交易类型='消费')=>({日期,金额,商户,交易类型});
  const {ask,calls}=fixture(url=>({
    recentOnly:true,
    bills:url.searchParams.get('from')==='2027-01-01'?
      [cost('2027-01-02',18,'示例食堂'),cost('2027-01-02',300,'食堂','退款'),cost('2027-01-04',99,'便利店')]:
      [cost('2026-12-02',12,'食堂'),cost('2026-12-02',2,'打印'),cost('2026-12-30',90,'便利店')],
  }));
  const [fact]=await ask('分析我这个月为什么消费比上个月高');
  assert.deepEqual(calls.map(r=>r.searchParams.get('to')),['2027-01-06','2026-12-06']);
  assert.ok(fact);
  assert.match(fact.text,/增加 ¥ 4.00/);
  assert.match(fact.text,/餐饮多支出 ¥ 6.00/);
  assert.match(fact.text,/学习少支出 ¥ 2.00/);
  assert.match(fact.text,/缺失日期不补零/);
  assert.doesNotMatch(fact.text,/示例食堂|99.00|便利店/);
});

it('stops when privacy is enabled and does not claim an increase if prior records are missing',async()=>{
  const {ask,calls,layout}=fixture(()=>({bills:[]}));
  const q='分析我这个月为什么消费比上个月高';
  assert.match((await ask(q))[0]!.text,/无法核实/);
  layout.private=true;
  assert.equal((await ask(q)).length,0);
  assert.equal(calls.length,2);
  const request=fixture(()=>{request.layout.private=true;return {bills:[]};});
  assert.equal((await request.ask(q)).length,0);
  assert.equal(request.calls.length,1);
});
