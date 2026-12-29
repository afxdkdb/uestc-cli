// Local overlays reference encrypted snapshots by version. They never replace
// the school's cache, propagate into an archive, or survive a newer table.
export const lessonLedger = String.raw`
  function activeLessonTable() {
    const id=state.brief.cacheStatus?.semesterId;
    return (state.scheduleTerms || []).find(t=>t.courses?.length &&
      (state.calendarLabel ? termKey(t.label)===state.calendarLabel : id && t.id===id));
  }
  function lessonVersion(table) {
    if (!table?.syncedAt) return;
    const selected=prefs.lessonRestore?.[termKey(table.label)];
    if (!selected || selected.base!==table.syncedAt) return;
    return table.history?.find(t=>t.syncedAt===selected.version);
  }
  function lessonLive(term, account) {
    return !layout.private && account===owner && term===viewedTerm();
  }
  function displayLessonBase(term, account, target) {
    if (!lessonLive(term,account)) return notifyUI('课表已变更，请重新打开。');
    const table=term.source;
    if (!table || (target && !table.history?.includes(target))) return;
    const previous=prefs.lessonRestore;
    const records={...previous};
    if (target) records[term.key]={base:table.syncedAt,version:target.syncedAt};
    else delete records[term.key];
    prefs.lessonRestore=records;
    if (!save() && owner) { prefs.lessonRestore=previous; return; }
    if(term.current)applyLessons();
    makeIndex();
    lastMinute='';
    scheduleTray();
    renderAll();
    open('lessons',{page:'history'});
    notifyUI(target?'已在本机使用历史课表，下次更新后跟随新课表。':'已返回最新课表。');
  }
  const lessonStamp = ts => new Date(ts).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  function lessonLibrary(term,account,show) {
    const source=term.source;
    const versions=source ? [source,...(source.history||[])] : [];
    const selected=lessonVersion(source);
    const card=el('details',{className:'lesson-ledger desk-sensitive'},[
      node('summary','课表版本 · '+termName(term)+' · '+versions.length+' 份')]);
    card.open=show;
    if (!source || versions.length<2) {
      card.append(help('目前没有更早的不同版本。读取到变化后自动保留原课表。个人调课单独记录。'));
      return card;
    }
    const options=versions.map((v,i)=>[i,(i===0?'最新 · ':'')+(v.imported?'导入 · ':'')+lessonStamp(v.syncedAt)]);
    const from=select(options,selected ? versions.indexOf(selected) : 1,'历史版本');
    const to=select(options,0,'对比版本');
    const changes=box('lesson-diff');
    const restore=btn('恢复左侧版本',async()=>{
      const target=versions[+from.value];
      if(!target || target===source || target===selected)return;
      if(await askConfirm('恢复本机课表？',termName(term)+' · '+lessonStamp(target.syncedAt)+
        '。将用于课表、日程和已启用的相关提醒，仍叠加个人调整。下次课表更新后自动返回最新版。学校记录不受影响。','恢复到本机',false))
        displayLessonBase(term,account,target);
    });
    function draw(){
      const left=versions[+from.value],right=versions[+to.value];
      const diff=comparePlans(left.courses,right.courses);
      changes.replaceChildren(help(left.courses.length+' → '+right.courses.length+' 条课程 · '+diff.length+' 处变化'));
      if(diff.length)changes.append(table(['课程','左侧版本','右侧版本'],diff));
      restore.disabled=left===source||left===selected;
    }
    from.onchange=to.onchange=draw;
    const actions=flex(restore);
    if(selected)actions.append(btn('返回最新版本',()=>displayLessonBase(term,account,null),'primary'));
    card.append(help((selected?'正在使用 '+lessonStamp(selected.syncedAt)+' 的历史课表。':'正在使用最新课表。')+
      '仅比较学校课表或导入记录，不包含个人调课。每学期最多保留 8 个不同的旧版本。'),
      flex(label('左侧',from),label('右侧',to)),changes,actions);
    draw();
    return card;
  }

  function attendanceSummary(events, log, rule) {
    const count=status=>events.filter(e=>log?.[e.occurrenceKey]?.status===status).length;
    const present=count('到课'),missed=count('缺课'),leave=count('请假'),cancelled=count('停课');
    const decided=present+missed+(rule.includeLeave?leave:0);
    const rate=decided?present*100/decided:null;
    return {present,missed,leave,cancelled,rate,warning:rate!==null && rate<rule.floor,
      pending:events.length-present-missed-leave-cancelled};
  }
  function attendancePanel(term,account,focus) {
    const root=el('details',{className:'lesson-ledger desk-sensitive'},[node('summary','出勤与请假 · '+termName(term))]);
    root.open=!!focus;
    const rows=planningRows().filter(r=>r.termKey===term.key&&r.kind==='课程'&&r.occurrenceKey);
    if (!rows.length) {
      root.append(help('请先获取本学期的课表并设置校历。'));
      return root;
    }
    const courses=new Map();
    for(const row of rows){
      const id=JSON.stringify([row.sectionId||'',row.name]);
      if(!courses.has(id))courses.set(id,[]);
      courses.get(id).push(row);
    }
    const options=[...courses].map(([id,list])=>[id,list[0].name+(list[0].sectionId?.startsWith('local-')?' · 手动课':' · '+(list[0].sectionId||'待核对'))]);
    const choice=select(options,options.find(([id])=>courses.get(id).some(r=>r.occurrenceKey===focus))?.[0]||options[0][0],'考勤课程');
    const list=box('lesson-ledger-list');
    const view=box('lesson-attend');
    const key=()=>JSON.stringify([term.key,term.calendar?.startDate,choice.value]);
    const termRecord=()=>prefs.attendance?.[key()]||{};
    function draw(preferred){
      const code=key(), record=termRecord(), events=courses.get(choice.value);
      const options=events.map((e,i)=>[i,e.date+' · 第 '+e.week+' 周 '+e.from+'–'+e.to+(e.place?' · '+e.place:'')]);
      const current=events.findIndex(r=>r.occurrenceKey===preferred);
      const past=events.filter(e=>e.date+e.from<=nowDay+nowTime);
      const session=select(options,current>=0?current:Math.max(0,past.length-1),'选择课次');
      const rule=record.rule||{includeLeave:false,floor:80};
      const rate=inp('number',rule.floor,{min:0,max:100,step:1,required:true});
      const leave=inp('checkbox','');
      leave.checked=rule.includeLeave;
      const report=box('');
      function recalc(){
        const stat=attendanceSummary(events,record.log,{floor:+rate.value,includeLeave:leave.checked});
        report.replaceChildren(stats([['记录出勤率',stat.rate===null?'—':stat.rate.toFixed(1)+'%'],['到课 / 缺课',stat.present+' / '+stat.missed],
          ['请假 / 停课',stat.leave+' / '+stat.cancelled],['未登记',stat.pending+' 次']]));
        if(stat.warning)report.append(help('已低于个人预警线，请核对课程的实际考勤要求。'));
      }
      function commit(next, tasks){
        if(!lessonLive(term,account)||key()!==code||prefs.attendance?.[code]!==initial)
          return notifyUI('课表或记录已变更，请重新打开。');
        const prev=prefs.attendance;
        prefs.attendance={...prev,[code]:next};
        if(tasks?!writeTasks(tasks):(!save()&&owner)){prefs.attendance=prev;return;}
        if(tasks){open('lessons',{attend:events[+session.value].occurrenceKey});notifyUI('已保存出勤并加入补课任务。');}
        else {draw(events[+session.value].occurrenceKey);notifyUI('已保存到本机。');}
      }
      const initial=prefs.attendance?.[code];
      const saveRule=btn('保存规则',()=>{
        if(!rate.checkValidity())return notifyUI('请填写 0 到 100 的整数。');
        commit({...record,rule:{floor:+rate.value,includeLeave:leave.checked}});
      });
      rate.oninput=leave.onchange=recalc;
      recalc();
      const form=box('');
      function fill(){
        const row=events[+session.value],id=row.occurrenceKey,entry=record.log?.[id];
        if (events.filter(r=>r.occurrenceKey===id).length!==1) {
          form.replaceChildren(help('同一课次有多条安排，请先核对课表。'));return;
        }
        const ahead=row.date+row.from>nowDay+nowTime;
        const labels=ahead?['请假','停课']:['到课','请假','缺课','停课'];
        const status=select(labels.map(k=>[k,k]),labels.includes(entry?.status)?entry.status:labels[0],'出勤状态');
        const note=inp('text',entry?.note||'',{maxlength:120,placeholder:'原因或备注（仅本机）','aria-label':'原因或备注'});
        const create=inp('checkbox','');
        const linked=prefs.tasks?.find(t=>t.id===entry?.taskId);
        const due=inp('date',dayShift(row.date<nowDay?nowDay:row.date,1),{min:nowDay,max:'2099-12-31',required:true});
        const begin=inp('time','19:00',{required:true});
        const extra=flex(label('创建补课待办',create),label('日期',due),label('开始（45 分钟）',begin));
        function toggle(){extra.hidden=!!linked || !['请假','缺课'].includes(status.value);due.disabled=begin.disabled=!create.checked;}
        status.onchange=create.onchange=toggle;toggle();
        const submit=btn('登记出勤',()=>{
          const item={status:status.value,note:note.value.trim(),taskId:entry?.taskId};
          let tasks;
          if(!extra.hidden&&create.checked){
            if(!due.checkValidity()||!begin.checkValidity()||minute(begin.value)>1394||due.value+begin.value<=nowDay+nowTime)
              return notifyUI('请选择未来的补课时间，并在 23:15 前开始。');
            const end=clock(minute(begin.value)+45);
            if(planningRows().some(r=>!r.done&&r.date===due.value&&r.from<end&&r.to>begin.value))
              return notifyUI('补课时间与已有日程冲突，请改选。');
            item.taskId=crypto.randomUUID();
            tasks=[...(prefs.tasks||[]),{id:item.taskId,name:('补课 · '+row.name+' · '+row.date).slice(0,90),date:due.value,from:begin.value,to:end,kind:'复习',place:'',done:false}];
          }
          commit({...record,log:{...record.log,[id]:item}},tasks);
        },'primary');
        form.replaceChildren(flex(status,note,submit),extra);
        if(linked)form.append(line(linked.name,linked.date+(linked.done?' · 已完成':' · 待完成'),btn('查看待办',()=>open('todos'))));
        if(entry)form.append(btn('清除此条出勤记录',()=>{
          const log={...record.log};delete log[id];commit({...record,log});
        }));
      }
      session.onchange=fill;fill();
      view.replaceChildren(report,flex(label('预警线（%）',rate),label('请假计入未到课',leave),saveRule),flex(session),form);
      list.replaceChildren();
      for(const row of events){
        const item=record.log?.[row.occurrenceKey];
        if(item)list.append(line(row.date+' · '+row.from,item.status+(item.note?' · '+item.note:''),btn('修改',()=>{
          session.value=String(events.indexOf(row));fill();session.focus();
        })));
      }
    }
    choice.onchange=()=>draw();
    root.append(help('按当前课表课次统计。未登记与停课不计分母，默认忽略请假。仅供个人记录，正式请假请按学院要求办理。清除登记或更改状态不会删除已建的补课待办。'),flex(choice),view,list);
    draw(focus);
    return root;
  }
`;
