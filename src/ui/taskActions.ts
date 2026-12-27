export const taskActions = String.raw`
  function writeTasks(rows) {
    const issue=taskGraphError(rows);
    if(issue){notifyUI(issue);return false;}
    const before=prefs.tasks;
    prefs.tasks=rows;
    if(!save() && owner){prefs.tasks=before;return false;}
    makeIndex();todayStrip();
    return true;
  }
  function changeTask(old,fields) {
    if(!prefs.tasks?.includes(old)){notifyUI('日程已变化，请重新打开。');return false;}
    return writeTasks(prefs.tasks.map(t=>t===old?{...t,...fields}:t));
  }
  let draggedTask;
  function dragTask(element,t) {
    if(!t.id || t.done)return;
    element.draggable=true;
    element.ondragstart=(ev)=>{
      if(layout.private || !ev.dataTransfer || !prefs.tasks?.includes(t))return ev.preventDefault();
      draggedTask={t,owner};
      ev.dataTransfer.effectAllowed='move';
      ev.dataTransfer.setData('application/x-campus-task','move');
    };
    element.ondragend=()=>{draggedTask=null;};
  }
  function dropTask(n,date,finish) {
    const valid=e=>!layout.private && draggedTask && draggedTask.owner===owner &&
      prefs.tasks?.includes(draggedTask.t) && e.dataTransfer?.types.includes('application/x-campus-task');
    n.ondragover=e=>{if(valid(e)){e.preventDefault();n.classList.add('task-target');}};
    n.ondragleave=()=>n.classList.remove('task-target');
    n.ondrop=e=>{
      n.classList.remove('task-target');
      if(!valid(e))return;
      e.preventDefault();
      const t=draggedTask.t;
      draggedTask=null;
      if(date!==t.date && changeTask(t,{date})){
        finish();
        const next=prefs.tasks.find(item=>item.id===t.id);
        notifyUI('已改至 '+date+(next?.conflict?'，与其他安排有冲突':''));
      }
    };
  }
  const taskPriorities=[['high','重要'],['normal','普通'],['low','低优先级']];
  const taskRepeats=[['','不重复'],['day','每天'],['weekday','工作日（周一至周五）'],['week','每周'],['month','每月']];
  function taskSettings(e) {
    const priority=select(taskPriorities,e.priority||'normal','任务优先级');
    const urgent=select([['auto','明天前到期算紧急'],['now','紧急'],['later','不紧急']],e.urgency||'auto','紧急程度');
    const frequency=select(taskRepeats,'','重复频率');
    const count=inp('number','4',{min:2,max:52,step:1,'aria-label':'重复次数'});
    const repeats=label('总次数（含本次）',count);
    frequency.onchange=()=>{repeats.hidden=!frequency.value;};
    frequency.onchange();
    const steps=el('textarea',{rows:2,placeholder:'每行一项，最多 30 项','aria-label':'子任务'});
    steps.value=(e.subtasks||[]).map(t=>t.name).join('\n');
    const dependencies=el('details',{className:'task-deps'},[node('summary','前置任务 · '+(e.dependsOn?.length||0)+' 项')]);
    const choices=new Map();
    for(const t of prefs.tasks||[]){
      if(e.id===t.id || t.done && !e.dependsOn?.includes(t.id))continue;
      const check=inp('checkbox','1');
      check.checked=e.dependsOn?.includes(t.id)||false;
      choices.set(t.id,check);
      dependencies.append(label(t.name+' · '+t.date+(t.done?' · 已完成':''),check));
    }
    if(!choices.size)dependencies.append(help('暂无可选的其他未完成任务。'));
    dependencies.onchange=()=>dependencies.firstChild.textContent='前置任务 · '+Array.from(choices.values()).filter(t=>t.checked).length+' 项';
    const area=box('task-options',flex(label('优先级',priority),label('紧急程度',urgent)),label('子任务',steps),dependencies);
    if(!e.id && !e.notice)area.append(flex(label('重复',frequency),repeats));
    else if(e.series)area.append(help('重复日程仅修改此次安排。'));
    return {area,build(item){
      for(const key of ['series','repeat','sourceTitle','sourceWhen','sourceType','sourcePrevious','generated'])
        if(e[key]!==undefined)item[key]=e[key];
      item.priority=priority.value;
      item.urgency=urgent.value;
      item.dependsOn=Array.from(choices).filter(([,box])=>box.checked).map(([id])=>id);
      const prior=[...(e.subtasks||[])];
      item.subtasks=steps.value.split('\n').map(t=>t.trim()).filter(Boolean).map(name=>{
        const i=prior.findIndex(s=>s.name===name);
        return i>=0?prior.splice(i,1)[0]:{name,done:false};
      });
      const dates=taskDates(item.date,frequency.value,+count.value);
      if(dates.length>1){item.series=crypto.randomUUID();item.repeat=frequency.value;}
      return dates.map((date,i)=>i?{...item,id:crypto.randomUUID(),date,subtasks:item.subtasks.map(s=>({...s,done:false}))}:item);
    }};
  }
`;
