import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext, Script } from 'node:vm';
import { studio } from '../src/ui/studio.js';
import { lifeInsights } from '../src/ui/lifeInsights.js';

const point=(name:string,site='qsh')=>({name,site,meters:750,buffer:5,ride:false});
const a=point('品学楼 A'),b=point('立人楼'),c=point('二教','sh');
const day='2026-12-23';
const event=(place:string,from:string,to:string,kind='课程',date=day)=>({kind,place,from,to,date});
const morning=event('清水河校区品学楼A101','08:30','10:05');
const exam=event('立人楼308 座位 26','10:20','12:20','考试');
function model(places=[a,b,c], nowTime='08:00'){
  const prefs={myPlaces:places,holiday:'',transit:60};
  const api=runInNewContext(
    lifeInsights.slice(lifeInsights.indexOf('function tripAdvice'),lifeInsights.indexOf('function tripPlanner'))+
    studio.slice(studio.indexOf('const atlasLabel='),studio.indexOf('function sceneHome'))+
    ';({atlasDay,atlasTransfer,atlasSpot,atlasSetLeg,departureOf,atlasLeg})',{
      siteNames:{qsh:'清水河',sh:'沙河'}, nowDay:day, nowTime,prefs,
      minute:(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3,5)),
      clock:(m:number)=>[Math.floor(m/60),m%60].map(v=>String(v).padStart(2,'0')).join(':'),
      shuttleTimes:{'qsh-sh':{workday:['10:00','10:30','11:00'],weekend:['09:00']},
        'sh-qsh':{workday:['10:15','11:00']}},
      busDayType:()=> 'workday'
    });
  return {api,prefs};
}
test('校园地图按校区、最长楼名前缀与教室号匹配，考试座位不进入地点',()=>{
  new Script(studio);
  const {api}=model([a,b,point('品学楼'),point('立人楼','sh'),point('教学楼101')]);
  assert.equal(api.atlasSpot(morning).place,a);
  assert.equal(api.atlasSpot(exam).name,'立人楼308');
  assert.equal(api.atlasSpot(exam).place,undefined);
  assert.equal(api.atlasSpot({...exam,place:'清水河立人楼308'}).place,b);
  assert.equal(api.atlasSpot({place:'教学楼1010'}).place,undefined);
  assert.equal(api.atlasSpot({place:'清水河与沙河'}).site,'');
});
test('相邻课次与考试共用双向距离，修改与移除生效，不混用常用起点',()=>{
  const {api,prefs}=model();
  assert.equal(api.atlasTransfer(morning,exam).missing,true);
  prefs.myPlaces=api.atlasSetLeg(prefs.myPlaces,a,b,{meters:751,buffer:5,ride:false});
  const rows=api.atlasDay([exam,event('二教','09:05','09:20','作业'),morning,{...exam,date:'2026-12-24'}],day);
  assert.equal(rows.length,2);
  assert.match(rows[0].detail,/08:15 出发/);
  assert.equal(rows[1].spare,-1);
  assert.match(rows[1].detail,/10:04 出发/);
  const [x,y]=prefs.myPlaces;
  prefs.myPlaces=api.atlasSetLeg(prefs.myPlaces,y,x,{meters:800,buffer:1,ride:true});
  assert.equal(api.atlasTransfer(morning,exam).spare,10);
  assert.match(api.atlasTransfer(morning,exam).title,/10:15/);
  assert.equal(api.atlasTransfer(exam,{...morning,from:'12:30'}).spare,5);
  prefs.myPlaces=api.atlasSetLeg(prefs.myPlaces,prefs.myPlaces[0],prefs.myPlaces[1],null);
  assert.equal(api.atlasTransfer(morning,exam).missing,true);
  assert.equal(api.atlasTransfer(morning,{...exam,from:'10:00'}).status,'late');
  assert.equal(api.atlasTransfer(morning,{...exam,place:''}).status,'pending');
  assert.match(api.atlasTransfer(morning,{...exam,date:'2026-12-24'}).detail,/10:05 出发/);
});
test('跨校区仅使用相应方向和日期的参考班次，错过班次不再推荐',()=>{
  const {api,prefs}=model();
  const other=event('沙河二教','11:45','12:45','考试');
  assert.equal(api.atlasTransfer(morning,other).title,'最晚乘 10:30 班车');
  assert.equal(api.atlasTransfer({...morning,place:'二教'},{...other,place:'清水河立人楼'}).title,'最晚乘 10:15 班车');
  prefs.holiday=day;
  assert.equal(api.atlasTransfer(morning,other).status,'late');
  assert.equal(model([a,b,c],'10:35').api.atlasTransfer(morning,other).status,'late');
  assert.throws(()=>api.atlasSetLeg(prefs.myPlaces,a,c,{meters:1200,buffer:3}));
  assert.throws(()=>api.atlasSetLeg(prefs.myPlaces,a,a,{meters:800,buffer:5}));
  assert.throws(()=>api.atlasSetLeg(prefs.myPlaces,a,b,{meters:-1,buffer:5}));
});
