export const assistantActions = String.raw`
  async function askWithUpdates(body,signal,update) {
    const response=await fetch('/api/assistant',{method:'POST',mode:'same-origin',credentials:'same-origin',
      redirect:'error',cache:'no-store',signal,headers:{'Content-Type':'application/json','X-Uestc-Ui':'1','X-Campus-Stream':'1'},
      body:JSON.stringify(body)});
    if (!response.ok) throw Error('助手暂时不可用');
    if(!response.headers?.get?.('content-type')?.includes('ndjson') || !response.body) {
      const json=await response.json();
      if(!json.ok)throw Error('助手暂时不可用');
      return json.data;
    }
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let pending='',final;
    try {
      for(;;) {
        const {value,done}=await reader.read();
        if(done)break;
        pending+=decoder.decode(value,{stream:true});
        const lines=pending.split('\n');
        pending=lines.pop();
        for(const line of lines) {
          if(!line)continue;
          const message=JSON.parse(line);
          if(typeof message.preview==='string')update(message.preview);
          if(message.data)final=message.data;
        }
      }
    } finally {reader.releaseLock();}
    if(!final)throw Error('回答中断');
    return final;
  }
  // Only the user's own question can propose local actions. Model text is never executed.
  function suggestedActions(question,answer,active,hide) {
    const q=question.replace(/\s/g,'');
    const group=box('plus-answer');
    const jump=(title,key,value)=>btn(title,()=>{if(active()){hide();open(key,value);}});
    const time=requestedDays(q.replace('七天','7天'));
    const date=time?.from || nowDay;
    const hours=+(/([1-4])(?:个)?小时/.exec(q)?.[1] || (/三小时/.test(q)?3:2));
    const display=(name,items,kind='复习')=>{
      const usable=items.filter(t=>t && t.from && t.to && t.date>=nowDay && t.from<t.to);
      if(!usable.length)return;
      const proposed=usable.map(t=>({...t,name:t.name||name,kind,done:false,id:crypto.randomUUID()}));
      const preview=box('plus-results');
      const confirm=btn('确认添加 '+proposed.length+' 项',()=>{
        if(!active() || !owner || !preview.isConnected)return;
        const occupied=proposed.some(p=>when(p.date,p.from)<=Date.now() || index.some(t=>!t.done && p.date===t.date &&
          (!t.from || !t.to || (t.from<p.to && t.to>p.from))));
        if(occupied){preview.replaceChildren(help('时段已过或有冲突，请重新安排。'));return;}
        const before=prefs.tasks || [];
        prefs.tasks=[...before,...proposed];
        if(!save()){prefs.tasks=before;return;}
        makeIndex();todayStrip();redraw();
        const originals=new Map(proposed.map(t=>[t.id,JSON.stringify(t)]));
        preview.replaceChildren(help('已加入日程。'),btn('撤销本次添加',()=>{
          if(!active())return;
          const rows=prefs.tasks || [];
          if(rows.some(t=>originals.has(t.id)&&originals.get(t.id)!==JSON.stringify(t))) {
            preview.replaceChildren(help('日程已被修改，请在日程中核对。'));return;
          }
          prefs.tasks=rows.filter(t=>!originals.has(t.id));
          if(!save()){prefs.tasks=rows;return;}
          makeIndex();todayStrip();redraw();preview.replaceChildren(help('已撤销本次添加。'));
        }));
      },'primary');
      preview.append(node('strong','本机预览'),help(proposed.map(t=>t.date+' '+t.from+'–'+t.to+' '+t.name).join('\n')),
        help('按已加载的课表和考表排期。'+updatesQuality()),confirm);
      if(!owner)confirm.disabled=true;
      group.append(preview);
    };
    if (/复习|备考/.test(q) && /安排|排期|计划|抽|制定/.test(q)) {
      const until=time?.to || dayShift(nowDay,6);
      const named=index.find(t=>['课程','考试'].includes(t.kind) && t.name && q.includes(t.name));
      const upcoming=index.filter(t=>t.kind==='考试' && t.from && t.date+t.from>nowDay+nowTime && (!named||named.name===t.name));
      const rows=[];
      if (examDate(date) && examDate(until) && until>=nowDay && date<=dayShift(nowDay,180)) {
        const length=/小时/.test(q)?hours*60:50;
        const slots=studyBlocks({day:until,start:'23:59'},prefs.studyWindows || studyDefaults,new Set(),0)
          .filter(b=>b.date>=date && (!/下午/.test(q)||b.start>=720&&b.start<1080) &&
            (!/上午|早上/.test(q)||b.start<720) && (!/晚上/.test(q)||b.start>=1080));
        for(let n=0;n<7;n++){
          const day=dayShift(date,n);
          if(day>until)break;
          const block=slots.find(b=>b.date===day&&b.end-Math.ceil(b.start/5)*5>=length);
          if(!block)continue;
          const start=Math.ceil(block.start/5)*5;
          const exams=upcoming.filter(e=>when(day,clock(start+length))+(prefs.travel??30)*60000<=when(e.date,e.from));
          const exam=exams.length ? exams[rows.length%exams.length] : undefined;
          if(upcoming.length&&!exam)continue;
          const name='复习 · '+(exam?.name || named?.name || q.match(/复习([^，。？]{2,22})$/)?.[1] || '自主学习');
          rows.push({name,date:day,from:clock(start),to:clock(start+length),...(exam?{exam:exam.examId}:{})});
        }
      }
      if(rows.length)display('复习',rows);
      else group.append(help('没有匹配的连续复习时间，请更换日期或缩短时长。'));
      group.append(jump('打开复习计划','revision'));
    }
    if(/自习|空教室/.test(q)&&examDate(date)) {
      const slots=freeSessions(date,hours).filter(s=>/下午/.test(q)?s.from>='12:00'&&s.from<'18:00':
        /上午/.test(q)?s.from<'12:00':/晚上/.test(q)?s.from>='18:00':true);
      group.append(help(slots.length?'按本机安排查空教室':'没有足够的已知空档，可手动选择节次。'));
      for(const s of slots.slice(0,3))group.append(jump(s.date.slice(5)+' '+s.from+'–'+s.to,'room',s));
      if(!slots.length)group.append(jump('自习室查询','room'));
    }
    if(/班车|校车/.test(q)) {
      const next=index.find(t=>t.kind==='课程' && t.date+t.from>nowDay+nowTime && t.date>=date);
      if(next)group.append(help(next.name+' · '+nextTravel(next)));
      group.append(btn('班车与通勤',()=>{if(active()){hide();navigate('bus','tripPlan');}}));
    }
    if(/绩点|成绩/.test(q))group.append(jump('成绩与绩点','grade'),jump('学业规划','degree'));
    if(/通知|公告/.test(q)&&/截止|待办|加入|日程/.test(q)) {
      const detected=pendingNotices();
      if(!detected.length)group.append(help('目前未识别到可添加的截止时间。'));
      for(const {n,...t} of detected.slice(0,4)){
        const to=t.from;
        group.append(jump(n.title+' · '+t.date+' '+t.from+' 核对', 'reviewTask',
          {kind:'作业',notice:n.key,name:n.title.slice(0,90),date:t.date,from:t.from,to}));
      }
      group.append(jump('查看待核实通知','todos','待核实'));
    }
    if(group.childElementCount)answer.append(group);
  }
`;
