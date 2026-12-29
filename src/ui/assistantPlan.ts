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
    const length=assistantDuration(text.replace(/\d{1,2}:\d{2}/g,''))?.minutes;
    const minutes=values.length===2 ? values[1]-values[0] : length;
    if(values.includes(-1) || (minutes!=null && (!Number.isInteger(minutes)||minutes<=0||minutes>720)))return null;
    const dateText=text.replace(/\d{1,2}:\d{2}/g,'');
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
      const name=quoted||afterVerb?.replace(assistantDuration(afterVerb)?.raw||'','').replace(/(?:今天|明天|后天|今日|明日|上午|下午|晚上|早上|傍晚)|\d{1,2}(?::\d{2}|点(?:半|\d+分?)?)|(?:\d+|半|一|两|二|三|四)个?(?:小时|分钟)|\d{4}-\d\d-\d\d/g,'').replace(/^[\s:的至到-]+|[\s-]+$/g,'');
      const kind=/作业|待办|提醒/.test(text)?'作业':'其他';
      return {action,name,kind,time:planTime(q.replace(title,'')),text};
    }
    const split=q.split(action==='改名'?rename:action==='改期'?move:done);
    const needle=quoted || split[0]?.replace(/^(?:请|帮我|把|将|个人|日程|待办|任务|\s)+/g,'').trim() || split[1]?.trim();
    const matches=(prefs.tasks||[]).filter(t=>needle && !t.done && t.name===needle);
    const name=action==='改名'?split[1]?.replace(/[「」『』“”"]/g,'').trim():needle;
    return {action,target:matches.length===1?matches[0]:null,name,time:planTime(split[1]||'')};
  }
  function extendedReview(raw,onlySubjects){
    const q=raw.normalize('NFKC').replace(/\s+/g,'');
    if(!/复习|学习|备考/.test(q))return null;
    const range=/([零〇一二两三四五六七八九十百]+|\d+)个?(周|天)(?![一二三四五六日天末])/.exec(q);
    const daily=/(每天|每日)(?:可以|能|要|有|安排|坚持|学习|复习|用|留出|抽出|分配|备考|自习|花|至少|共|计划)*/.exec(q);
    const duration=daily&&assistantDuration(q.slice(daily.index+daily[0].length),true);
    if(!range||q[range.index-1]==='第')return null;
    if(q[range.index-1]==='.')return {error:'请使用完整的天数。'};
    const days=assistantNumber(range[1])*(range[2]==='周'?7:1);
    if(daily&&!duration)return {error:'请把每日时长写完整，例如「每天学习一个半小时」。'};
    if(!daily&&days<=7&&!/开始|起|接下来/.test(q)&&!/(?:安排|规划|制定)(?:未来)?[零〇一二两三四五六七八九十\d]+天/.test(q.split(/[;,]/).at(-1)))return null;
    if(/(?:改期|删除|新增|改名|标记|完成待办|添加|创建|;)/.test(q)){
      if(!daily&&days<=7)return null;
      return {error:'请单独安排多日复习，其他变更另行预览。'};
    }
    const total=duration?duration.minutes:rememberedStudy().minutes||50;
    const datePattern=/(?:今天|今日|明天|明日|大后天|后天|(?:下|本|这)?个?(?:周|星期|礼拜)[一二三四五六日天]?|(?:\d{4}[-年/])?\d{1,2}[-月/]\d{1,2}(?:日|号)?)/g;
    const rest=q.replace(range[0],' ');
    const startWords=rest.match(datePattern)||[];
    if(startWords.length>1||/(?:天后|之后开始|下下周|周末|明早|明晚)/.test(rest)||(/(?:开始|起算)/.test(rest)&&!startWords.length))
      return {error:'请写明唯一开始日期，例如「从下周三开始」。'};
    const first=startWords.length?requestedDays(startWords[0])?.from:nowDay;
    if(!examDate(first)||first<nowDay||!Number.isInteger(days)||days<1||days>14||dayShift(first,days-1)>dayShift(nowDay,180)||
      !Number.isInteger(total)||total<10||total>480)return {error:'请在未来 180 天内安排 1 至 14 天，每天 10 分钟至 8 小时。'};
    const cap=/(晚上|夜里|晚|下午)?([零〇一二两三四五六七八九十]+|\d{1,2})(?:点(半|\d{1,2}分?)?|:(\d{2}))(?:前|之前)/.exec(q);
    let hour=cap?assistantNumber(cap[2]):24;
    if(cap?.[1]&&hour<12)hour+=12;
    const min=cap?.[3]==='半'?30:parseInt(cap?.[3]||cap?.[4]||'0',10);
    if(!(hour>=0&&hour<=24&&min<60&&hour*60+min<=1440))return {error:'请核对每天的结束时间。'};
    const subjects=new Set(onlySubjects||planningRows().filter(t=>['课程','考试'].includes(t.kind)&&t.name&&q.includes(t.name)).map(t=>t.name));
    const named=q.match(/(?:优先|重点)(?:学习|复习)?([^，,。；;]{2,48})/)?.[1]||
      q.match(/(?:周|天)(?:的)?(?:复习|学习|备考)([^，,。；;]{2,48})(?:[,。]|$)/)?.[1]?.replace(/(?:计划|安排|每天.*)$/,'');
    if(named)for(const n of named.split(/、|和|与/))if(n&&![...subjects].some(s=>s.includes(n)))subjects.add(n);
    const exams=planningRows().filter(t=>t.kind==='考试'&&t.from&&when(t.date,t.from)>Date.now()&&t.name);
    const freeChoice=!subjects.size;
    if(freeChoice)for(const e of exams)subjects.add(e.name);
    if(!subjects.size)subjects.add('自主学习');
    const end=dayShift(first,days-1),jobs=[],gaps=[];
    const free=studyBlocks({day:end,start:'23:59'},prefs.studyWindows||studyDefaults,new Set(),0);
    let cursor=0;
    for(let day=first;day<=end;day=dayShift(day,1)){
      let remaining=total;
      for(const window of free.filter(w=>w.date===day)){
        const limit=Math.min(window.end,hour*60+min);
        let t=Math.ceil(window.start/5)*5;
        while(t<limit&&remaining>0){
          let span=Math.min(remaining,limit-t,60);
          if(remaining>span&&remaining-span<10&&remaining>=20)span=remaining-10;
          if(span<10)break;
          const slot={date:day,from:clock(t),to:clock(t+span)};
          if(planningRows().some(x=>planOverlap(slot,x))||jobs.some(x=>planOverlap(slot,x.options[0]))){t+=5;continue;}
          const options=[];
          for(const name of subjects){
            const related=exams.filter(e=>e.name===name);
            const e=related.find(x=>when(day,slot.to)+(prefs.travel??30)*60000<=when(x.date,x.from));
            if(related.length&&!e)continue;
            options.push({...slot,name:'复习 · '+name,kind:'复习',done:false,...(e?.examId?{exam:e.examId}:{})});
          }
          if(!options.length&&freeChoice)options.push({...slot,name:'复习 · 自主学习',kind:'复习',done:false});
          if(!options.length)break;
          const i=cursor++%options.length;
          jobs.push({action:'复习',options:[...options.slice(i),...options.slice(0,i)].slice(0,4)});
          remaining-=span;t+=span+10;
          if(jobs.length>112)return {error:'本次可用时段过于零散，请缩短规划范围。'};
        }
      }
      if(remaining)gaps.push(day.slice(5)+' 少 '+remaining+' 分钟');
    }
    return jobs.length?{jobs,account:owner,before:taskStamp(prefs.tasks),extended:true,
      note:first+' 至 '+end+' · 每天 '+total+' 分钟。已避开已有安排，每段最长 60 分钟。'+(gaps.length?'未排满的日期：'+gaps.join('、'):'已满足每日目标。')}:
      {error:'未找到足够的可用时段。请核对考试时间和学习偏好。'};
  }
  function moveUnfinished(q){
    const range=/(?:剩下|剩余|未来|接下来)([零〇一二两三四五六七八九十百]+|\d+)天/.exec(q.replace(/\s/g,''));
    if(!range||!/(未完成|没完成|没做完|未做完)/.test(q)||!/(重排|重新安排|重新规划|重新排)/.test(q)||!/学习|复习/.test(q))return null;
    if(/[;；]|删除|同时|新增|改名|标记|调整为|从今天/.test(q))return {error:'请单独请求重排今天未完成的学习任务，其他操作另行确认。'};
    const days=assistantNumber(range[1]);
    if(!Number.isInteger(days)||days<1||days>14)return {error:'重排天数应为 1 至 14 天。'};
    const targets=(prefs.tasks||[]).filter(t=>t.id&&t.date===nowDay&&!t.done&&
      (t.kind==='复习'||/^学习|^复习/.test(t.name))&&t.from&&t.to&&t.to>t.from);
    if(!targets.length||targets.length>12)return {error:'可重排今天 1 至 12 项未完成且有起止时间的学习或复习日程。其他待办保持原样。'};
    const end=dayShift(nowDay,days);
    const blocks=studyBlocks({day:end,start:'23:59'},prefs.studyWindows||studyDefaults,new Set(),0)
      .filter(b=>b.date>nowDay);
    const jobs=[];
    for(const t of targets.sort((a,b)=>Number(!!b.exam)-Number(!!a.exam))){
      const duration=minute(t.to)-minute(t.from), options=[];
      const exam=t.exam&&planningRows().find(e=>e.examId===t.exam&&e.kind==='考试');
      for(const block of blocks){
        for(let start=block.start;start+duration<=block.end&&options.length<12;start+=duration+10){
          const slot={...t,date:block.date,from:clock(start),to:clock(start+duration)};
          if(t.exam&&(!exam?.from||when(slot.date,slot.to)+(prefs.travel??30)*60000>when(exam.date,exam.from)))continue;
          if(!planningRows().some(x=>planOverlap(slot,x)))options.push(slot);
        }
      }
      if(!options.length)return {error:'未来时段不足或考试已临近，暂时无法全部重排。原日程未改。'};
      jobs.push({action:'改期',target:t,options});
    }
    return {jobs,account:owner,before:taskStamp(prefs.tasks),note:'将今天未完成的学习和复习安排移至明天起的 '+days+' 天内。保留原时长和考试关联。'};
  }
  function taskPlan(question) {
    const pieces=question.split(/[,，。；;\n]+|(?:然后|并且|同时|并|再)(?=(?:帮我|新增|添加|创建|新建|安排|把|将|完成|标记))/).filter(s=>s.trim());
    const requests=pieces.map(taskRequest);
    if(!requests.some(Boolean)&&!/重排|重新安排|重新规划|重新排/.test(question))return null;
    if(/不要|不用|别帮|取消|无需|不想|暂不|先不|假如|如果|如何|怎么|[?？]/.test(question))return null;
    if(/https?:|[<>]|执行|命令|脚本|删除|退课|抢课|选课|教务|登录|提交成绩|修改成绩|转账|支付|发送邮件|打开网页/i.test(question))
      return {error:'仅能规划本机个人日程与复习，不支持本次请求。没有更改记录。'};
    const moved=moveUnfinished(question);
    if(moved)return moved;
    if(!requests.some(Boolean))return null;
    const extended=extendedReview(question);
    if(extended)return extended;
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
  // Compress a long plan to rotation preferences. Only options allocated locally can be selected.
  function planForModel(batch,q){
    const jobs=batch.jobs;
    if(!batch.extended||jobs.length<=12)return {share:planSummary(jobs,q),expand:p=>p};
    const groups=[];
    const indices=jobs.map(job=>{
      const names=job.options.map(t=>t.name);
      const signature=JSON.stringify(names);
      let group=groups.find(g=>g.signature===signature);
      if(!group){group={signature,job,items:[]};groups.push(group);}
      group.items.push(job);
      return groups.indexOf(group);
    });
    if(groups.length>12)return {};
    const share=planSummary(groups.map(g=>g.job),q+'。仅为各组示例空档选择复习科目，同组其他时段轮换科目。');
    return {share,expand:plan=>{
      if(!plan?.steps||!choosePlan(groups.map(g=>g.job),plan))return null;
      const order=groups.map((g,i)=>plan.steps.find(s=>s.job===i+1).choice-1);
      // Preserve different priorities across repeated windows.
      const used=new Map();
      return {steps:jobs.map((j,i)=>{
        const day=j.options[0].date, n=j.options.length;
        const counts=used.get(day)||new Map();
        used.set(day,counts);
        const start=order[indices[i]];
        const choices=Array.from({length:n},(_,offset)=>(start+offset)%n);
        const count=k=>counts.get(j.options[k].name)||0;
        choices.sort((a,b)=>count(a)-count(b));
        const k=choices[0];counts.set(j.options[k].name,count(k)+1);
        return {job:i+1,choice:k+1};
      })};
    }};
  }
  function planSummary(jobs,question) {
    if(jobs.length>12)return null;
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
    if(batch.note)answer.append(help(batch.note));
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
    async function commit(rows,onSaved,count,undo=false){
      if(!valid() || busy)return;
      const issue=taskGraphError(rows);
      if(issue){card.replaceChildren(help(issue));return;}
      if(!vault && stored!==taskStamp(read(owner,{}).tasks))return stale();
      busy=true;
      const target=prefs,previous=target.tasks,locked=vault;
      const beforeLog=target.assistantEdits;
      target.assistantEdits=[{when:Date.now(),count,undo},...(Array.isArray(beforeLog)?beforeLog:[])].slice(0,30);
      target.tasks=rows;
      let ok=false;
      try {
        ok=locked ? await writeProtected(target) : store(owner,target);
      }catch{
        // Restore the previous list even if snapshot serialization failed.
      }
      busy=false;
      if(!ok && target.tasks===rows){target.tasks=previous;target.assistantEdits=beforeLog;}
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
          commit(original,()=>card.replaceChildren(help('已撤销本次'+(adding?'添加':'修改')+'。')),picks.length,true);
        });
        card.replaceChildren(help(adding?'已加入日程。':'已更新个人日程。'),undo);
      },picks.length);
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
