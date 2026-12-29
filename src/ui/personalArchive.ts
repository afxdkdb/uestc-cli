export const personalArchive = String.raw`
  const personalLabels={myPlaces:'地点与楼间路线',lifeLog:'个人生活记录',merit:'保研与奖学金方案',growth:'成长中心',house:'宿舍账本',pocket:'补记支出',spendTarget:'月储蓄目标',roomNotes:'教室体验'};
  // Only explicit, encrypted file transfers include these groups. Never expand a previously authorized cloud scope.
  function personalSnapshot(source,selected){
    const text=(s,max=256)=>typeof s==='string'&&s.length<=max;
    const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
    const shape=(r,keys)=>record(r)&&Object.keys(r).every(k=>keys.split(' ').includes(k));
    const array=(a,max,ok)=>Array.isArray(a)&&a.length<=max&&a.every(ok);
    const str=s=>text(s);
    const rows=(a,max,fields)=>array(a,max,r=>shape(r,fields)&&Object.values(r).every(t=>t==null||str(t)||Number.isFinite(t)||typeof t==='boolean'));
    const price=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000;
    const result={};
    for(const k of Object.keys(personalLabels)){
      if(!selected.includes(k)||source?.[k]==null)continue;
      const v=source[k];
      let ok=false;
      if(k==='lifeLog')ok=rows(v,300,'name type date time done')&&v.every(r=>str(r.name)&&examDate(r.date)&&str(r.type)&&(!r.time||validTime(r.time)));
      if(k==='merit')ok=shape(v,'school source year base rules grades ranks evidence')&&str(v.school)&&str(v.source)&&str(v.year)&&
        rows([v.base],1,'credits gpa')&&shape(v.rules,'weights caps goal rankLimit')&&[v.rules.goal,v.rules.rankLimit].every(x=>x===null||Number.isFinite(x))&&
        [v.rules.weights,v.rules.caps].every(a=>array(a,3,x=>x==null||Number.isFinite(x))&&a.length===3)&&rows(v.grades,50,'name credits gpa')&&
        rows(v.ranks,50,'day place total')&&rows(v.evidence,80,'name category day level points proof');
      if(k==='myPlaces')ok=array(v,80,r=>shape(r,'name site detail meters ride buffer legs')&&str(r.name)&&str(r.detail)&&['sh','qsh'].includes(r.site)&&
        (r.meters==null||Number.isFinite(r.meters))&&Number.isFinite(r.buffer)&&typeof r.ride==='boolean'&&rows(r.legs||[],240,'to meters buffer ride'))&&
        v.reduce((n,r)=>n+(r.legs?.length||0),0)<=240;
      if(k==='growth')ok=array(v,400,r=>shape(r,'id title track stage kind project who start due time note check url')&&
        [r.id,r.title,r.stage,r.kind,r.project,r.who].every(str)&&Object.hasOwn(growthTracks,r.track)&&typeof r.track==='string'&&
        examDate(r.start)&&examDate(r.due)&&r.start<=r.due&&validTime(r.time)&&text(r.note,3000)&&text(r.url,500)&&
        (!r.url||(/^https:\/\//i.test(r.url)&&!new URL(r.url).username&&!new URL(r.url).password))&&
        array(r.check,30,c=>shape(c,'name done')&&text(c.name,1500)&&typeof c.done==='boolean'));
      if(k==='pocket')ok=rows(v,600,'id date time cat desc amt')&&v.every(r=>str(r.id)&&examDate(r.date)&&validTime(r.time)&&price(r.amt));
      if(k==='spendTarget')ok=Number.isFinite(v)&&v>=0&&v<=100000;
      if(k==='house')ok=shape(v,'members items')&&array(v.members,12,n=>text(n,20)&&n.length)&&new Set(v.members).size===v.members.length&&
        array(v.items,512,r=>shape(r,'by id people cents type date note')&&str(r.id)&&str(r.note)&&str(r.type)&&examDate(r.date)&&
          v.members.includes(r.by)&&(r.type==='结算'?Number.isSafeInteger(r.cents)&&r.cents>0&&r.cents<=5120000000:price(r.cents))&&array(r.people,12,n=>v.members.includes(n))&&r.people.length>0&&new Set(r.people).size===r.people.length);
      if(k==='roomNotes')ok=record(v)&&Object.keys(v).length<=300&&Object.entries(v).every(([id,r])=>text(id,512)&&id.startsWith('[')&&
        shape(r,'tags quiet walk')&&str(r.quiet)&&(r.walk===null||Number.isFinite(r.walk))&&array(r.tags,3,str));
      if(!ok)throw Error('invalid personal record');
      result[k]=structuredClone(v);
    }
    return result;
  }
  function personalRestore(devices,selected){
    const values=personalSnapshot(devices?.personal,selected);
    // Only a pre-restore snapshot can explicitly mark an absent group. Old files omit unselected fields.
    const missing=devices?.absentBeforeRestore;
    if(Array.isArray(missing)){
      for(const k of Object.keys(personalLabels)){
        if(selected.includes(k)&&missing.includes(k)&&!Object.hasOwn(values,k))values[k]=undefined;
      }
    }
    return values;
  }
  function personalChoices(){
    const fields=Object.entries(personalLabels).map(([key,name])=>{
      const field=inp('checkbox','');
      const value=prefs[key];
      return {field,key,row:label(name+' · '+(Array.isArray(value)?value.length:value!=null?1:0),field)};
    });
    return {flags:()=>fields.filter(f=>f.field.checked).map(f=>f.key),controls:fields.map(f=>f.field),
      area:el('details',{className:'pulse-archive'},[node('summary','换机清单 · 仅加密迁移文件'),
      help('创建或读取快照前勾选需要的项目。合并保留已有分组，替换或逐条选择可采用文件中的整组记录。'),
      flex(...fields.map(f=>f.row)),help('常规云同步不含以上项目。姓名、笔记和链接可能包含个人内容，请检查后导出。登录状态、助手密钥、出勤记录与离线地图图片保留在原设备。')])};
  }
`;
