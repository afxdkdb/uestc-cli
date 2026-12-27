export const taskRules = String.raw`
  // Check the whole graph. This also protects mixed restores from two different versions.
  function taskGraphError(tasks) {
    const edges=new Map(), pending=[], blocked=new Map();
    for(const t of tasks) {
      if (!t || !t.id || typeof t.id!=='string' || edges.has(t.id))return '日程编号重复或缺失';
      if(t.subtasks!==undefined && (!Array.isArray(t.subtasks) || t.subtasks.length>30 ||
        t.subtasks.some(s=>!s || typeof s.done!=='boolean' || typeof s.name!=='string' || !s.name.trim() || s.name.length>100)))
        return '子任务最多 30 项，每项 100 字';
      if(t.dependsOn!==undefined && (!Array.isArray(t.dependsOn) || t.dependsOn.length>32 ||
        new Set(t.dependsOn).size!==t.dependsOn.length))return '前置任务过多或重复';
      if(t.priority!==undefined && !['high','normal','low'].includes(t.priority) ||
        t.urgency!==undefined && !['auto','now','later'].includes(t.urgency) ||
        t.series!==undefined && typeof t.series!=='string' ||
        t.repeat!==undefined && !['day','weekday','week','month'].includes(t.repeat) ||
        t.sourceWhen!==undefined && typeof t.sourceWhen!=='string' ||
        t.sourceTitle!==undefined && typeof t.sourceTitle!=='string')return '任务属性无效';
      if(t.done && t.subtasks?.some(item=>!item.done))return '请先完成所有子任务';
      edges.set(t.id,{task:t,count:t.dependsOn?.length||0});
      if(!t.dependsOn?.length)pending.push(t.id);
    }
    for(const t of tasks)for(const id of t.dependsOn||[]) {
      if (!edges.has(id))return '存在缺失的前置任务，请先解除依赖';
      if (t.done && !edges.get(id).task.done)return '请先完成前置任务，或先撤销后续任务的完成状态';
      if(!blocked.has(id))blocked.set(id,[]);
      blocked.get(id).push(t.id);
    }
    let seen=0;
    while(pending.length) {
      const id=pending.pop();
      seen++;
      for(const target of blocked.get(id)||[])if(!--edges.get(target).count)pending.push(target);
    }
    return seen===tasks.length?'':'前置任务不能循环依赖';
  }
  function taskDates(first,frequency,count) {
    if(!frequency)return [first];
    if(!['day','weekday','week','month'].includes(frequency) || !Number.isInteger(count) || count<2 || count>52)
      throw Error('重复次数需为 2–52 的整数，含本次');
    const dates=[first];
    for(let i=1;i<count;i++){
      let date=dates.at(-1);
      if(frequency==='month'){
        const d=new Date(first+'T00:00:00Z');
        const target=d.getUTCDate();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth()+i+1);
        d.setUTCDate(0);
        d.setUTCDate(Math.min(target,d.getUTCDate()));
        date=d.toISOString().slice(0,10);
      }else{
        date=dayShift(date,frequency==='week'?7:1);
        while(frequency==='weekday' && weekDay(date)>4)date=dayShift(date,1);
      }
      if(date>'2099-12-31')throw Error('重复日期超出 2099 年');
      dates.push(date);
    }
    return dates;
  }
  function taskQuadrant(t,tomorrow) {
    const important=t.priority==='high' || !t.id;
    const urgent=t.urgency==='now' || (t.urgency!=='later' && t.date<=tomorrow);
    return (important?0:2)+(urgent?0:1);
  }
  function noticeTaskMatch(tasks,n,t,single) {
    if(!n.key)return null;
    const candidates=tasks.filter(x=>x.notice===n.key && (x.sourceType || (x.kind==='作业'?'截止':''))===t.type);
    const when=t.date+' '+t.from;
    const exact=candidates.find(x=>(x.sourceWhen||x.date+' '+x.from)===when);
    if(exact)return {task:exact,change:false};
    if(t.type==='截止' && single && candidates.length===1)return {task:candidates[0],change:true};
    return null;
  }
`;
