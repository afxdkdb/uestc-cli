import { personalArchive } from './personalArchive.js';
import { devicePairing } from './devicePairing.js';
import { deviceMerge } from './deviceMerge.js';
import { deviceParts } from './deviceParts.js';
import { deviceRecordsView } from './deviceRecordsView.js';

export const deviceSync = String.raw`
  ${deviceRecordsView}
  ${personalArchive}
  ${deviceParts}
  ${devicePairing}
  ${deviceMerge}
  // Retain the three previous encrypted local snapshots, including before restores.
  function historyOperation(account, add, reason='同步前') {
    return new Promise((resolve,reject)=>{
      const request = indexedDB.open('campus-device-history',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('history');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        let rows=[];
        const tx=db.transaction('history',add?'readwrite':'readonly');
        tx.onabort=()=>{db.close();reject(tx.error);};
        tx.oncomplete=()=>{db.close();resolve(rows);};
        const table=tx.objectStore('history');
        const previous=table.get(account);
        previous.onsuccess=()=>{
          rows=previous.result || [];
          if (add) {
            rows=[{archive:add,at:Date.now(),reason},...rows].slice(0,3);
            table.put(rows,account);
          }
        };
      };
    });
  }
  const visualKeys = ['accent','density','font','paper','motion','sections','hidden','order','fold','full'];
  function safeAppearance(settings) {
    const out={};
    for (const key of visualKeys) {
      const v = settings?.[key];
      if (['sections','hidden','order','fold','full'].includes(key)) {
        if (Array.isArray(v) && v.length<=4 && new Set(v).size===v.length &&
            v.every(i=>Number.isInteger(i) && i>=0 && i<4) && (v.length===4 || !['sections','order'].includes(key))) out[key]=v;
      } else if (typeof v==='string' && /^[a-z-]{1,18}$/.test(v)) out[key]=v;
    }
    return out;
  }
  // Credentials never enter preferences or archives. Opt-in browser storage uses
  // an origin-bound, non-exportable key. Clearing site data removes both.
  const deviceConfigStore=(account,update)=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('campus-sync-settings',1);
    request.onblocked=()=>reject(Error('blocked'));
    request.onupgradeneeded=()=>request.result.createObjectStore('accounts');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('accounts',update?'readwrite':'readonly');
      const records=tx.objectStore('accounts');
      const old=records.get(account);
      tx.oncomplete=()=>{db.close();resolve(old.result);};
      tx.onabort=()=>{db.close();reject(Error('storage'));};
      old.onsuccess=()=>{
        if(!update)return;
        if(update.expected!==undefined && old.result?.revision!==update.expected){tx.abort();return;}
        try {
          if(update.value)records.put(update.value,account);
          else records.delete(account);
        } catch {tx.abort();}
      };
    };
  });
  let autoDevice=null, deviceSuspended=false, devicePending=false, deviceTimer, deviceRun, deviceEpoch=0, deviceConfigWrite=Promise.resolve();
  let renderAutoSync=()=>{}, clearDeviceFields=()=>{};
  const deviceEligible=(ctx)=>!!ctx && ctx===autoDevice && ctx.account===owner && !state.mode && !deviceSuspended && state.health!=='signed-out' && state.health!=='expired' &&
    !layout.private && !document.hidden && !openingVault && !vault?.failed && !ctx.paused && !ctx.conflict;
  const deviceProjection=(config,payload,extras)=>JSON.stringify([
    Object.fromEntries(backupKeys.filter(k=>Object.hasOwn(payload,k)).map(k=>[k,archiveValue(k,payload[k])])),
    config.looks?safeAppearance(extras?.appearance):null,
    config.plans?extras?.draft??null:null,
    ...(withRecords(config)?[scopedRecords(config,extras?.records)]:[]),
    ...(config.goals?[deviceGoals(extras?.goals)]:[]),
  ]);
  // Do not propagate a missing archive, a removed data category or the last
  // deletion of a collection until it has been reviewed in the manual panel.
  function deviceRemoved(before,after) {
    const a=JSON.parse(before),b=JSON.parse(after);
    const [old,looks,draft]=a, [next,newLooks,newDraft]=b;
    for(const key of ['courseTargets','pathChecks']){
      const rows=a.at(-1)?.[key];
      if(rows && Object.keys(rows).some(k=>!Object.hasOwn(b.at(-1)?.[key]||{},k)))return true;
    }
    const count=v=>v && typeof v==='object'?Object.keys(v).length:Number(v!=null && v!=='');
    return Object.keys(old).some(k=>count(old[k]) && !count(next[k])) ||
      (!!count(looks) && !count(newLooks)) || (!!count(draft) && !count(newDraft));
  }
  function deviceDirection(base,local,remote) {
    if(!base || !local || !remote)return 'conflict';
    if(local===remote)return 'same';
    if(local===base)return 'pull';
    if(remote===base)return 'push';
    return 'conflict';
  }
  const deviceAAD=(account,iv)=>({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('campus-sync-v1/'+account)});
  async function sealDeviceSettings(account,settings) {
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt(deviceAAD(account,iv),key,new TextEncoder().encode(JSON.stringify(settings)));
    return {key,iv,data,revision:binary64(crypto.getRandomValues(new Uint8Array(16)))};
  }
  async function readDeviceSettings(account,row) {
    const raw=await crypto.subtle.decrypt(deviceAAD(account,row.iv),row.key,row.data);
    const value=JSON.parse(new TextDecoder().decode(raw));
    if(!value?.config?.folder || !value.config.user || !value.config.pass || !value.config.phrase || !value.base)throw Error('config');
    return value;
  }
  function saveDeviceSync(ctx,replace=false) {
    if(!ctx.remember)return Promise.resolve();
    const {account,config,base,anchor,paused,conflict,lastAt}=ctx;
    const write=async()=>{
      if(ctx!==autoDevice || !ctx.remember)return;
      const value=await sealDeviceSettings(account,{config,base,anchor,paused,conflict,lastAt});
      if(ctx!==autoDevice || !ctx.remember)return;
      await deviceConfigStore(account,{value,expected:replace?undefined:ctx.revision});
      ctx.revision=value.revision;
    };
    deviceConfigWrite=deviceConfigWrite.then(write,write).catch(()=>{
      if(ctx!==autoDevice)return;
      ctx.paused=true;
      ctx.status='本机加密保存失败或其他窗口已更改设置。请关闭其他窗口并重新对比。';
      renderAutoSync();
    });
    return deviceConfigWrite;
  }
  function interruptDeviceSync() {
    clearTimeout(deviceTimer);deviceTimer=undefined;
    deviceRun?.abort();
    deviceRun=null;
  }
  async function resumeDeviceSync(account) {
    if(account!==owner || state.health==='signed-out')return;
    const tick=++deviceEpoch;
    deviceSuspended=false;devicePending=!!layout.private && !!account;
    interruptDeviceSync();
    autoDevice=null;
    clearDeviceFields();
    renderAutoSync=()=>{};
    clearDeviceFields=()=>{};
    if(!account || state.mode || layout.private)return;
    try {
      if(!window.indexedDB)return;
      await deviceConfigWrite;
      const row=await deviceConfigStore(account);
      if(!row)return;
      const saved=await readDeviceSettings(account,row);
      if(tick!==deviceEpoch || account!==owner || layout.private || state.mode)return;
      autoDevice={...saved,account,remember:true,revision:row.revision};
      renderAutoSync();
      scheduleDeviceChange();
    } catch {
      if(tick===deviceEpoch && owner===account && !layout.private)notifyUI('自动同步设置无法解锁，请在跨设备同步中重新配置。');
    }
  }
  function devicePrivacyChanged() {
    if(layout.private || !owner || state.mode){
      deviceBlocks.clear();
      if(!autoDevice && layout.private && owner)devicePending=true;
      interruptDeviceSync();
      clearDeviceFields();
      return;
    }
    if(deviceSuspended)return;
    if(autoDevice?.account===owner && !deviceTimer)scheduleDeviceChange();
    else if(!autoDevice && devicePending)void resumeDeviceSync(owner);
  }
  function scheduleDeviceChange(delay=3000) {
    const ctx=autoDevice;
    if(!deviceEligible(ctx))return;
    if(deviceRun){ctx.queued=true;return;}
    clearTimeout(deviceTimer);
    deviceTimer=setTimeout(()=>runDeviceSync(ctx),Math.max(delay,(ctx.retryAt||0)-Date.now()));
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)interruptDeviceSync();else scheduleDeviceChange(1200);
  });
  window.addEventListener('pagehide',interruptDeviceSync);
  window.addEventListener('pageshow',()=>scheduleDeviceChange());
  window.addEventListener('online',()=>{
    if(autoDevice?.account===owner)autoDevice.retryAt=0;
    scheduleDeviceChange(800);
  });
  window.addEventListener('offline',interruptDeviceSync);
  $('selectionDialog')?.addEventListener('close',()=>scheduleDeviceChange());
  document.addEventListener('selection-reset',()=>queueMicrotask(()=>{
    if(autoDevice && autoDevice.account!==owner){
      interruptDeviceSync();
      autoDevice=null;
      clearDeviceFields();
    }
  }));
  document.addEventListener('campus-signed-out',()=>{
    deviceEpoch++;deviceSuspended=true;devicePending=false;
    deviceBlocks.clear();
    interruptDeviceSync();
    clearDeviceFields();
    autoDevice=null;
    renderAutoSync=clearDeviceFields=()=>{};
  });
  document.addEventListener('campus-session-active',async()=>{
    if(!owner || state.mode || !state.brief?.principal)return;
    const account=owner, tick=deviceEpoch;
    const principal=String(state.brief.principal);
    if('uestc-campus-v1-'+(await digest(principal))!==account || tick!==deviceEpoch ||
       account!==owner || state.health!=='active' || String(state.brief?.principal)!==principal)return;
    if(deviceSuspended)void resumeDeviceSync(account);
    else if(autoDevice?.account===account && !deviceTimer)scheduleDeviceChange();
  });
  async function sendDeviceData(ctx,action,details,signal) {
    const {folder,user,pass}=ctx.config;
    const response=await fetch('/api/devices',{method:'POST',mode:'same-origin',credentials:'same-origin',
      redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-Uestc-Ui':'1'},
      body:JSON.stringify({action,folder,user,pass,owner:ctx.account,...details}),signal});
    const reply=await response.json();
    if(!response.ok || !reply.ok)throw Error(reply.error?.kind==='security' || reply.error?.kind==='unauthenticated' ||
      reply.error?.message?.includes('版本已变化')?'conflict':'network');
    return reply.data;
  }
  async function installDeviceVersion(account,next,valid,selection,draft,visual,signal) {
    const updateDraft=selection && JSON.stringify(selection.draft??null)!==JSON.stringify(draft??null);
    const locked=vault, oldAppearance=JSON.stringify(layout);
    let wroteDraft=false, applied;
    const check=()=>{if(owner!==account || locked!==vault || layout.private || deviceSuspended ||
      oldAppearance!==JSON.stringify(layout) || !valid())throw Error('conflict');};
    async function setDraft(before,value,rollback=false){
      const base=await digest(JSON.stringify(before??null));
      if(!rollback)check();
      else if(account!==owner || deviceSuspended || layout.private)throw Error('changed');
      const response=await fetch('/api/selection?op=save',{method:'POST',mode:'same-origin',redirect:'error',
        credentials:'same-origin',cache:'no-store',signal:rollback?undefined:signal,
        headers:{'Content-Type':'application/json','X-Uestc-Ui':'1','X-Selection-Owner':selection.owner,'X-Selection-Base':base},
        body:JSON.stringify(value??null)});
      if(!response.ok || !(await response.json()).ok)throw Error('conflict');
    }
    try {
      check();
      if(updateDraft){
        await setDraft(selection.draft,draft);
        wroteDraft=true;
        check();
      }
      if(visual){
        const updated={...layout};
        for(const key of visualKeys)delete updated[key];
        Object.assign(updated,safeAppearance(visual));
        if(!store(shared,updated))throw Error('conflict');
        applied=updated;
      }
      if(locked ? !(await writeProtected(next)) : !store(account,next))throw Error('conflict');
    }catch(err){
      // Only undo our own write. A newer draft or account must never be overwritten.
      if(applied && JSON.stringify(read(shared,{}))===JSON.stringify(applied))store(shared,JSON.parse(oldAppearance));
      if(wroteDraft)await setDraft(draft,selection.draft,true);
      throw err;
    }
    check();
    prefs=next;
    if(applied){layout=applied;appearance();}
    if(wroteDraft)document.dispatchEvent(new Event('selection-reset'));
    makeIndex();todayStrip();scheduleTray();
  }
  async function runDeviceSync(ctx) {
    if(deviceRun || !deviceEligible(ctx))return;
    if(navigator.onLine===false || (state.health && state.health!=='active') || $('loginDialog')?.open || $('selectionDialog')?.open || $('taskForm')){
      scheduleDeviceChange(15000);
      return;
    }
    const controller=deviceRun=new AbortController(),signal=controller.signal;
    const {config,account}=ctx;
    const check=()=>{
      if(signal.aborted || !deviceEligible(ctx) || deviceRun!==controller)throw Error('inactive');
    };
    let localRecords;
    const projection=draft=>deviceProjection(config,prefs,{appearance:layout,draft,goals:prefs,records:localRecords?.records});
    const readDraft=()=>config.plans?apiGet('/api/selection?op=open',signal):null;
    let delay=120000;
    ctx.status='正在检查两端版本…';
    renderAutoSync();
    try {
      await vaultWrites;
      await deviceConfigWrite;
      check();
      if(ctx.remember){
        const saved=await deviceConfigStore(account);
        if(saved?.revision!==ctx.revision)throw Error('stale');
      }
      const selection=await readDraft();
      check();
      localRecords=await deviceRecords(config,account,'read',null,null,signal);
      check();
      if(config.plans && !selection?.owner)throw Error('conflict');
      const draft=selection?.draft??null;
      const local=projection(draft);
      const fingerprint=await digest(local);
      const rev=vault?.rev;
      const stable=async()=>{
        check();
        if(projection(draft)!==local || $('taskForm') || $('selectionDialog')?.open)throw Error('edited');
        if(config.looks && JSON.stringify(safeAppearance(read(shared,{})))!==JSON.stringify(safeAppearance(layout)))
          throw Error('stale');
        if(ctx.remember && (await deviceConfigStore(account))?.revision!==ctx.revision)throw Error('stale');
        if(vault){
          const persisted=await apiPost('/api/desktop/vault',{op:'load',owner:account});
          if(persisted.rev!==rev || vault?.rev!==rev)throw Error('stale');
        }else{
          const persisted=read(account,{});
          if(read(account+'-protected',false) || deviceProjection(config,persisted,
            {appearance:layout,draft,goals:persisted,records:localRecords?.records})!==local)throw Error('stale');
        }
        check();
        if(localRecords && (await deviceRecords(config,account,'read',null,null,signal)).revision!==localRecords.revision)
          throw Error('edited');
        check();
        if(config.plans){
          const current=await readDraft();
          if(current?.owner!==selection.owner || JSON.stringify(current.draft??null)!==JSON.stringify(draft))
            throw Error('edited');
        }
        check();
        if(projection(draft)!==local || $('taskForm') || $('selectionDialog')?.open)throw Error('edited');
      };
      check();
      const transfer=deviceTransfer(config,account,(action,details)=>sendDeviceData(ctx,action,details,signal),check,(label,n,total)=>{
        ctx.status=label+' · '+Math.floor(n/total*100)+'%';
        renderAutoSync();
      });
      const heartbeat=config.alias && (ctx.nextHeartbeat||0)<=Date.now();
      const conditional=!heartbeat && fingerprint===ctx.base && ctx.etag;
      const remote=await transfer('download',conditional?{ifNoneMatch:ctx.etag}:{});
      check();
      if(remote.unchanged && conditional){
        ctx.status='两端一致 · '+fmt(Date.now());
        ctx.failures=ctx.retryAt=0;
        return;
      }
      if(!remote.archive || !remote.etag)throw Error('conflict');
      const file=remote.opened;
      const roster=deviceRoster(file.devices?.roster);
      const me=roster.find(t=>t.id===config.deviceId);
      if(me && me.state!=='active')throw Error('disabled');
      const cloud=deviceProjection(config,file.payload,file.devices);
      const cloudHash=await digest(cloud);
      check();
      let direction=deviceDirection(ctx.base,fingerprint,cloudHash);
      if(direction==='push' && deviceRemoved(cloud,local) ||
         direction==='pull' && deviceRemoved(local,cloud))throw Error('conflict');
      let candidate;
      if(localRecords && direction!=='same'){
        try {
          candidate=await deviceRecords(config,account,'preview',localRecords,file.devices?.records,signal);
          const source=direction==='push'?localRecords.records:scopedRecords(config,file.devices?.records);
          if(direction!=='conflict' && !recordsEqual(candidate.records,source))throw Error();
        }catch{throw Error('conflict');}
        check();
      }
      let target=file,goal=direction==='pull'?cloud:local;
      if(direction==='conflict'){
        target=mergeDeviceEdits(config,ctx.base,ctx.anchor,local,cloud,account,candidate?.records);
        goal=deviceProjection(config,target.payload,target.devices);
        direction='merge';
      }
      const post=direction==='push'||direction==='merge';
      const receive=direction==='pull'||direction==='merge';
      const sendPulse=direction==='same' && heartbeat && me && Date.now()-me.at>=15*60000;
      const snapshot=async()=>sealPlans(config.phrase,account,JSON.parse(local)[0],{
        at:Date.now(),goals:config.goals?deviceGoals(prefs):undefined,records:localRecords?.records,
        draft:config.plans?draft??undefined:undefined,appearance:config.looks?safeAppearance(layout):undefined
      });
      if(receive){
        const backup=await snapshot();
        check();
        await historyOperation(account,backup);
        await stable();
      }
      if(post||sendPulse){
        const merged=direction==='merge'?target.devices:undefined;
        const extras={
          at:post?Date.now():file.devices.at,
          roster:rosterUpdate(roster,config),
          goals:config.goals?merged?.goals||deviceGoals(prefs):file.devices?.goals,
          records:deviceExtras(file.devices,merged?.records||localRecords?.records),
          draft:config.plans?(merged?merged.draft:draft)??undefined:file.devices?.draft,
          appearance:config.looks?merged?.appearance||safeAppearance(layout):file.devices?.appearance,
        };
        const archive=await sealPlans(config.phrase,account,JSON.parse(goal)[0],extras);
        check();
        if(post)await historyOperation(account,remote.archive);
        await stable();
        await transfer('upload',{etag:remote.etag,archive});
        check();
        ctx.status='已自动上传 · '+fmt(Date.now());
      }
      if(receive){
        await stable();
        const next=mergePortable(prefs,target.payload,'replace');
        if(config.goals)restoreGoals(next,target.devices?.goals,true);
        await installDeviceVersion(account,next,()=>deviceEligible(ctx) && !signal.aborted && projection(draft)===local,
          config.plans?selection:null,target.devices?.draft,config.looks && target.devices?.appearance,signal);
        check();
        if(localRecords){
          try {await deviceRecords(config,account,'merge',localRecords,target.devices?.records,signal);}
          catch {throw Error('conflict');}
        }
        ctx.status=(post?'已合并两端修改':'已自动接收')+' · '+fmt(Date.now());
        notifyUI('已接收其他设备的修改，重新打开相关页面可查看。');
      }else if(!post)ctx.status='两端一致 · '+fmt(Date.now());
      check();
      const before=ctx.base;
      ctx.base=direction==='pull'?cloudHash:post&&receive?await digest(goal):fingerprint;
      ctx.etag=post||sendPulse?undefined:remote.etag;
      ctx.nextHeartbeat=post||sendPulse?Date.now()+15*60000:(me?.at||Date.now())+15*60000;
      ctx.failures=ctx.retryAt=0;
      if(ctx.base!==before||!ctx.anchor){
        ctx.anchor=deviceAnchor(config,goal,ctx.base);
        ctx.lastAt=Date.now();
        await saveDeviceSync(ctx);
      }
    } catch(e){
      if(signal.aborted || !deviceEligible(ctx))return;
      if(e.message==='disabled'){
        ctx.paused=true;
        ctx.conflict=true;
        ctx.status='其他设备已暂停或移除本机，自动同步已停止。';
        notifyUI(ctx.status);
        await saveDeviceSync(ctx);
      }else if(e.message==='edited'){
        ctx.status='本机正在编辑，稍后重新检查。';
        delay=5000;
      }else if(e.message==='conflict' || e.message==='stale' || e.kind==='input' || e.kind==='config' || e.message==='size'){
        ctx.conflict=true;
        ctx.status=e.message==='size'?'备份超过 20 MiB，请减少勾选范围。':e.message==='stale'?'本机另一窗口已改动，请刷新后核对。':'两端同时更改、记录清空或云端版本异常，请手动对比后重新开启。';
        notifyUI('跨设备同步已暂停，请打开设置核对两端数据。');
        if(e.message!=='stale')await saveDeviceSync(ctx);
      }else{
        ctx.failures=(ctx.failures||0)+1;
        delay=Math.min(900000,30000*2**Math.min(ctx.failures-1,5));
        ctx.retryAt=Date.now()+delay;
        ctx.status='连接或本机备份失败，'+Math.round(delay/1000)+' 秒后重试。';
      }
    } finally {
      if(deviceRun===controller){
        deviceRun=null;
        if(autoDevice===ctx){
          renderAutoSync();scheduleDeviceChange(ctx.queued?3000:delay);
          ctx.queued=false;
        }
      }
    }
  }
  panels.devices = () => {
    if (layout.private || !owner || state.mode) return main.append(help('请在登录后退出隐私模式使用跨设备同步。'));
    const account=owner, seq=fetchId;
    const folder=inp('url','',{placeholder:'https://dav.example.com/campus/','aria-label':'专用文件夹'});
    const user=inp('text','',{autocomplete:'off','aria-label':'WebDAV 用户名'});
    const pass=inp('password','',{autocomplete:'new-password','aria-label':'WebDAV 应用密码'});
    const phrase=inp('password','',{autocomplete:'new-password','aria-label':'备份加密口令',minlength:10});
    const plans=inp('checkbox','1'), looks=inp('checkbox','1'), parts=inp('checkbox','1');
    const scopes=Object.fromEntries(Object.keys(archiveScopes).map(key=>[key,inp('checkbox','1')]));
    const flags=()=>Object.fromEntries(Object.entries(scopes).map(([key,field])=>[key,field.checked]));
    const goals=inp('checkbox','1'),register=inp('checkbox','1');
    const alias=inp('text','',{placeholder:'例如 我的手机',maxLength:32,'aria-label':'设备昵称',autocomplete:'off'});
    alias.disabled=true;
    register.onchange=()=>{alias.disabled=!register.checked;};
    const status=help('请在各端选择同一专用文件夹。手动同步每次确认，也可在对比后选择自动同步。');
    status.setAttribute('role','status');
    const result=box('plus-results'), history=box('plus-group');
    const active=()=>!deviceSuspended && account===owner && seq===fetchId && !layout.private && !state.mode && result.isConnected;
    let generation=0;
    const remember=inp('checkbox','1');
    const autoBox=box('plus-group');
    const pairing=setupPairing(account,folder,{'选课草稿':plans,'界面偏好':looks,'成绩目标':goals,
      '课表考表':scopes.tables,'成绩档案':scopes.grades,'学习资料与答题':scopes.library,'增量同步':parts},active,()=>{
      user.value=pass.value=phrase.value='';
      remember.checked=false;
      invalidate();
    });
    clearDeviceFields=()=>{
      pairing.clear();
      generation++;
      folder.value=user.value=pass.value=phrase.value=alias.value='';
      register.checked=false;alias.disabled=true;
      result.replaceChildren();
    };
    const pauseAuto=()=>{
      const ctx=autoDevice;
      if(!ctx || ctx.account!==account || ctx.paused)return;
      interruptDeviceSync();
      ctx.paused=true;
      ctx.status='已暂停';
      void saveDeviceSync(ctx);
      renderAutoSync();
    };
    const forget=async()=>{
      if(!active())return;
      deviceEpoch++;
      interruptDeviceSync();
      autoDevice=null;
      clearDeviceFields();
      renderAutoSync();
      try {
        await deviceConfigWrite;
        await deviceConfigStore(account,{value:null});
        await deviceConfigStore(account+'-parts',{value:null});
        deviceBlocks.clear();
        if(active())status.textContent='已关闭自动同步并删除本机连接设置，云端与历史记录保留。';
      }catch{
        if(active())status.textContent='已停止本页同步，清除连接设置失败。请在浏览器中清除本应用的网站数据。';
      }
    };
    renderAutoSync=()=>{
      if(!active())return;
      const ctx=autoDevice?.account===account?autoDevice:null;
      autoBox.replaceChildren(node('strong','自动同步'));
      if(!ctx){
        autoBox.append(help('先读取云端对比。首次上传或两端一致后，可一次确认开启自动同步。'),
          btn('清除已记住的连接',forget));
        return;
      }
      const label=ctx.conflict?'等待手动对比':ctx.paused?'已暂停':'已开启';
      const fields=['备份项目',ctx.config.plans&&'选课草稿',ctx.config.looks&&'界面偏好',
        ctx.config.goals&&'成绩目标与学业自查',...Object.keys(archiveScopes).filter(k=>ctx.config[k]).map(k=>archiveScopes[k])].filter(Boolean);
      autoBox.append(line(label,fields.join(' · ')+' · '+(ctx.remember?'本机已加密记住':'仅当前窗口')),
        help(ctx.status || (ctx.conflict?'请手动对比并解决差异，然后重新开启。':'就绪')));
      if(ctx.lastAt)autoBox.append(help('上次同步 '+fmt(ctx.lastAt)));
      if(ctx.anchor?.payload){
        const waiting=portableDiff(ctx.anchor.payload,prefs);
        const groups=[...new Set(waiting.map(c=>archiveLabels[c.key]))];
        autoBox.append(help('常规项目较上次同步变更 '+waiting.length+' 项'+(groups.length?' · '+groups.join('、'):'')+'。可选档案需读取云端后核对。'));
      }
      if(ctx.conflict||ctx.retryAt>Date.now())autoBox.append(help('先检查网络和连接设置，再点下方对比。选择逐条核对并恢复需要的记录，重新对比一致后再开启。可在历史版本中找回恢复前快照。'));
      const actions=flex();
      if(!ctx.conflict){
        if(ctx.paused)actions.append(btn('恢复自动同步',async()=>{
          if(!active() || ctx!==autoDevice)return;
          ctx.paused=false;ctx.retryAt=0;ctx.status='正在恢复…';
          await saveDeviceSync(ctx);
          renderAutoSync();scheduleDeviceChange(0);
        }));
        else {
          actions.append(btn('暂停自动同步',pauseAuto));
          if(!deviceRun)actions.append(btn('立即同步',()=>{ctx.retryAt=0;scheduleDeviceChange(0);}));
        }
      }
      actions.append(btn(ctx.conflict?'重连并处理冲突':'使用现有连接对比',()=>compare(null,ctx)),
        btn('关闭并忘记连接',forget));
      autoBox.append(actions);
    };
    const invalidate=()=>{pairing.clear();generation++;result.replaceChildren();status.textContent='设置已修改，请重新对比。';};
    const personal=personalChoices();
    const controls=[folder,user,pass,phrase,plans,looks,parts,...personal.controls,...Object.values(scopes),goals,register,alias];
    for(const field of controls)field.oninput=invalidate;
    const currentDraft=()=> plans.checked ? apiGet('/api/selection?op=open') : null;
    const drawHistory=async()=>{
      history.replaceChildren(node('strong','本机历史版本'));
      try {
        const rows=await historyOperation(account);
        if(!active())return;
        if (!rows.length) history.append(help('首次同步后将保留最近三个加密快照。'));
        for (const entry of rows) history.append(line(fmt(entry.at),entry.reason||'加密快照',
          btn('对比并恢复',()=>compare(entry.archive,phrase.value?null:autoDevice)),
          btn('导出此快照',()=>{
            if(active())saveBlob(new Blob([JSON.stringify(entry.archive)],{type:'application/json'}),'campus-'+entry.at+'.json');
          })));
      } catch {if(active())history.append(help('浏览器未提供可写的历史存储。'));}
    };
    async function snapshotNow(){
      if(!active())return;
      const ctx=autoDevice?.account===account?autoDevice:null;
      const syncPhrase=phrase.value||ctx?.config.phrase;
      if(!syncPhrase || syncPhrase.length<10 || syncPhrase===pass.value){
        status.textContent='请先填写至少 10 位的独立备份口令。';
        return;
      }
      const turn=++generation;
      result.replaceChildren();
      status.textContent='正在生成迁移快照…';
      try{
        const selection=await currentDraft();
        if(!active() || turn!==generation)return;
        const capture=await deviceRecords(flags(),account);
        if(!active() || turn!==generation)return;
        const sealed=await sealPlans(syncPhrase,account,prefs,{
          at:Date.now(),draft:selection?.draft??undefined,appearance:looks.checked?safeAppearance(layout):undefined,
          personal:personalSnapshot(prefs,personal.flags()),records:capture?.records,goals:goals.checked?deviceGoals(prefs):undefined
        });
        if(!active() || turn!==generation)return;
        await historyOperation(account,sealed,'手动迁移快照');
        if(!active() || turn!==generation)return;
        status.textContent='已在本机生成加密迁移快照，可在历史版本中导出。';
        phrase.value='';
        await drawHistory();
      }catch(e){
        if(active() && turn===generation)status.textContent=e.message==='size'||e.message?.includes('20 MiB')?'档案过大，请减少勾选范围。':
          '生成快照失败，请检查本机存储、档案与登录。';
      }
    }
    async function compare(snapshot,ctx) {
      if(!active() || ctx && (ctx!==autoDevice || ctx.account!==account))return;
      if(ctx && !snapshot){
        folder.value=ctx.config.folder;
        user.value=ctx.config.user;
        pass.value=phrase.value='';
        plans.checked=ctx.config.plans;
        looks.checked=ctx.config.looks;
        parts.checked=!!ctx.config.parts;
        for(const [key,field] of Object.entries(scopes))field.checked=!!ctx.config[key];
        goals.checked=!!ctx.config.goals;
        alias.value=ctx.config.alias||'';
        register.checked=!!ctx.config.alias;
        alias.disabled=!register.checked;
        remember.checked=ctx.remember;
      }
      const profile=ctx?.config||{folder:folder.value.trim(),user:user.value,pass:pass.value,phrase:phrase.value};
      const syncPhrase=profile.phrase;
      deviceEpoch++;
      pauseAuto();
      const turn=++generation;
      result.replaceChildren();
      if(syncPhrase.length<10 || (!snapshot && (!profile.folder || !profile.user || !profile.pass || profile.pass===syncPhrase))) {
        status.textContent='请填完整信息，使用至少 10 位、与应用密码不同的加密口令。';return;
      }
      const valid=()=>active() && turn===generation && !deviceSuspended;
      const dav=deviceTransfer({...profile,parts:parts.checked},account,
        (action,data)=>sendDeviceData({config:profile,account},action,data),
        ()=>{if(!valid())throw Error('inactive');},
        (label,n,total)=>{if(valid())status.textContent=label+' · '+Math.floor(n/total*100)+'%';});
      status.textContent='正在读取加密版本…';
      try {
        const remote=snapshot?{archive:snapshot}:await dav('download');
        if(!valid())return;
        const file=remote.opened||(remote.archive ? await recoverPlans(syncPhrase,account,remote.archive,true):null);
        if(!valid())return;
        const deviceId=snapshot?'':installationId(account,register.checked);
        const config={...profile,parts:parts.checked,plans:plans.checked,looks:looks.checked,goals:goals.checked,...flags(),deviceId,
          alias:!snapshot && register.checked?(alias.value.trim()||deskInfo?.channel||'我的设备').slice(0,32):''};
        const roster=snapshot?[]:deviceRoster(file?.devices?.roster);
        const me=roster.find(t=>t.id===deviceId);
        if(me && me.state!=='active'){
          status.textContent=me.state==='paused'?'本机已暂停，请在其他设备恢复登记。':'本机已从设备列表移除，已停止同步。';
          return;
        }
        const selection=await currentDraft();
        if(!valid())return;
        const capture=await deviceRecords(config,account);
        if(!valid())return;
        const incoming=scopedRecords(config,file?.devices?.records);
        const transfer=snapshot?personalRestore(file?.devices,personal.flags()):{};
        const preview=capture && file?await deviceRecords(config,account,'preview',capture,incoming):null;
        if(!valid())return;
        const needsMerge=preview && !recordsEqual(preview.records,capture.records);
        const local=()=>JSON.stringify([prefs,looks.checked?safeAppearance(layout):null]);
        const signature=local();
        const stable=async()=>{
          if(capture && (await deviceRecords(config,account)).revision!==capture.revision)throw Error('changed');
          if(!valid() || local()!==signature)throw Error('changed');
        };
        const pack=(upload=false)=>sealPlans(syncPhrase,account,prefs,{
          at:Date.now(),
          draft:plans.checked?selection?.draft??undefined:upload?file?.devices?.draft:undefined,
          appearance:looks.checked?safeAppearance(layout):upload?file?.devices?.appearance:undefined,
          personal:snapshot?personalSnapshot(prefs,Object.keys(transfer)):undefined,
          absentBeforeRestore:snapshot?Object.keys(transfer).filter(k=>prefs[k]==null):undefined,
          records:upload?deviceExtras(file?.devices,capture?.records):capture?.records,
          roster:upload?rosterUpdate(roster,config):undefined,
          goals:goals.checked?deviceGoals(prefs):upload?file?.devices?.goals:undefined,
        });
        const data=file?.payload;
        const draft=plans.checked && file?.devices?.draft;
        const changes=portableDiff(prefs,data||{});
        const conflict=changes.filter(x=>x.key==='tasks' && x.current && x.remote);
        status.textContent=file ? '已解密 · '+fmt(file.devices?.at)+' · '+changes.length+' 个数据项不同，'+conflict.length+' 条日程冲突。':'云端未建立备份，可上传本机版本。';
        const busy=async fn=>{
          if(!valid() || local()!==signature) return invalidate();
          const fields=Array.from(main.querySelectorAll('input,select,button')).filter(f=>!f.disabled);
          for(const field of fields)field.disabled=true;
          status.textContent='正在保存加密快照…';
          try {
            const backup=await pack(fn==='upload');
            await stable();
            await historyOperation(account,snapshot||!remote.archive?backup:fn==='upload'?remote.archive:backup,
              fn==='upload'?'上传前':snapshot?'历史恢复前':'云端恢复前');
            if(!valid() || local()!==signature)throw Error('changed');
            if(fn==='upload') {
              if(needsMerge)throw Error('changed');
              await stable();
              await dav('upload',{archive:backup,etag:remote.etag});
            } else {
              const next=mergePortable(prefs,data,fn);
              const useRemote=key=>!fn.choices || fn.choices.some(row=>row.key===key && row.side==='remote');
              for(const [k,v] of Object.entries(transfer)){
                if(!useRemote(k))continue;
                if(v===undefined){
                  if(fn==='replace'||fn.choices)delete next[k];
                }else if(fn==='replace'||fn.choices||next[k]==null)next[k]=v;
              }
              if(config.goals && useRemote('goals'))restoreGoals(next,file.devices?.goals,fn==='replace'||!!fn.choices);
              const restoreDraft=draft && (fn.choices?useRemote('draft'):fn==='replace'||!selection?.draft);
              if(restoreDraft && !selection?.owner)throw Error('changed');
              await installDeviceVersion(account,next,()=>valid() && local()===signature,
                restoreDraft?selection:null,draft,looks.checked && useRemote('appearance') && file.devices?.appearance);
              if(valid() && needsMerge)await deviceRecords(config,account,'merge',capture,incoming);
            }
            if(valid()) {
              pass.value=phrase.value='';
              result.replaceChildren();
              status.textContent=fn==='upload'?'已上传加密版本。':'已恢复到本机，原版本可在历史中找回。';
            }
          } catch(e){
            if(valid())status.textContent=e.message==='size'?'加密包过大，请减少勾选范围。':
              fn==='upload'?'上传未完成，请重新对比并核对 WebDAV 写权限和版本。':'恢复未全部完成，请核对本机档案及选课草稿，必要时从历史恢复。';
          } finally {
            if(valid()) {
              for(const field of fields)field.disabled=false;
              result.replaceChildren();drawHistory();
            }
          }
        };
        if(!snapshot && roster.some(t=>t.state!=='removed')){
          const confirm=box('desk-flex');
          const manage=(item,change)=>{
            const action={paused:'暂停',removed:'移除',active:'恢复'}[change];
            const commit=btn('确认'+action,async()=>{
              if(!valid())return;
              commit.disabled=true;
              try{
                const updated=roster.map(row=>row.id===item.id?{...row,state:change}:row);
                const archive=await sealPlans(syncPhrase,account,file.payload,{
                  at:file.devices.at,appearance:file.devices.appearance,draft:file.devices.draft,
                  goals:file.devices.goals,records:deviceExtras(file.devices),roster:updated
                });
                if(!valid())return;
                await historyOperation(account,remote.archive,'变更设备前');
                if(!valid())return;
                await dav('upload',{archive,etag:remote.etag});
                if(!valid())return;
                invalidate();
                status.textContent='设备清单已更新，请重新对比。';
                await drawHistory();
              }catch{
                if(valid())status.textContent='修改未确认，请重新对比设备清单。';
              }finally{commit.disabled=false;}
            },'primary');
            confirm.replaceChildren(help('确认'+action+'设备「'+item.label+'」？'),commit,btn('取消',()=>confirm.replaceChildren()));
          };
          result.append(showDeviceRoster(roster,deviceId,remote.etag?manage:null),confirm);
        }
        if(file) {
          result.append(help('文件内有 '+Object.keys(data.courseNotes||{}).length+' 门课的笔记，'+(file.devices?.draft?'含选课方案。':'不含选课方案。')));
          const extra={};
          for(const [k,v] of Object.entries(transfer))extra[k]=[prefs[k],v];
          const removed=Object.keys(transfer).filter(k=>transfer[k]===undefined&&prefs[k]!=null);
          if(removed.length)result.append(help('以下资料在恢复前为空，替换或逐项选用文件时会清除对应记录：'+removed.map(k=>personalLabels[k]).join('、')+'。'));
          if(snapshot&&file.devices?.personal){
            const available=Object.keys(file.devices.personal).filter(k=>Object.hasOwn(personalLabels,k));
            if(available.length)result.append(help('文件另含 '+available.map(k=>personalLabels[k]).join('、')+'。本次选择 '+Object.keys(transfer).length+' 组。'));
          }
          if(draft)extra.draft=[selection?.draft??undefined,draft];
          if(looks.checked && file.devices?.appearance)extra.appearance=[safeAppearance(layout),safeAppearance(file.devices.appearance)];
          if(config.goals && file.devices?.goals){
            extra.goals=[deviceGoals(prefs),deviceGoals(file.devices.goals)];
            const g=extra.goals[1];
            result.append(help('备份含 '+Object.keys(g.courseTargets).length+' 项成绩目标和 '+Object.keys(g.pathChecks).length+' 条学业自查备注。'));
          }
          if(preview)result.append(showDeviceDiff(config,capture.records,incoming,preview.records));
          result.append(transferPreview(prefs,data,busy,invalidate,extra));
        }
        if(!snapshot) {
          if(remote.etag===undefined)result.append(help('服务未提供强版本标记，已关闭上传以防覆盖其他设备的修改。'));
          else if(needsMerge)result.append(help('云端含本机缺少或更新的档案，请先确认恢复并重新对比。'));
          else result.append(btn(file?'用本机版本覆盖云端':'上传本机加密版本',()=>busy('upload'),'primary'));
        }
        if(!snapshot && remote.etag!==undefined){
          const baseline=deviceProjection(config,prefs,{appearance:layout,draft:selection?.draft,goals:prefs,records:capture?.records});
          const matched=!file || baseline===deviceProjection(config,file.payload,file.devices);
          if(!matched){
            result.append(help('开启自动同步前，请先合并、替换或上传，再次对比确认两端一致。'));
          }else{
            const launch=btn(file?'开启自动同步':'开启自动同步并首次上传',async()=>{
              if(!valid() || deviceSuspended || state.health==='signed-out' || local()!==signature)return invalidate();
              launch.disabled=true;
              const token=++deviceEpoch;
              const ok=()=>token===deviceEpoch && valid() && local()===signature;
              try {
                const base=await digest(baseline);
                if(!ok())return;
                if(config.plans){
                  const latest=await currentDraft();
                  if(!ok() || latest?.owner!==selection?.owner || JSON.stringify(latest?.draft)!==JSON.stringify(selection?.draft))
                    throw Error('changed');
                }
                await stable();
                if(!ok())return;
                if(!file || config.alias && config.alias!==me?.label){
                  const backup=await pack(true);
                  if(!ok())return;
                  await historyOperation(account,remote.archive||backup);
                  await stable();
                  if(!ok())return;
                  await dav('upload',{archive:backup,etag:remote.etag??null});
                }
                if(!ok())return;
                interruptDeviceSync();
                autoDevice=null;
                await deviceConfigWrite;
                if(!ok())return;
                if(!remember.checked)await deviceConfigStore(account,{value:null});
                if(!ok())return;
                const ctx=autoDevice={account,config,base,anchor:deviceAnchor(config,baseline,base),etag:remote.etag,remember:remember.checked,
                  paused:false,conflict:false,lastAt:Date.now(),status:'已确认，同步将在此应用前台运行。'};
                if(ctx.remember)await saveDeviceSync(ctx,true);
                if(!ok())return;
                pass.value=phrase.value='';
                result.replaceChildren();
                status.textContent=ctx.paused?'连接设置未保存，已暂停。':'本机改动稍后上传，每两分钟检查云端。冲突时自动暂停。';
                renderAutoSync();
                scheduleDeviceChange(1000);
                void drawHistory();
              } catch {
                if(valid())status.textContent='无法开启，检查本机存储及云端版本后请重新对比。';
              } finally {launch.disabled=false;}
            },'primary');
            result.append(box('plus-group',
              help('确认后自动双向同步。后台、隐私模式、离线时暂停。两端独立修改将自动合并。同一字段冲突或整组清空时暂停核对。'),
              label('本浏览器加密记住连接，重启后继续',remember),
              help('默认仅本次使用。勾选会用浏览器不可导出的密钥加密保存两种口令，仅建议在个人设备使用。'),launch));
          }
        }
      } catch(e){if(valid()) status.textContent=e.kind==='input'||e.kind==='config'?e.message:
        '无法对比，请核对地址、权限、账号、选择的档案与口令。勾选选课方案时需保持教务登录。';}
    }
    const campus=box('plus-group');
    function drawCampus(){
      const grid=box('sync-overview');
      campus.replaceChildren(box('plus-top',node('h3','校园数据'),btn('检查状态',drawCampus)),help(updatesQuality()),grid);
      for(const [key,name] of [['schedule','课表'],['exams','考表'],['card','校园卡'],['power','电量'],['inbox','消息'],['news','公告']]){
        const btnSync=btn(pendingModules.has(key)?'加载中':moduleErrors.has(key)?'重试':'刷新',async()=>{
          if(!active())return;
          btnSync.disabled=true;
          try {await partial(key);}
          catch(err){if(active())notifyUI(err.message);}
          finally {if(active())drawCampus();}
        });
        btnSync.disabled=pendingModules.has(key);
        grid.append(line(name,(moduleErrors.has(key)?'上次失败 · ':'')+fmt(stamps[key]),btnSync));
      }
      campus.append(flex(btn('查看变更',()=>open('impact')),btn('校园服务诊断',()=>open('diagnostics')),
        btn('同步偏好',()=>open('settings',{key:'academic'}))));
    }
    drawCampus();
    const archiveFile=inp('file','',{accept:'.json',hidden:true});
    archiveFile.onchange=async()=>{
      const input=archiveFile.files[0];
      archiveFile.value='';
      if(!input || !active())return;
      const turn=++generation;
      result.replaceChildren();
      try{
        if(input.size>28*1024*1024)throw Error();
        const snapshot=JSON.parse(await input.text());
        if(!snapshot || typeof snapshot.body!=='string')throw Error();
        if(active() && turn===generation)await compare(snapshot,phrase.value?null:autoDevice);
      }catch{if(active() && turn===generation)status.textContent='文件过大或格式无效。';}
    };
    main.append(box('desk-sensitive plus-results',campus,autoBox,
      box('plus-group',node('h3','WebDAV 加密同步'),
        help('默认同步个人日程、复习、笔记、消费分类等备份项目。请使用可信的公网 HTTPS 目录，已存在的同名备份会在确认上传后替换。'),
        label('专用文件夹',folder),flex(label('用户名',user),label('应用密码',pass)),label('加密口令',phrase),
        pairing.view,node('strong','可选迁移范围'),
        flex(label('选课草稿',plans),label('界面偏好',looks),label('成绩目标与学业自查',goals),
          ...Object.entries(scopes).map(([k,field])=>label(archiveScopes[k],field))),
        help('只迁移本账号已保存的档案，课程资料包含提取的正文。独立备份加密前最多 20 MiB。未勾选的档案不新增，云端原有内容保留。'),
        label('分片增量同步（所有设备均需使用 v2.2.3 或更新版本）',parts),
        help('大于约 2.8 MB 或已经分片的云端备份自动使用新格式。中断后重新对比可续传。请保留网盘中的分片，未引用的旧分片会占用空间。'),
        flex(label('在加密设备清单登记本机',register),label('设备昵称',alias)),
        help('确认上传或开启自动同步时登记。随机编号保存在本机，云端清单与备份一同加密。'),
        help('合并时保留本机草稿，替换时使用文件中的草稿。勾选外观会应用备份中的主题与布局。手动同步不保存口令，校园登录与助手密钥不参与同步。'),
        personal.area,
        flex(btn('读取云端并对比',()=>compare(),'primary'),btn('创建迁移快照',snapshotNow),
          btn('读取迁移文件',()=>archiveFile.click()),archiveFile),
        help('创建快照只写入本机。导出后在另一设备输入原口令，再读取文件。恢复草稿、界面偏好和学习档案前请勾选对应项目。'),status),
      result,history,vaultControls()));
    renderAutoSync();
    drawHistory();
  };
`;
