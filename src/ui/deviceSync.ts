export const deviceSync = String.raw`
  // Retain the three previous encrypted local snapshots, including before restores.
  function historyOperation(account, add) {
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
            rows=[{archive:add,at:Date.now()},...rows].slice(0,3);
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
  panels.devices = () => {
    if (layout.private || !owner || state.mode) return main.append(help('请在登录后退出隐私模式使用跨设备同步。'));
    const account=owner, seq=fetchId;
    const folder=inp('url','',{placeholder:'https://dav.example.com/campus/','aria-label':'专用文件夹'});
    const user=inp('text','',{autocomplete:'off','aria-label':'WebDAV 用户名'});
    const pass=inp('password','',{autocomplete:'new-password','aria-label':'WebDAV 应用密码'});
    const phrase=inp('password','',{autocomplete:'new-password','aria-label':'备份加密口令',minlength:10});
    const plans=inp('checkbox','1'), looks=inp('checkbox','1');
    const status=help('请在各端选择同一专用文件夹。每次同步需本人确认。');
    status.setAttribute('role','status');
    const result=box('plus-results'), history=box('plus-group');
    const active=()=>account===owner && seq===fetchId && !layout.private && result.isConnected;
    let generation=0;
    const invalidate=()=>{generation++;result.replaceChildren();status.textContent='设置已修改，请重新对比。';};
    const controls=[folder,user,pass,phrase,plans,looks];
    for(const field of controls)field.oninput=invalidate;
    const currentDraft=()=> plans.checked ? apiGet('/api/selection?op=open') : null;
    async function writeDraft(snapshot,draft) {
      const current=await currentDraft();
      if(!active() || !current || current.owner!==snapshot.owner ||
          JSON.stringify(current.draft)!==JSON.stringify(snapshot.draft)) throw Error('changed');
      const res=await fetch('/api/selection?op=save',{method:'POST',mode:'same-origin',redirect:'error',
        credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Uestc-Ui':'1','X-Selection-Owner':current.owner},
        body:JSON.stringify(draft)});
      if(!res.ok || !(await res.json()).ok) throw Error('draft');
      document.dispatchEvent(new Event('selection-reset'));
    }
    const drawHistory=async()=>{
      history.replaceChildren(node('strong','本机历史版本'));
      try {
        const rows=await historyOperation(account);
        if(!active())return;
        if (!rows.length) history.append(help('首次同步后将保留最近三个加密快照。'));
        for (const entry of rows) history.append(line(fmt(entry.at),'加密快照',btn('对比并恢复',()=>compare(entry.archive))));
      } catch {if(active())history.append(help('浏览器未提供可写的历史存储。'));}
    };
    async function compare(snapshot) {
      if(!active())return;
      const turn=++generation;
      result.replaceChildren();
      if(phrase.value.length<10 || (!snapshot && (!folder.value || !user.value || !pass.value || pass.value===phrase.value))) {
        status.textContent='请填完整信息，使用至少 10 位、与应用密码不同的加密口令。';return;
      }
      const valid=()=>active() && turn===generation;
      const dav=(action,data={})=>apiPost('/api/devices',{action,owner,folder:folder.value.trim(),user:user.value,pass:pass.value,...data});
      status.textContent='正在读取加密版本…';
      try {
        const remote=snapshot?{archive:snapshot}:await dav('download');
        if(!valid())return;
        const file=remote.archive ? await recoverPlans(phrase.value,account,remote.archive,true):null;
        if(!valid())return;
        const selection=await currentDraft();
        if(!valid())return;
        const local=()=>JSON.stringify([prefs,looks.checked?safeAppearance(layout):null]);
        const signature=local();
        const pack=()=>sealPlans(phrase.value,account,prefs,{
          at:Date.now(),draft:selection?.draft??undefined,appearance:looks.checked?safeAppearance(layout):undefined,
        });
        const data=file?.payload;
        const draft=plans.checked && file?.devices?.draft;
        const changes=backupKeys.filter(k=>JSON.stringify(prefs[k])!==JSON.stringify(data?.[k]));
        const conflict=(data?.tasks||[]).filter(t=>(prefs.tasks||[]).some(x=>x.id===t.id && JSON.stringify(x)!==JSON.stringify(t)));
        status.textContent=file ? '已解密 · '+fmt(file.devices?.at)+' · '+changes.length+' 个数据项不同，'+conflict.length+' 条日程冲突。':'云端未建立备份，可上传本机版本。';
        const busy=async fn=>{
          if(!valid() || local()!==signature) return invalidate();
          for(const field of [...controls,...main.querySelectorAll('button')])field.disabled=true;
          status.textContent='正在保存加密快照…';
          try {
            const backup=await pack();
            if (!valid() || local()!==signature) throw Error('changed');
            await historyOperation(account,snapshot||!remote.archive?backup:fn==='upload'?remote.archive:backup);
            if(!valid() || local()!==signature)throw Error('changed');
            if(fn==='upload') {
              await dav('upload',{archive:backup,etag:remote.etag});
            } else {
              const next=mergePortable(prefs,data,fn);
              if (vault ? !(await writeProtected(next)) : !store(owner,next)) throw Error('write');
              if(!valid())return;
              prefs=next;
              if(looks.checked && file.devices?.appearance) {Object.assign(layout,safeAppearance(file.devices.appearance));saveAppearance();}
              makeIndex();todayStrip();scheduleTray();
              if(draft && (fn==='replace'||!selection?.draft)) await writeDraft(selection,draft);
            }
            if(valid()) {
              pass.value=phrase.value='';
              result.replaceChildren();
              status.textContent=fn==='upload'?'已上传加密版本。':'已恢复到本机，原版本可在历史中找回。';
            }
          } catch(e){
            if(valid())status.textContent=fn==='upload'?'上传未完成，请重新对比并核对 WebDAV 写权限和版本。':'恢复未全部完成，请核对本机数据及选课草稿，必要时从历史恢复。';
          } finally {
            if(valid()) {
              for(const field of [...controls,...main.querySelectorAll('button')])field.disabled=false;
              result.replaceChildren();drawHistory();
            }
          }
        };
        if(file) {
          result.append(help('文件内有 '+Object.keys(data.courseNotes||{}).length+' 门课的笔记，'+(file.devices?.draft?'含选课方案。':'不含选课方案。')));
          for(const t of conflict.slice(0,15))result.append(line(t.name,'文件中的时间 '+t.date+' '+t.from+'–'+t.to));
          result.append(transferPreview(prefs,data,busy,invalidate));
        }
        if(!snapshot) {
          if(remote.etag===undefined)result.append(help('服务未提供强版本标记，已关闭上传以防覆盖其他设备的修改。'));
          else result.append(btn(file?'用本机版本覆盖云端':'上传本机加密版本',()=>busy('upload'),'primary'));
        }
      } catch {if(valid()) status.textContent='无法对比，请核对地址、权限、账号及口令。勾选选课方案时需保持教务登录。';}
    }
    main.append(box('desk-sensitive plus-results',
      box('plus-group',node('h3','WebDAV 加密同步'),
        help('仅同步个人日程、复习、笔记、消费分类等备份项目。请使用可信的公网 HTTPS 目录，已存在的同名备份会在确认上传后替换。'),
        label('专用文件夹',folder),flex(label('用户名',user),label('应用密码',pass)),label('加密口令',phrase),
        flex(label('包含选课草稿',plans),label('包含界面偏好',looks)),
        help('合并时保留本机草稿，替换时使用文件中的草稿。勾选外观会应用备份中的主题与布局。两种口令均不保存，校园登录与助手密钥不参与同步。'),
        btn('读取云端并对比',()=>compare(),'primary'),status),
      result,history));
    drawHistory();
  };
`;
