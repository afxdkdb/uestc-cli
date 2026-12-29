// Retain the common parent of both edits inside encrypted connection settings.
// Large archives need only stable IDs here; the native preview merges their data.
export const deviceMerge = String.raw`
  function deviceRecordKeys(records){
    return [
      ...(records?.schedules||[]).map(r=>'s:'+r.semesterId),
      ...(records?.papers||[]).map(r=>'e:'+r.semesterId+'/'+r.examType),
      ...(records?.grades||[]).map(r=>'g:'+r.term),
      ...Object.entries(records?.library||{}).flatMap(([key,book])=>book.files.map(f=>'b:'+key+'/'+f.id)),
    ];
  }
  function deviceAnchor(config,projection,base) {
    const [payload,appearance,draft,archive,last]=JSON.parse(projection);
    return {base,payload,appearance,draft,goals:config.goals?(withRecords(config)?last:archive):null,
      ids:withRecords(config)?deviceRecordKeys(archive):[]};
  }
  function mergeField(base,here,there,depth=0){
    if(recordsEqual(here,there)||recordsEqual(base,there))return here;
    if(recordsEqual(base,here))return there;
    const map=v=>v && typeof v==='object' && !Array.isArray(v);
    if(!depth || !map(here) || !map(there) || base!==undefined && !map(base))throw Error('conflict');
    const entries=[];
    const own=(obj,key)=>obj && Object.hasOwn(obj,key)?obj[key]:undefined;
    for(const key of new Set([...Object.keys(here),...Object.keys(there)])){
      const merged=mergeField(own(base,key),own(here,key),own(there,key),depth-1);
      if(merged!==undefined)entries.push([key,merged]);
    }
    return Object.fromEntries(entries);
  }
  function mergeDeviceEdits(config,base,prior,local,cloud,account,records) {
    if(!prior || prior.base!==base)throw Error('conflict');
    const a=deviceAnchor(config,local),b=deviceAnchor(config,cloud);
    for(const side of [a,b]){
      const keys=new Set(side.ids);
      if(prior.ids.some(k=>!keys.has(k)))throw Error('conflict');
      for(const k of backupKeys){
        const count=v=>v && typeof v==='object'?Object.keys(v).length:Number(v!=null && v!=='');
        if(count(prior.payload[k])&&!count(side.payload[k]))throw Error('conflict');
      }
      if(prior.draft && !side.draft || Object.keys(prior.appearance||{}).length&&!Object.keys(side.appearance||{}).length)throw Error('conflict');
      for(const k of ['pathChecks','courseTargets']){
        if(Object.keys(prior.goals?.[k]||{}).some(id=>!Object.hasOwn(side.goals?.[k]||{},id)))throw Error('conflict');
      }
    }
    const payload={};
    for(const key of backupKeys){
      const old=prior.payload[key],l=a.payload[key],r=b.payload[key];
      let merged;
      if(['tasks','payments','rooms','feedStars','feedArchived'].includes(key)){
        if(l===undefined && r===undefined)continue;
        const remote=portableParts(key,r),here=portableParts(key,l),before=portableParts(key,old);
        merged=[];
        for(const k of new Set([...here.keys(),...remote.keys()])){
          const value=mergeField(before.get(k),here.get(k),remote.get(k),key==='tasks'&&before.has(k)?1:0);
          if(value!==undefined)merged.push(value);
        }
      }else merged=mergeField(old,l,r,key==='courseNotes'?2:1);
      if(merged!==undefined)payload[key]=merged;
    }
    const devices={
      appearance:config.looks?safeAppearance(mergeField(prior.appearance,a.appearance,b.appearance,1)):undefined,
      goals:config.goals?deviceGoals(mergeField(prior.goals,a.goals,b.goals,2)):undefined,
      draft:config.plans?mergeField(prior.draft,a.draft,b.draft):undefined,
      records,
    };
    try{
      const target=checkedDevicePlans(account,{account,payload,devices},true);
      // Each side can retain a different item while their combined deletions
      // remove the entire collection. Require explicit review in that case.
      const projection=deviceProjection(config,target.payload,target.devices);
      if(deviceRemoved(local,projection)||deviceRemoved(cloud,projection))throw Error('conflict');
      return target;
    }
    catch{throw Error('conflict');}
  }
`;
