import {it} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {deviceSync} from '../src/ui/deviceSync.js';
import {dataTools} from '../src/ui/dataTools.js';
import {syncDav} from '../src/ui/webdav.js';

const digest=(v:string)=>createHash('sha256').update(v).digest('base64');
function fixture(){
  const document=new EventTarget(), window=new EventTarget();
  const owner='fixture-owner';
  const prefs={words:'初始值', privateNote:'never-export'};
  const config={folder:'https://example.org/dav',user:'fixture',pass:'fixture-dav',phrase:'fixture-only-phrase'};
  const noOp=()=>{};
  const setup={
    owner,prefs,config,document,window,navigator:{onLine:true},state:{health:'active'},layout:{private:false},
    openingVault:false,vault:null,vaultWrites:Promise.resolve(),panels:{},digest,crypto:webcrypto,TextEncoder,TextDecoder,
    btoa,atob,AbortController,$:noOp,clearTimeout:noOp,setTimeout:noOp,notifyUI:noOp,fmt:noOp,
    read:(key:string)=>key===owner?prefs:false,store:()=>true,makeIndex:noOp,todayStrip:noOp,scheduleTray:noOp,
    fetch:async(_url:string,_options:{body:string}):Promise<unknown>=>{throw Error('unexpected network');}
  };
  const api=runInNewContext(dataTools+'\n'+deviceSync+`
    const kept=[];
    historyOperation=async (account,archive)=>kept.push({account,archive});
    autoDevice={config,account:owner,base:digest(deviceProjection(config,prefs))};
    ({
      run:()=>runDeviceSync(autoDevice),ctx:autoDevice,kept,local:()=>prefs,
      seal:(payload,account=owner)=>sealPlans(config.phrase,account,payload),
      unpack:archive=>recoverPlans(config.phrase,owner,archive),
      protected:sealDeviceSettings,unseal:readDeviceSettings,privacy:devicePrivacyChanged
    });`,setup);
  return {api,setup};
}

it('automatically pushes and pulls only a single changed copy; snapshots are encrypted and reads are conditional',async()=>{
  const {api,setup}=fixture();
  let archive=await api.seal(setup.prefs), etag='"1"', puts=0, conditional=0;
  setup.fetch=async(url,options)=>{
    assert.equal(url,'/api/devices');
    const body=JSON.parse(options.body);
    assert.equal(body.phrase,undefined);
    let data;
    if(body.action==='upload'){
      assert.equal(body.etag,etag);
      archive=body.archive;etag='"2"';puts++;data={};
    }else if(body.ifNoneMatch===etag){
      conditional++;data={unchanged:true};
    }else data={archive,etag};
    return {ok:true,json:async()=>({ok:true,data})};
  };
  setup.prefs.words='笔记 A';
  await api.run();
  assert.equal(puts,1);
  assert.equal((await api.unpack(archive)).words,'笔记 A');
  assert.equal((await api.unpack(archive)).privateNote,undefined);
  await api.run();await api.run();
  assert.equal(conditional,1);
  archive=await api.seal({words:'笔记 B'});etag='"3"';
  await api.run();
  assert.equal(api.local().words,'笔记 B');
  assert.equal(api.local().privateNote,'never-export');
  assert.equal(api.kept.length,2);
  assert.equal((await api.unpack(api.kept[1].archive)).words,'笔记 A');
  await api.run();
  assert.equal(puts,1);
});

it('requires review for conflicts, a cleared collection, a missing remote, a weak tag or a different account',async()=>{
  for(const reason of ['both','empty','missing','tag','account']){
    const {api,setup}=fixture();
    const archive=await api.seal(reason==='empty'?{}:{words:'远端'},reason==='account'?'other':undefined);
    if(reason==='both')setup.prefs.words='本机';
    const data=reason==='missing'?{missing:true}:{archive,etag:reason==='tag'?undefined:'"42"'};
    setup.fetch=async(_,options)=>{
      assert.equal(JSON.parse(options.body).action,'download');
      return {ok:true,json:async()=>({ok:true,data})};
    };
    await api.run();
    assert.equal(api.ctx.conflict,true,reason);
    assert.equal(api.local().words,setup.prefs.words);
    assert.equal(api.kept.length,0);
  }
});

it('stops on privacy and logout, and backs off after network errors',async()=>{
  const {api,setup}=fixture();
  let attempts=0;
  setup.fetch=async()=>{attempts++;throw Error('offline');};
  await api.run();
  assert.ok(api.ctx.retryAt>Date.now()+20000);
  setup.layout.private=true;api.privacy();
  await api.run();
  setup.layout.private=false;
  setup.document.dispatchEvent(new Event('campus-signed-out'));
  await api.run();
  assert.equal(attempts,1);
});

it('browser restart settings use a non-exportable key and are bound to the owner',async()=>{
  const {api,setup}=fixture();
  const saved=await api.protected(setup.owner,api.ctx);
  assert.equal(saved.key.extractable,false);
  assert.equal(JSON.stringify(saved).includes(setup.config.pass),false);
  assert.equal((await api.unseal(setup.owner,structuredClone(saved))).config.pass,setup.config.pass);
  await assert.rejects(api.unseal('other',saved));
});

it('rejects unsafe conditional headers and aborted requests before contacting WebDAV',async()=>{
  const {setup:{owner,config}}=fixture();
  const request={...config,owner,action:'download'};
  await assert.rejects(syncDav(Buffer.from(JSON.stringify({...request,ifNoneMatch:'*'})),owner));
  await assert.rejects(syncDav(Buffer.from(JSON.stringify(request)),owner,AbortSignal.abort()));
});
