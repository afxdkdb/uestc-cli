import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { deviceSync } from '../src/ui/deviceSync.js';
import { dataTools } from '../src/ui/dataTools.js';
import { davTarget, syncDav, checkedEnvelope } from '../src/ui/webdav.js';
import { startBoard, joinBoard, editBoard } from '../src/modules/studyRoom.js';
import { evaluateIntent, RoomSnapshotGate, saveOfflineIntent } from '../src/modules/roomDrafts.js';

function fixture(){
  const owner='fixture';
  const config={folder:'https://example.org/campus/',user:'local',phrase:'fictional-archive-key',library:true,parts:true};
  const noop=()=>{};
  const world={owner,config,panels:{},document:new EventTarget(),window:new EventTarget(),URL,
    crypto:webcrypto,TextDecoder,TextEncoder,btoa,atob,$:noop,validTime:()=>true,examDate:()=>true};
  return runInNewContext(dataTools+'\n'+deviceSync+`
    ({
      transfer:request=>deviceTransfer(config,owner,request,()=>{}),
      clear:()=>deviceBlocks.clear(),
      parse:parseDevicePair,
      seal:(payload,library)=>sealPlans(config.phrase,owner,payload,{records:{library}}),
      unpack:archive=>recoverPlans(config.phrase,owner,archive,true),
      combine:(base,a,b)=>{
        const project=p=>deviceProjection({},p);
        return mergeDeviceEdits({},'base',deviceAnchor({},project(base),'base'),project(a),project(b),owner).payload;
      }
    })
  `,world);
}

it('publishes the manifest last, resumes acknowledged encrypted parts and reads on a second device',async()=>{
  const files=new Map<string,unknown>();
  const state=new Map<string,unknown>();
  const context={owner:'fixture',panels:{},document:new EventTarget(),window:new EventTarget(),URL,
    crypto:webcrypto,TextDecoder,TextEncoder,btoa,atob,$:()=>null,indexedDB:{},state};
  const client=()=>runInNewContext((dataTools+'\n'+deviceSync)
    .replace('const deviceConfigStore=','let deviceConfigStore=')+`
      deviceConfigStore=async(k,u)=>u?state.set(k,u.value):state.get(k);
      request=>deviceTransfer({folder:'https://example.org/campus/',user:'local',phrase:'fictional-archive-key',library:true,parts:true},owner,request,()=>{})
    `,{...context});
  const api=fixture();
  const library={demo:{files:[{passages:[{text:'资料'.repeat(550000)}]}],marks:{}}};
  const archive=await api.seal({words:'初始'},library);
  let failAt=2,uploads=0;
  const request=(action:string,body:{part?:string;etag?:string;archive?:unknown})=>{
    const key=body.part||'manifest';
    if(action==='download')return {archive:files.get(key),etag:'"v1"'};
    const value=checkedEnvelope(JSON.stringify(body.archive));
    assert.doesNotMatch(JSON.stringify(value),/资料|初始|fictional/);
    if(body.part){
      assert.equal(body.etag,null);
      assert.equal(createHash('sha256').update(JSON.stringify(value)).digest('hex'),key);
      if(++uploads===failAt)throw Error('network');
    }
    files.set(key,value);
    return {};
  };
  await assert.rejects(client()(request)('upload',{archive,etag:null}),/network/);
  assert.equal(files.has('manifest'),false);
  assert.equal(files.size,1);
  const checkpoint=new Map(state);
  failAt=0;
  await client()(request)('upload',{archive,etag:null});
  assert.equal(uploads,files.size); // one interrupted transfer, no repeat of the acknowledged block.
  assert.equal(files.has('manifest'),true);
  await assert.rejects(api.unpack(files.get('manifest')));
  const session=api.transfer(request);
  const remote=await session('download');
  assert.equal(remote.opened.devices.records.library.demo.files[0].passages[0].text.length,1100000);
  assert.equal((await api.unpack(remote.archive)).payload.words,'初始');
  const start=uploads;
  await session('upload',{archive:await api.seal({words:'更新'},library),etag:remote.etag});
  assert.equal(uploads-start,1);
  const again=await fixture().transfer(request)('download');
  assert.equal(again.opened.payload.words,'更新');
  for(const key of files.keys())if(key!=='manifest')files.delete(key);
  // Neither a warm memory cache nor a persisted checkpoint proves remote availability.
  await assert.rejects(session('download'),/conflict/);
  await assert.rejects(fixture().transfer(request)('download'),/conflict/);
  files.clear();
  for(const [k,v] of checkpoint)state.set(k,v);
  let missing=0;
  const cleared=(action:string,body:Parameters<typeof request>[1])=>{
    if(action==='download'&&body.part&&!files.has(body.part)){missing++;return {missing:true};}
    return request(action,body);
  };
  await client()(cleared)('upload',{archive,etag:null});
  assert.equal(missing,1);
  const restored=await fixture().transfer(request)('download');
  assert.equal(restored.opened.payload.words,'初始');
  assert.equal(restored.opened.devices.records.library.demo.files[0].passages[0].text.length,1100000);
});

it('merges unrelated edits and independent task fields while refusing deletion and same-field conflicts',()=>{
  const api=fixture();
  const task={id:'a',name:'读书',place:'一楼',date:'2026-01-02',from:'08:00',to:'09:00'};
  const base={tasks:[task],words:'旧订阅',budget:1000};
  const here={...base,tasks:[{...task,name:'读英语'}],words:'新订阅'};
  const there={...base,tasks:[{...task,place:'二楼'}],budget:900};
  const next=api.combine(base,here,there);
  assert.equal(next.words,'新订阅');
  assert.equal(next.budget,900);
  assert.equal(next.tasks[0].name,'读英语');
  assert.equal(next.tasks[0].place,'二楼');
  assert.throws(()=>api.combine(base,here,{...there,words:'冲突'}),/conflict/);
  assert.throws(()=>api.combine(base,here,{...there,tasks:[]}),/conflict/);
});

it('requires review when independent deletions would jointly empty the shared collection',()=>{
  const api=fixture();
  const a={id:'a',name:'准备课件',date:'2027-03-01',from:'08:00',to:'09:00'};
  const b={...a,id:'b',name:'提交作业'};
  assert.throws(()=>api.combine({tasks:[a,b]},{tasks:[a]},{tasks:[b]}),/conflict/);
  assert.throws(()=>api.combine({rooms:['品C101','品C102']},{rooms:['品C102']},{rooms:['品C101']}),/conflict/);
});

it('validates a non-secret handoff locally and accepts only digest-addressed immutable parts',async()=>{
  const api=fixture(),folder='https://example.org/campus/',owner='fixture';
  const offer=await syncDav(Buffer.from(JSON.stringify({folder,owner,action:'handoff',flags:33,user:'never',pass:'never'})),owner);
  assert.ok('text' in offer && offer.modules);
  assert.doesNotMatch(offer.text,/never|fixture/);
  assert.equal(api.parse(offer.text).folder,folder);
  assert.equal(api.parse(offer.text).flags,33);
  assert.throws(()=>api.parse(offer.text.replace(/\d{10}/,'1000000000')));
  assert.throws(()=>api.parse(offer.text.replace('https://','https://fake@')));
  assert.throws(()=>davTarget(folder,'../bad'));
  assert.throws(()=>davTarget(folder,'b'.repeat(63)));
  assert.equal(davTarget(folder,'b'.repeat(64)).href,folder+'campus-part-'+'b'.repeat(64)+'.json');
});

it('blocks guest replay after reconnect until the host returns the requested fresh board',()=>{
  const gate=new RoomSnapshotGate();
  assert.equal(gate.ready,false);
  assert.equal(gate.accept(undefined),true); // first connection has no earlier messages
  gate.disconnect();
  const first=gate.refresh()!;
  assert.equal(gate.ready,false);
  assert.equal(gate.accept(undefined),false); // a buffered board
  gate.disconnect();
  const second=gate.refresh()!;
  assert.notEqual(first.nonce,second.nonce);
  assert.equal(gate.accept(first.nonce),false);
  assert.equal(gate.ready,false);
  assert.equal(gate.accept(second.nonce),true);
  assert.equal(gate.ready,true);
  assert.equal(gate.refresh(),null);
  assert.equal(gate.accept(undefined),true); // regular broadcasts resume
});

it('guest offline changes require the same room and identity and never replay a financial edit',()=>{
  const board={...startBoard([{date:'2026-01-02',from:'08:00',to:'09:00'}]),roomId:'2'.repeat(36)};
  joinBoard(board,1);
  assert.equal(saveOfflineIntent(board,1,{op:'accept',id:0}),undefined);
  const draft=saveOfflineIntent(board,1,{op:'add',text:'预习'})!;
  assert.equal(evaluateIntent(board,1,draft),'ready');
  assert.equal(evaluateIntent({...board,roomId:'1'.repeat(36)},1,draft),'conflict');
  assert.equal(evaluateIntent(board,2,draft),'conflict');
  editBoard(board,1,draft.action);
  assert.equal(evaluateIntent(board,1,draft),'done');
  const mark=saveOfflineIntent(board,1,{op:'mark',id:0,done:true})!;
  editBoard(board,0,{op:'remove',id:0});
  assert.equal(evaluateIntent(board,1,mark),'conflict');
});
