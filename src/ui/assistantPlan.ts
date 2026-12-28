// Plan against a closed set of local choices. Only the user's text can define
// an operation or name a target. No model output reaches a task field.
export const assistantPlan = String.raw`
  const planExample='例如「新增待办『交报告』明天 18:00；把『组会』移到后天 14:00；安排未来三天的期末复习」。';
  function taskStamp(tasks) {
    return JSON.stringify((tasks || []).map(({conflict,...task})=>task));
  }
  function planOverlap(a,b) {
    if(a.date!==b.date || a.done || b.done)return false;
    if(!a.from || !b.from || !a.to || !b.to)return true;
    // Deadlines occupy their minute even when the task has no duration.
    return a.from===b.from || (a.from<b.to && b.from<a.to);
  }
  function planTime(text) {
    text=text.replace(/明早/g,'明天早上').replace(/明晚/g,'明天晚上').replace(/今晚/g,'今天晚上')
      .replace(/两点/g,'2点').replace(/(十?[一二三四五六七八九]|十)(?=点)/g,(_,n)=>
        String((n.includes('十')?10:0)+'一二三四五六七八九'.indexOf(n.slice(-1))+1));
    if(/\d:(?!\d{2}(?!\d))|\d{3}[:点]/.test(text))return null;
    const times=Array.from(text.matchAll(/(\d{1,2})(?::(\d{2})|点(半|\d{1,2}分?)?)/g));
    if(times.length>2)return null;
    const values=times.map((m)=>{
      let h=+m[1];
      const n=m[3]==='半'?30:parseInt(m[2]||m[3]||'0',10);
      if(/下午|晚上|傍晚/.test(text) && h<12)h+=12;
      return h>23 || n>59 ? -1 : h*60+n;
    });
    const match=/(\d+(?:\.\d+)?|一|两|二|三|四|半)(?:个)?(小时|分钟)/.exec(text);
    const length=match && (({一:1,两:2,二:2,三:3,四:4,半:0.5}[match[1]]??+match[1])*(match[2]==='小时'?60:1));
    const minutes=values.length===2 ? values[1]-values[0] : length;
    if(values.includes(-1) || (minutes!=null && (!Number.isInteger(minutes)||minutes<=0||minutes>720)))return null;
    const dateText=text.replace(/\d{1,2}:\d{2}/g,'').replace(/未来([一二三四五六七])天/g,(_,n)=>'未来'+('一二三四五六七'.indexOf(n)+1)+'天');
    const range=requestedDays(dateText);
    const period=/下午/.test(text)?[720,1080]:/上午|早上/.test(text)?[0,720]:/晚上|傍晚/.test(text)?[1080,1440]:[0,1440];
    return {range,start:values[0],minutes,period};
  }
  function taskRequest(raw) {
    const q=raw.trim().replace(/：/g,':');
    const title=/[「『“"]([^「」『』“”"]+)[」』”"]/;
    const quoted=q.match(title)?.[1].trim();
    const text=q.replace(title,'').replace(/\s+/g,'');
    const move=/(?:移到|移动到|挪到|改到|调整到|推迟到|提前到|改期到|调整为)/;
    const rename=/(?:重命名为|改名为|更名为)/;
    const done=/(?:标记(?:为)?(?:已)?完成|标为(?:已)?完成|完成待办|完成任务)/;
    const add=/(?:新增|新建|创建|添加|增加|记录|记下|安排|加入)(?:一个|一项|一条)?(?:个人)?(?:日程|待办|任务|提醒|作业)/;
    const action=rename.test(text)?'改名':done.test(text)?'完成':move.test(text)?'改期':
      add.test(text)||(/添加|新建|新增|创建/.test(text)&&/日程|待办|任务|提醒|作业/.test(text))?'新增':
      /复习|备考|学习计划|学习安排/.test(q)&&/安排|排期|制定|规划|生成|抽出/.test(q)?'复习':null;
    if(!action)return null;
    if(action==='新增'||action==='复习') {
      const afterVerb=q.split(add)[1] ?? q.split(/(?:个人)?(?:日程|待办|任务|提醒|作业)/)[1];
      const name=quoted||afterVerb?.replace(/(?:今天|明天|后天|今日|明日|上午|下午|晚上|早上|傍晚)|\d{1,2}(?::\d{2}|点(?:半|\d+分?)?)|(?:\d+|半|一|两|二|三|四)个?(?:小时|分钟)|\d{4}-\d\d-\d\d/g,'').replace(/^[\s:的至到-]+|[\s-]+$/g,'');
      const kind=/作业|待办|提醒/.test(text)?'作业':'其他';
      return {action,name,kind,time:planTime(q.replace(title,'')),text};
    }
    const split=q.split(action==='改名'?rename:action==='改期'?move:done);
    const needle=quoted || split[0]?.replace(/^(?:请|帮我|把|将|个人|日程|待办|任务|\s)+/g,'').trim() || split[1]?.trim();
    const matches=(prefs.tasks||[]).filter(t=>needle && !t.done && t.name===needle);
    const name=action==='改名'?split[1]?.replace(/[「」『』“”"]/g,'').trim():needle;
    return {action,target:matches.length===1?matches[0]:null,name,time:planTime(split[1]||'')};
  }
  function taskPlan(question) {
    const pieces=question.split(/[,，。；;\n]+|(?:然后|并且|同时|并|再)(?=(?:帮我|新增|添加|创建|新建|安排|把|将|完成|标记))/).filter(s=>s.trim());
    const requests=pieces.map(taskRequest);
    if(!requests.some(Boolean))return null;
    if(/不要|不用|别帮|取消|无需|不想|暂不|先不|假如|如果|如何|怎么|[?？]/.test(question))return null;
    if(/https?:|[<>]|执行|命令|脚本|删除|退课|抢课|选课|教务|登录|提交成绩|修改成绩|转账|支付|发送邮件|打开网页/i.test(question))
      return {error:'仅能规划本机个人日程与复习，不支持本次请求。没有更改记录。'};
    if(question.length>1200||requests.length>12||requests.includes(null))
      return {error:'请把每个操作用分号隔开，每批最多 12 项。'+planExample};
    const ignore=new Set(),seen=new Set();
    for(const r of requests){
      if(r.action!=='复习' && (!r.name || r.name.length>90))return {error:'请明确写出日程名称。'+planExample};
      if(['新增','复习'].includes(r.action))continue;
      const id=r.target?.id;
      if(!id||seen.has(id)||(prefs.tasks||[]).filter(t=>t.id===id).length!==1)
        return {error:'请使用唯一的未完成个人日程全名，每项只改一次。没有更改记录。'};
      seen.add(id);
      if(r.action!=='改名')ignore.add(id);
    }
    const jobs=[];
    const occupied=planningRows().filter(t=>!ignore.has(t.id));
    for(const r of requests) {
      const {target,action,name,time}=r;
      const job=(options)=>jobs.push({action,target,options});
      if(action==='完成'||action==='改名'){
        job([action==='完成'?{...target,done:true}:{...target,name}]);
        continue;
      }
      const review=action==='复习';
      const from=time?.range?.from || (review?nowDay:'');
      const until=time?.range?.to || dayShift(nowDay,6);
      if(!time || !examDate(from) || !examDate(until) || until<nowDay || until>dayShift(nowDay,180) ||
        (!review && from!==until) || (review && until>dayShift(from,6)))
        return {error:'请指定未来 180 天内的确切日期和有效时间，复习可一次安排 1 到 7 天。'+planExample};

      const minutes=time.minutes ?? (review?(rememberedStudy().minutes||50):target?minute(target.to)-minute(target.from):r.kind==='作业'?0:60);
      const windows=prefs.studyWindows || studyDefaults;
      const slots=studyBlocks({day:until,start:'23:59'},windows,ignore,0);
      const named=review && planningRows().find(t=>['课程','考试'].includes(t.kind) && t.name && r.text.includes(t.name));
      const topic=r.text?.match(/复习([^，。？]{2,22})$/)?.[1];
      const subject=review && (name || named?.name || (topic && !/计划|时间|分钟|小时|每天|今天|明天|后天|未来/.test(topic)?topic:''));
      const generalStudy=review && /学习计划|学习安排/.test(r.text) && !/复习|备考/.test(r.text);
      const exams=planningRows().filter(e=>e.kind==='考试' && e.from && when(e.date,e.from)>Date.now() &&
        (!generalStudy || e.date>=from) &&
        (review ? !subject || subject===e.name : target?.exam && target.exam===e.examId));
      let count=0;
      for(let date=from;date<=until;date=dayShift(date,1)){
        const options=[];
        const fixed=time.start ?? (target && time.period[1]-time.period[0]===1440 ? minute(target.from):undefined);
        const starts=[];
        if(fixed!=null)starts.push(fixed);
        else for(const b of slots.filter(b=>b.date===date)){
          for(let t=Math.ceil(Math.max(b.start,time.period[0])/5)*5;t+minutes<=Math.min(b.end,time.period[1]) && t<b.end;t+=Math.max(30,minutes+10)){
            starts.push(t);
          }
        }
        // Sample a spread of times so the model can choose later windows too.
        const times=starts.length<=6 ? starts : Array.from({length:6},(_,i)=>starts[Math.floor(i*(starts.length-1)/5)]);
        for(const start of times){
          if(start+minutes>=1440 || start<0 || minutes<0 || when(date,clock(start))<=Date.now())continue;
          const slot={date,from:clock(start),to:clock(start+minutes)};
          if(occupied.some(t=>planOverlap(slot,t)))continue;
          const eligible=exams.filter(e=>when(date,slot.to)+(prefs.travel??30)*60000<=when(e.date,e.from));
          if(exams.length&&!eligible.length&&!generalStudy)continue;
          if(review){
            const preferred=eligible.length ? [eligible[count%eligible.length]] : [null];
            if(eligible.length>1)preferred.push(eligible[(count+1)%eligible.length]);
            for(const e of preferred)options.push({...slot,kind:'复习',name:('复习 · '+(e?.name||subject||'自主学习')).slice(0,90),
              ...(e?{exam:e.examId}:{}),done:false});
          } else options.push(target?{...target,...slot}:{...slot,name,kind:r.kind,done:false});
        }
        if(options.length){job(options);count++;}
      }
      if(!count)return {error:'时间已过、有冲突或没有合适的空档，请调整日期或时长。没有更改记录。'};
    }
    if(jobs.length>12)return {error:'任务较多，请拆成每批最多 12 项。'};
    return {jobs,account:owner,before:taskStamp(prefs.tasks)};
  }
  function planSummary(jobs,question) {
    const text=jobs.map(({action,options},i)=>{
      const names=[...new Set(options.map(t=>t.name))];
      return '任务 '+(i+1)+' '+action+' '+options[0].date+' '+names.join(' / ')+' 候选 '+
        options.map((t,n)=>(n+1)+'='+t.from+'-'+t.to+(names.length>1?' '+t.name:'')).join('，');
    }).join('\n');
    if(text.length>2950)return null;
    const share=assistantSummary([{title:'个人日程候选，时间均为北京时间',text,share:true}],question);
    if(!share.question || !share.context || share.context.split('\n').length!==jobs.length+1)return null;
    return {...share,limits:jobs.map(j=>j.options.length)};
  }
  function choosePlan(jobs,proposal) {
    const proposed=[];
    const conflicts=(job,task)=>job.action!=='改名' && proposed.some(s=>s.job.action!=='改名' && planOverlap(s.task,task));
    if(proposal!==undefined){
      const steps=proposal?.steps;
      if(!Array.isArray(steps) || steps.length!==jobs.length || Object.keys(proposal).length!==1)return null;
      for(const step of steps){
        if(!Number.isInteger(step?.job)||!Number.isInteger(step?.choice)||Object.keys(step).length!==2)return null;
        const job=jobs[step.job-1],task=job?.options[step.choice-1];
        if(!task || proposed.some(s=>s.job===job) || conflicts(job,task))return null;
        proposed.push({job,task});
      }
    }else{
      const ordered=jobs.slice().sort((a,b)=>a.options.length-b.options.length);
      let budget=4096;
      function solve(n){
        if(n===ordered.length)return true;
        const job=ordered[n];
        for(const task of job.options){
          if(--budget<0)return false;
          if(conflicts(job,task))continue;
          proposed.push({job,task});
          if(solve(n+1))return true;
          proposed.pop();
        }
        return false;
      }
      if(!solve(0))return null;
      proposed.sort((a,b)=>jobs.indexOf(a.job)-jobs.indexOf(b.job));
    }
    return proposed;
  }
  function applyPlan(batch,selected) {
    if(batch.account!==owner || !owner || batch.before!==taskStamp(prefs.tasks))return null;
    const tasks=[...(prefs.tasks||[])];
    const changed=new Set(selected.filter(s=>s.job.action!=='改名').map(s=>s.job.target?.id).filter(Boolean));
    const busy=planningRows().filter(t=>!changed.has(t.id));
    for(const {job,task} of selected){
      if(job.action!=='改名' && !task.done){
        if(when(task.date,task.from)<=Date.now() || busy.some(t=>planOverlap(t,task)))return null;
        if(task.exam){
          const exam=planningRows().find(t=>t.kind==='考试'&&t.examId===task.exam);
          if(!exam?.from || when(task.date,task.to)+(prefs.travel??30)*60000>when(exam.date,exam.from))return null;
        }
        busy.push(task);
      }
      if(job.target)tasks[tasks.findIndex(t=>t.id===job.target.id)]={...task};
      else tasks.push({...task,id:crypto.randomUUID()});
    }
    return tasks;
  }
  function previewPlan(batch,answer,active,proposal) {
    const proposed=proposal && choosePlan(batch.jobs,proposal);
    const chosen=proposed || choosePlan(batch.jobs);
    const card=box('plus-results');
    answer.append(box('plus-answer',card));
    if(!chosen){
      card.append(help('各项之间存在时间冲突或可用时段不足。请调整后重试，没有更改记录。'));
      return;
    }
    const adding=chosen.every(s=>!s.job.target);
    let busy=false;
    let stored=batch.before;
    const valid=()=>active()&&owner&&batch.account===owner&&card.isConnected;
    const stale=()=>card.replaceChildren(help('日程已变化、时段已过或发生冲突，请重新规划。'));
    const title=t=>t.name+' · '+t.date+' '+t.from+(t.to!==t.from?'–'+t.to:'');
    // Commit or undo a whole batch in a single owner-scoped storage write.
    async function commit(rows,onSaved){
      if(!valid() || busy)return;
      const issue=taskGraphError(rows);
      if(issue){card.replaceChildren(help(issue));return;}
      if(!vault && stored!==taskStamp(read(owner,{}).tasks))return stale();
      busy=true;
      const target=prefs,previous=target.tasks,locked=vault;
      target.tasks=rows;
      let ok=false;
      try {
        ok=locked ? await writeProtected(target) : store(owner,target);
      }catch{
        // Restore the previous list even if snapshot serialization failed.
      }
      busy=false;
      if(!ok && target.tasks===rows)target.tasks=previous;
      if(prefs!==target || owner!==batch.account || vault!==locked)return;
      if(!ok){
        card.replaceChildren(help('未能保存这批修改，请检查设备存储。'));
        return;
      }
      stored=taskStamp(rows);
      makeIndex();todayStrip();redraw();scheduleTray();scheduleDeviceChange();
      if(valid())onSaved();
    }
    const subset=new Set(chosen);
    const confirm=btn((adding?'确认添加 ':'确认应用 ')+chosen.length+' 项',()=>{
      if(!valid() || busy)return;
      const picks=chosen.filter(t=>subset.has(t));
      if(!picks.length)return;
      const rows=applyPlan(batch,picks);
      if(!rows)return stale();
      const original=(prefs.tasks||[]).map(t=>({...t}));
      const after=taskStamp(rows);
      commit(rows,()=>{
        const undo=btn(adding?'撤销本次添加':'撤销本次修改',()=>{
          if(!valid() || busy)return;
          if(taskStamp(prefs.tasks)!==after){
            card.replaceChildren(help('日程已被修改，请在日程中核对。'));
            return;
          }
          commit(original,()=>card.replaceChildren(help('已撤销本次'+(adding?'添加':'修改')+'。')));
        });
        card.replaceChildren(help(adding?'已加入日程。':'已更新个人日程。'),undo);
      });
    },'primary');
    confirm.disabled=!owner;
    const cancel=btn('取消',()=>{if(!busy)card.replaceChildren(help('已取消，没有更改记录。'));});
    card.append(node('strong','本机预览 · '+chosen.length+' 项'),
      ...chosen.map((entry,i)=>{
        const {job,task}=entry;
        const text=(i+1)+'. '+job.action+' · '+(job.target && job.action!=='完成'?title(job.target)+'\n→ ':'')+title(task);
        if(chosen.length===1)return help(text);
        const check=inp('checkbox','',{checked:true,'aria-label':text});
        check.onchange=()=>{
          if(check.checked)subset.add(entry);else subset.delete(entry);
          confirm.disabled=!owner||!subset.size;
          confirm.textContent=(adding?'确认添加 ':'确认应用 ')+subset.size+' 项';
        };
        return el('label',{className:'preview-step'},[check,text]);
      }),
      help('按已加载的课表和考表核对，只修改本机个人日程。'+updatesQuality()),flex(confirm,cancel));
  }
`;
