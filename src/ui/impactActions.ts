// Propose local moves only for flexible tasks. Keep deadlines and official
// sessions intact. Busy rows include other semesters as well as other proposals.
export const impactActions=String.raw`
  const shiftTime=r=>({date:r.date,from:r.from,to:r.to});
  function shiftStamp(row){
    const {conflict,...stable}=row;
    return JSON.stringify(stable);
  }
  function shiftCandidates(conflicts) {
    const proposals=[],held=[];
    const agenda=planningRows();
    const requested=[...conflicts].filter(r=>r.id&&!r.done);
    for(const item of requested){
      const duration=item.from&&item.to?minute(item.to)-minute(item.from):0;
      const exam=item.exam?agenda.find(t=>t.kind==='考试'&&t.examId===item.exam):null;
      const date=dayShift(item.date,7);
      const deadline=exam && exam.date<=date?
        {day:exam.date,start:exam.from}:{day:date,start:'23:59'};
      if(!['复习','其他'].includes(item.kind)||item.notice||item.dependsOn?.length||
          agenda.some(t=>t.dependsOn?.includes(item.id))||item.date+item.from<=nowDay+nowTime||
          !(duration>0)||(item.exam&&(!exam||!exam.from))){
        held.push(item);continue;
      }
      const slots=studyBlocks(deadline,undefined,new Set([item.id]),exam?(prefs.travel??30):0);
      let best,cost=Infinity;
      for(const block of slots){
        if(block.date<dayShift(item.date,-7))continue;
        for(let m=Math.ceil(block.start/5)*5;m+duration<=block.end;m+=5){
          const from=clock(m),to=clock(m+duration);
          if(block.date===item.date&&from===item.from)continue;
          if(proposals.some(p=>p.after.date===block.date&&p.after.from<to&&p.after.to>from))continue;
          const delta=Math.abs(when(item.date,item.from)-when(block.date,from));
          if(delta<cost){best={date:block.date,from,to};cost=delta;}
        }
      }
      if(!best)held.push(item);
      else proposals.push({id:item.id,name:item.name,before:shiftTime(item),after:best,stamp:shiftStamp(item)});
    }
    return {proposals,held};
  }
  function commitShift(plan,undo){
    const tasks=[...(prefs.tasks||[])],backup=prefs.shiftUndo;
    const moves=[];
    for(const p of plan){
      const i=tasks.findIndex(r=>r.id===p.id);
      if(i<0||shiftStamp(tasks[i])!==p.stamp)return false;
      tasks[i]={...tasks[i],...(undo?p.before:p.after)};
      moves.push({...p,stamp:shiftStamp(tasks[i])});
    }
    if(undo)delete prefs.shiftUndo;
    else prefs.shiftUndo={term:currentTerm(),moves};
    if(!writeTasks(tasks)){prefs.shiftUndo=backup;return false;}
    scheduleTray();
    return true;
  }
  function impactPreview(container,conflicts){
    const account=owner,term=currentTerm(),rows=planningRows();
    const live=()=>account===owner && term===currentTerm() && !layout.private && container.isConnected;
    const previous=prefs.shiftUndo;
    if(!account||layout.private)return;
    if(previous?.term===term&&previous.moves?.length)container.append(
      line('上次联动调整',previous.moves.length+' 项 · 撤销会恢复原时段，可能再次与新课表冲突。',
        btn('撤销上次联动',async()=>{
          if(!await askConfirm('撤销上次联动？','将把相关个人任务恢复到原时间。课表和考表不会改变。','确认撤销',false))return;
          if(!live()||previous!==prefs.shiftUndo||!commitShift(previous.moves,true))
            return notifyUI('任务或账号已变化，无法整批撤销。');
          open('impact');notifyUI('已恢复原时段并刷新提醒。');
        })));
    const {proposals,held}=shiftCandidates(conflicts);
    if(held.length)container.append(help('以下安排需手动核对时间、依赖或截止日期。'+held.map(r=>r.name).join('、')));
    if(!proposals.length)return;
    const time=r=>r.date+' '+r.from+'–'+r.to;
    const card=box('lesson-ledger desk-sensitive',node('strong','联动调整预览'),
      help('仅调整未来的个人复习与其他任务，在原日期前后 7 天内匹配最近空档。保留原时长，确认后刷新已开启的提醒。'));
    card.append(table(['任务','原安排','建议安排'],proposals.map(p=>[p.name,time(p.before),time(p.after)])),
      btn('确认调整 '+proposals.length+' 项',async()=>{
        if(!await askConfirm('应用联动调整？','仅改动预览中的个人任务。保留最近一批撤销记录。','调整日程',false))return;
        if(!live()||rows!==planningRows()||proposals.some(p=>when(p.after.date,p.after.from)<=Date.now())||
           !commitShift(proposals,false))return notifyUI('安排已变化，请重新预览。');
        open('impact');notifyUI('已调整日程并刷新提醒。');
      },'primary'));
    container.append(card);
  }
`;
