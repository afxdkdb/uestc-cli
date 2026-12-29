import assert from 'node:assert/strict';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { growth } from '../src/ui/growth.js';
import { living } from '../src/ui/living.js';
import { personalArchive } from '../src/ui/personalArchive.js';
import { personalize } from '../src/ui/personalize.js';
import { dataTools } from '../src/ui/dataTools.js';

it('restores explicitly absent groups only on opted-in history entries',()=>{
  const {personalRestore}=tools();
  const old={personal:{pocket:[]}};
  assert.deepEqual(Object.keys(personalRestore(old,['house'])),[]);
  const before={...old,absentBeforeRestore:['house','pocket','other']};
  const restore=personalRestore(before,['house','pocket','other']);
  assert.ok(Object.hasOwn(restore,'house'));
  assert.equal(restore.house,undefined);
  assert.equal(restore.pocket.length,0);
  assert.equal(Object.hasOwn(restore,'other'),false);
  assert.deepEqual(Object.keys(personalRestore(before,[])),[]);
});

function tools() {
  return runInNewContext([growth,living,personalArchive,'({houseReport,mealSummary,personalSnapshot,personalRestore,growthTimeline})'].join('\n'),
    {nowDay:'2026-12-01',panels:{},structuredClone,URL,examDate:(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s),validTime:(s:string)=>/^\d\d:\d\d$/.test(s)});
}
it('personal migration is explicitly scoped, rejecting nested secrets, invalid links and references',()=>{
  const {personalSnapshot}=tools();
  const source={myPlaces:[{site:'qsh',name:'A',detail:'西门',ride:false,buffer:3,meters:null}],lifeLog:[],spendTarget:80,other:'local'};
  assert.deepEqual(Object.keys(personalSnapshot(source,[])),[]);
  assert.deepEqual(Object.keys(personalSnapshot(source,['myPlaces','other'])),['myPlaces']);
  assert.throws(()=>personalSnapshot({myPlaces:[{...source.myPlaces[0],extra:'unknown'}]},['myPlaces']));
  const r={id:'1',track:'job',stage:'已投递',title:'实习',kind:'简历版本',who:'',project:'',start:'2026-12-02',due:'2026-12-05',time:'13:00',note:'',check:[],url:'https://example.org/'};
  assert.equal(personalSnapshot({growth:[r]},['growth']).growth[0].title,'实习');
  assert.throws(()=>personalSnapshot({growth:[{...r,url:'file:///tmp'}]},['growth']));
  assert.throws(()=>personalSnapshot({house:{members:['a','b'],items:[{id:'a',date:'2026-12-01',by:'c',cents:300,note:'',type:'水费',people:['b']}]}},['house']));
});
it('splits integer cents, conserves payments and clears settlements without double counting',()=>{
  const {houseReport}=tools(),members=['张','赵','李'];
  const items=[{by:'张',type:'电费',cents:10001,people:members},{by:'赵',type:'采购',cents:31,people:members.slice(0,2)}];
  const first=houseReport(members,items);
  assert.equal(first.net.get('李'),-3333);
  assert.equal(first.total,10032);
  const closed=houseReport(members,[...items,...first.moves.map((v:object)=>({...v,type:'结算'}))]);
  assert.equal(closed.total,10032);
  assert.deepEqual([...closed.net.values()],[0,0,0]);
});
it('distinguishes unknown meal times and allocates timeline extents by calendar day',()=>{
  const {mealSummary,growthTimeline}=tools();
  const {totals}=mealSummary(['07:00','13:00','18:00',''].map(time=>({time,amt:110,cat:'餐饮',desc:'食堂'})));
  assert.deepEqual([...totals.keys()],['早餐','午餐','晚餐','时间未知']);
  assert.equal(growthTimeline([{start:'2026-12-02',due:'2026-12-05'}])[0].left,20);
});
it('resetting appearance preserves academic, project and household records',()=>{
  const noop=()=>{};
  const context={deskInfo:{},panels:{},state:{},layout:{},prefs:{merit:{school:'模拟'},growth:[],myPlaces:[],lifeLog:[],house:{},attendance:[],reminders:true},
    btn:(title:string,fn:()=>void)=>{if(title==='恢复默认')reset=fn;},inp:()=>({}),node:noop,flex:noop,box:noop,help:noop,save:noop,
    startFocusClock:noop,saveAppearance:noop,original:[],applyLessons:noop,makeIndex:noop,renderAll:noop,redraw:noop,confirm:()=>true};
  let reset:()=>void=()=>assert.fail('missing reset');
  runInNewContext(dataTools+'\n'+personalize.slice(personalize.indexOf('function dataSettings()'),personalize.indexOf('function heroStatus()'))+'\ndataSettings()',context);
  reset();
  assert.deepEqual(Object.keys(context.prefs).sort(),['attendance','growth','house','lifeLog','merit','myPlaces']);
});
