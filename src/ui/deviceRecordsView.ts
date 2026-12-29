// Browser-side helpers share the existing encrypted archive and the desk's account guards.
export const deviceRecordsView = String.raw`
  const archiveScopes={tables:'所有学期课表与考表',grades:'成绩档案',library:'课程资料与答题记录'};
  function deviceGoals(source={}){
    const clean={};
    for(const key of ['courseTargets','pathChecks']){
      const data=source[key]??{};
      const rows=Object.keys(data).sort();
      if(typeof data!=='object'||Array.isArray(data)||rows.length>1000)throw Error('conflict');
      clean[key]={};
      for(const id of rows){
        if(id.length>1024 || !id.startsWith('['))throw Error('conflict');
        const pair=JSON.parse(id), r=data[id];
        if(!Array.isArray(pair))throw Error('conflict');
        if(key==='courseTargets'){
          if(pair.length!==2 || !pair[0] || typeof pair[1]!=='string')throw Error('conflict');
          const course=JSON.parse(pair[1]);
          if(!Array.isArray(course) || course.length!==2 || !course.every(s=>typeof s==='string'))throw Error('conflict');
          const fields=['target','usualWeight','usual','midWeight','mid'];
          if(!fields.every(k=>Number.isFinite(r?.[k]) && r[k]>=0 && r[k]<=100) ||
            r.usualWeight+r.midWeight>=100)throw Error('conflict');
          clean[key][id]=Object.fromEntries(fields.map(k=>[k,r[k]]));
        }else{
          if(pair.length!==3 || !Number.isSafeInteger(pair[0]) || typeof pair[1]!=='string' ||
             typeof r!=='string'||!r.trim()||r.length>320)throw Error('conflict');
          clean[key][id]=r;
        }
      }
    }
    return clean;
  }
  function restoreGoals(next,source,replace){
    if(!source)return;
    const incoming=deviceGoals(source);
    for(const key of Object.keys(incoming)){
      next[key]=replace?incoming[key]:{...incoming[key],...next[key]};
      if(Object.keys(next[key]).length>1000)throw Error('conflict');
    }
  }
  const scopedRecords=(config,records)=>({
    ...(config.tables?{schedules:records?.schedules??[],papers:records?.papers??[]}:{}),
    ...(config.grades?{grades:records?.grades??[]}:{}),
    ...(config.library?{library:records?.library??{}}:{}),
  });
  function deviceExtras(file,selected){
    const records={};
    for(const key of ['schedules','papers','grades','library']){
      if(selected?.[key]!==undefined)records[key]=selected[key];
      else if(file?.records?.[key]!==undefined)records[key]=file.records[key];
    }
    return Object.keys(records).length?records:undefined;
  }
  const withRecords=config=>Object.keys(archiveScopes).some(k=>config[k]===true);
  const recordsEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  async function deviceRecords(config,account,op='read',local,remote,signal){
    if(!withRecords(config))return null;
    const allowed=()=>account===owner && !state.mode && !layout.private && !deviceSuspended &&
      !signal?.aborted && !['expired','signed-out'].includes(state.health);
    if(!allowed())throw Error('inactive');
    const scope=Object.fromEntries(Object.keys(archiveScopes).map(k=>[k,!!config[k]]));
    const result=await apiPost('/api/device-archive',{
      op,owner:account,scope,revision:local?.revision,
      records:op==='read'?undefined:scopedRecords(config,remote),
    },undefined,signal);
    if(!allowed())throw Error('inactive');
    if(op!=='merge'){
      if(!result?.records || !result.revision)throw Error('conflict');
      return result;
    }
    if(!result?.merged)throw Error('conflict');
    if(result.changedTables){
      try{
        const data=await get('local');
        if(allowed() && data.brief.principal===state.brief.principal)applyAcademicData(state.brief,data,'schedule');
      }catch{if(allowed())notifyUI('课表已合并，请刷新查看。');}
    }
    return result;
  }
  function showDeviceDiff(config,local,remote,merged){
    const view=box('plus-group',node('strong','学期与学习档案'));
    const count=(a,b,key)=>'本机 '+(a?.[key]?.length||0)+' · 备份 '+(b?.[key]?.length||0);
    const details=(name,key,id,metric)=>{
      const byId=s=>new Map(s[key].map(x=>[id(x),x]));
      const left=byId(local),right=byId(remote);
      const rows=el('details',{},[node('summary',name+' · '+count(local,remote,key))]);
      for(const r of merged[key]){
        const l=left.get(id(r)),b=right.get(id(r));
        const source=recordsEqual(l,b)?'一致':recordsEqual(r,l)?'保留本机':'采用备份';
        rows.append(line(id(r),metric(r)+' · '+source+' · '+fmt(r.syncedAt||r.at)));
      }
      view.append(rows);
    };
    if(config.tables){
      details('课表','schedules',s=>s.semesterId,s=>s.courses.length+' 条');
      details('考表','papers',s=>s.semesterId+' · '+(s.examType==='all'?'全部':'类型 '+s.examType),s=>s.exams.length+' 场');
    }
    if(config.grades)details('成绩档案','grades',g=>g.term,g=>g.rows.length+' 门');
    if(config.library){
      const files=s=>Object.values(s.library).reduce((n,v)=>n+v.files.length,0);
      view.append(line('课程资料','本机 '+files(local)+' 份 · 备份 '+files(remote)+' 份 · 合并后 '+files(merged)+' 份'));
    }
    view.append(help('下方的恢复方式只影响常规项目。勾选的档案将按学期增补并保留较新记录，资料按内容合并。取消勾选后可重新对比。'));
    return view;
  }
  const deviceIdPattern=/^[a-zA-Z0-9+/]{22}==$/;
  function installationId(account,create){
    const key=account+'-device-install';
    const saved=read(key,'');
    if(typeof saved==='string' && deviceIdPattern.test(saved))return saved;
    if(!create)return '';
    const id=binary64(crypto.getRandomValues(new Uint8Array(16)));
    if(!store(key,id))throw Error('storage');
    return id;
  }
  function deviceRoster(input=[]){
    if(!Array.isArray(input) || input.length>64)throw Error('conflict');
    const ids=new Set();
    return input.map(item=>{
      const {id,label,at,version,state}=item||{};
      if(typeof id!=='string' || !deviceIdPattern.test(id) || ids.has(id) ||
        typeof label!=='string' || !label.trim() || label.length>32 ||
        !Number.isSafeInteger(at) || at<0 || at>8640000000000000 ||
        typeof version!=='string' || version.length>30 ||
        !['active','paused','removed'].includes(state))throw Error('conflict');
      ids.add(id);
      return {id,label,at,version,state};
    });
  }
  function rosterUpdate(roster,config){
    const {deviceId,alias}=config;
    const entry=roster.find(t=>t.id===deviceId);
    if(entry && entry.state!=='active')throw Error('disabled');
    if(!deviceId || !alias)return roster.length?roster:undefined;
    const version=typeof deskInfo==='object' && deskInfo?.version || '';
    const me={id:deviceId,label:alias,version,at:Date.now(),state:'active'};
    return deviceRoster([me,...roster.filter(t=>t.id!==deviceId)]);
  }
  function showDeviceRoster(roster,self,manage){
    const view=box('plus-group',node('strong','已登记设备'));
    for(const entry of roster.filter(t=>t.state!=='removed')){
      const mine=entry.id===self,paused=entry.state==='paused';
      const ops=!mine && manage?[
        btn(paused?'恢复':'暂停',()=>manage(entry,paused?'active':'paused')),
        btn('移除',()=>manage(entry,'removed')),
      ]:[];
      view.append(line(entry.label+(mine?' · 本机':''),
        [paused?'已暂停':Date.now()-entry.at<20*60000?'近期活跃':'已登记',entry.version,'上次活动 '+fmt(entry.at)].filter(Boolean).join(' · '),...ops));
    }
    view.append(help('注册设备前台同步时约每 15 分钟更新活动时间，不代表实时在线。暂停或移除将在该设备下次联网检查时生效。不会清除对方本地文件。设备遗失时请在 WebDAV 服务端撤销权限，并更换目录与口令。'));
    return view;
  }
`;
