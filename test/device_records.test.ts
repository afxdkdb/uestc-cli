import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import type { AcademicCacheStore } from '../src/core/config.js';
import { deviceArchive } from '../src/ui/deviceArchive.js';
import { deviceSync } from '../src/ui/deviceSync.js';
import { dataTools } from '../src/ui/dataTools.js';

const hash=(v:string)=>createHash('sha256').update(v).digest('base64');
const principal='local-fixture';
const owner='uestc-campus-v1-'+hash(principal);
const term='2024-2025-1';
const spring='2024-2025-2';
const known=[{id:'25',label:term},{id:'26',label:spring}];
const schedule=(semesterId:string,syncedAt=10,name='试课')=>({semesterId,syncedAt,courses:[{
  courseId:'test.01',courseName:name,teacher:'',room:'',weeks:[1],weeksText:'1',
  slots:[{dayOfWeek:1,startSection:1,endSection:2}],privateField:'not-exported',
}]});
const exams=(semesterId:string,syncedAt=11)=>({semesterId,syncedAt,examType:'all',exams:[{
  courseName:'试课',examType:1,examTypeName:'期末',date:'2025-01-10',timeRange:'',address:'',seat:'',status:'',
}]});
const grade=(at=14,score='A')=>({term,at,rows:[['课程',score,'1','4']]});
const material={id:hash('试题'),name:'试题.txt',passages:[{ref:'第 1 页',text:'试题'}]};
const marks=(attempts:number)=>({[material.id+'-0']:{attempts,due:'2025-02-01',wrong:0,streak:attempts,last:true}});
const library=(n=1)=>({[hash('subject')]:{files:[material],marks:marks(n)}});
const all={tables:true,grades:true,library:true};

function fixture(cache:AcademicCacheStore={v:1,principal}){
  const entries=new Map<string,unknown>();
  const lookups:string[]=[];
  const store={
    loadAcademicCache(){lookups.push('tables');return cache;},
    saveAcademicCache(next:AcademicCacheStore){cache=next;},
    desktopRecord(id:string,purpose:string,value?:unknown){
      assert.equal(id,principal);
      lookups.push(purpose);
      if(value!==undefined)entries.set(purpose,value);
      return entries.get(purpose);
    },
  };
  const run=(scope:object,request:object={})=>deviceArchive(store,principal,
    Buffer.from(JSON.stringify({owner,scope,op:'read',...request})),known,false);
  return {store,entries,lookups,run,cache:()=>cache};
}

it('projects only opted-in tables across all terms, excludes unrelated fields and preserves current-term settings',()=>{
  const a=fixture({v:1,principal,schedule:schedule('25'),schedules:[schedule('26')],exams:exams('25'),
    academicSync:{enabled:true,route:'webvpn'}});
  const scope={tables:true};
  const {records}=a.run(scope);
  assert.deepEqual(a.lookups,['tables']);
  assert.deepEqual(records?.schedules?.map(s=>s.semesterId),[term,spring]);
  assert.doesNotMatch(JSON.stringify(records),/not-exported|webvpn|local-fixture/);
  const b=fixture({v:1,principal,schedule:schedule('26',30,'新课'),academicSync:{enabled:false,route:'auto'}});
  const {revision}=b.run(scope);
  const preview=b.run(scope,{op:'preview',records,revision});
  assert.equal(preview.records?.schedules?.[1]?.syncedAt,30);
  assert.equal(b.cache().exams,undefined);
  b.run(scope,{op:'merge',records,revision});
  assert.equal(b.cache().schedule?.courses[0]?.courseName,'新课');
  assert.equal(b.cache().schedules?.[0]?.semesterId,'25');
  assert.equal(b.cache().schedules?.[0]?.semesterLabel,term);
  assert.equal(b.cache().papers?.[0]?.syncedAt,11);
  assert.equal(b.cache().papers?.[0]?.imported,true);
  assert.equal(b.cache().academicSync?.route,'auto');
  assert.deepEqual(b.run(scope).records,preview.records);
  assert.throws(()=>b.run(scope,{op:'merge',records,revision}));
});

it('rejects switched accounts, malformed courses and same-revision disagreements without changing a record',()=>{
  const a=fixture({v:1,principal,schedule:schedule('25')});
  const {revision}=a.run(all);
  const merge=(s:unknown)=>a.run(all,{op:'merge',revision,records:{schedules:[s]}});
  assert.throws(()=>merge(schedule(term,10,'修改')));
  assert.throws(()=>merge({...schedule(term,20),courses:[]}));
  assert.throws(()=>merge(schedule('2024-2033-1')));
  assert.throws(()=>a.run(all,{owner:'unexpected'}));
  assert.throws(()=>a.run({tables:true,credentials:true}));
  assert.throws(()=>fixture({v:1,principal:'foreign'}).run(all));
  assert.equal(a.cache().schedule?.syncedAt,10);
  assert.equal(a.entries.size,0);
});

it('validates selected grade history, materials and study marks, rolls them back if the final table write fails',()=>{
  const a=fixture();
  a.entries.set('history',[grade()]);
  a.entries.set('courseLibrary',{rev:'old',courses:library()});
  const {records}=a.run({grades:true});
  assert.deepEqual(records,{grades:[grade()]});
  assert.deepEqual(a.lookups,['history']);
  const {revision}=a.run(all);
  const change={op:'merge',revision,records:{schedules:[schedule(term)],grades:[grade(15,'B')],library:library(2)}};
  const original=a.store.saveAcademicCache;
  a.store.saveAcademicCache=()=>{throw Error('disk');};
  assert.throws(()=>a.run(all,change),/disk/);
  assert.equal(a.run(all).revision,revision);
  a.store.saveAcademicCache=original;
  a.run(all,change);
  const after=a.run(all);
  assert.deepEqual(after.records?.grades,[grade(15,'B')]);
  assert.deepEqual(after.records?.library,library(2));
  assert.throws(()=>a.run(all,{op:'merge',revision:after.revision,records:{library:{[hash('subject')]:{
    files:[{...material,id:hash('altered')}],marks:{},
  }}}}));
});


it('auto-pulls a newer encrypted term, refuses removal, and honors a remote pause without exporting local secrets',async()=>{
  const a=fixture({v:1,principal,schedule:schedule('25')});
  const scope={tables:true};
  const initial=a.run(scope);
  const prefs={words:'笔记',other:'private-setting'};
  const deviceId=Buffer.alloc(16,1).toString('base64');
  const config={...scope,deviceId,alias:'测试设备',phrase:'local-only-passphrase'};
  const actions:string[]=[];
  const noop=()=>{};
  let archive:unknown;
  const world={owner,config,prefs,initial,crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,
    digest:hash,document:new EventTarget(),window:new EventTarget(),panels:{},state:{health:'active'},
    layout:{private:false},openingVault:false,vault:null,vaultWrites:Promise.resolve(),navigator:{onLine:true},
    read:(key:string)=>key===owner?prefs:false,store:()=>true,AbortController,$:noop,clearTimeout:noop,setTimeout:noop,notifyUI:noop,
    fmt:noop,makeIndex:noop,todayStrip:noop,scheduleTray:noop,
    apiPost:(path:string,body:{op:string})=>{
      assert.equal(path,'/api/device-archive');
      actions.push(body.op);
      return a.run(scope,body);
    },
    fetch:async(path:string,init:{body:string})=>{
      assert.equal(path,'/api/devices');
      assert.equal(JSON.parse(init.body).action,'download');
      assert.doesNotMatch(init.body,/测试设备|试课|local-only-passphrase|private-setting/);
      return {ok:true,json:async()=>({ok:true,data:{archive,etag:'"version"'}})};
    }};
  const browser=runInNewContext(dataTools+'\n'+deviceSync+
    'historyOperation=async()=>{};'+
    'autoDevice={config,account:owner,base:digest(deviceProjection(config,prefs,initial))};'+
    '({ctx:autoDevice,run:()=>runDeviceSync(autoDevice),'+
    'seal:(records,state)=>sealPlans(config.phrase,owner,prefs,{records,roster:rosterUpdate([],config).map(item=>({...item,state}))})});',world);
  const remote=fixture({v:1,principal,schedule:schedule('25',22,'新课')}).run(scope);
  archive=await browser.seal(remote.records,'active');
  assert.doesNotMatch(JSON.stringify(archive),/测试设备|新课|local-only-passphrase|private-setting/);
  await browser.run();
  assert.equal(a.cache().schedule?.syncedAt,22);
  assert.equal(actions.filter(s=>s==='merge').length,1);
  archive=await browser.seal({schedules:[],papers:[]},'active');
  await browser.run();
  assert.equal(browser.ctx.conflict,true);
  assert.equal(a.cache().schedule?.syncedAt,22);
  browser.ctx.conflict=false;
  archive=await browser.seal(remote.records,'paused');
  await browser.run();
  assert.equal(browser.ctx.paused,true);
  assert.equal(actions.filter(s=>s==='merge').length,1);
});


it('projects course targets and audit notes only when selected, rejects invalid weights and preserves untouched cloud data',()=>{
  const world={document:new EventTarget(),window:new EventTarget(),panels:{},$:()=>null};
  const api=runInNewContext(dataTools+'\n'+deviceSync+
    '({goals:deviceGoals,restore:restoreGoals,projection:deviceProjection,extras:deviceExtras});',world);
  const key=JSON.stringify([term,JSON.stringify(['test.01','试课'])]);
  const rule=JSON.stringify([0,'课程模块',8]);
  const row={target:85,usual:86,mid:0,usualWeight:30,midWeight:0,unrelated:'hidden'};
  const prefs={courseTargets:{[key]:row},pathChecks:{[rule]:'待核对'}};
  assert.doesNotMatch(api.projection({},prefs,{goals:prefs}),/试课|待核对|hidden/);
  assert.match(api.projection({goals:true},prefs,{goals:prefs}),/待核对/);
  assert.doesNotMatch(JSON.stringify(api.goals(prefs)),/hidden/);
  const next={pathChecks:{[rule]:'已认定'}};
  api.restore(next,prefs,false);
  assert.equal(next.pathChecks[rule],'已认定');
  api.restore(next,prefs,true);
  assert.equal(next.pathChecks[rule],'待核对');
  assert.throws(()=>api.goals({courseTargets:{[key]:{...row,midWeight:75}}}));
  const prior={records:{schedules:[schedule('25')],grades:[grade()],library:library()}};
  assert.equal(api.extras(prior,{grades:[grade(17)]}).grades[0].at,17);
  assert.equal(api.extras(prior,{grades:[]}).library,prior.records.library);
});

it('accepts a same-account projection and commit through the local UI server and rejects stale previews',async()=>{
  const {startUiServer}=await import('../src/ui/server.js');
  const a=fixture();
  const deps={auth:{getPrincipal:()=>principal,getState:()=>({}),getCachedSemesters:()=>({items:known}),store:a.store}};
  const ui=await startUiServer(deps as unknown as Parameters<typeof startUiServer>[0],{port:0});
  try{
    const entry=await fetch(ui.launchUrl,{redirect:'manual'});
    const cookie=entry.headers.get('set-cookie')!.split(';')[0]!;
    const headers={cookie,origin:ui.baseUrl,'x-uestc-ui':'1'};
    const send=(payload:object)=>fetch(ui.baseUrl+'/api/device-archive',{method:'POST',headers,
      body:JSON.stringify({owner,scope:all,...payload})});
    const response=await send({op:'read'});
    assert.equal(response.status,200);
    const first=await response.json() as {data:{revision:string}};
    const records={schedules:[schedule(term)],papers:[exams(term)],library:library(),grades:[grade()]};
    const request={revision:first.data.revision,records};
    const preview=await send({op:'preview',...request});
    assert.equal(preview.status,200);
    assert.equal(a.cache().schedules,undefined);
    assert.doesNotMatch(await preview.text(),/not-exported/);
    assert.equal((await send({op:'merge',...request})).status,200);
    assert.equal(a.cache().schedules?.[0]?.semesterId,'25');
    assert.notEqual((await send({op:'merge',...request})).status,200);
    assert.notEqual((await send({op:'read',owner:'foreign'})).status,200);
  }finally{await ui.close();}
});
