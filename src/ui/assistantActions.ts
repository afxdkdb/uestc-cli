import { assistantPlan } from './assistantPlan.js';

export const assistantActions = String.raw`
${assistantPlan}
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
    const preview=(text,create)=>btn(text,()=>{
      if(!active()||!answer.isConnected)return;
      const batch=create();
      if(batch?.jobs)previewPlan(batch,answer,active);
      else group.append(help(batch?.error||'当前无法生成候选，请核对课表与时间。'));
    });
    const planSlot=(value)=>({account:owner,before:taskStamp(prefs.tasks),jobs:[
      {action:'新增',options:[{...value,done:false}]}]});
    const minutes=assistantDuration(q)?.minutes??120;
    if(/自习|空教室|空闲|空档|有空/.test(q)&&examDate(date)){
      const slots=Number.isSafeInteger(minutes)&&minutes>=10&&minutes<=480?
        freeSessions(date,minutes/60).filter(s=>/下午/.test(q)?s.from>='12:00'&&s.from<'18:00':
          /上午/.test(q)?s.from<'12:00':/晚上/.test(q)?s.from>='18:00':true):[];
      group.append(help(slots.length?'选时段查空教室，现场开放情况请另行核实。':'没有足够的已知空档，可手动选择节次。'));
      for(const s of slots.slice(0,3))group.append(jump(s.date.slice(5)+' '+s.from+'–'+s.to,'room',s));
      if(!slots.length)group.append(jump('自习室查询','room'));
      else{
        const {date,from,to}=slots[0];
        const exam=planningRows().filter(e=>e.kind==='考试'&&e.examId&&e.from&&
          when(e.date,e.from)>=when(date,to)+(prefs.travel??30)*60000).sort((a,b)=>(a.date+a.from).localeCompare(b.date+b.from))[0];
        const name=exam?'复习 · '+exam.name:'自主学习';
        group.append(help('首个空档 '+minutes+' 分钟 · '+name+'。先自测，再复盘错题。'),
          preview('预览学习日程',()=>planSlot({kind:'复习',date,from,to,name:name.slice(0,90),...(exam?{exam:exam.examId}:{})})),
          jump('打开课程知识库','knowledge'));
      }
    }
    if(/不想学习|今天不学|学不完|复习不完/.test(q))
      group.append(preview('预览移至明天起的三天',()=>moveUnfinished('重新安排今天未完成的学习任务到未来三天')));
    if(/准备.*考试|备考|复习|学习/.test(q)){
      group.append(jump('课程知识库','knowledge'),jump('安排复习','revision'));
      if(/下周.*考试/.test(q)){
        const day=dayShift(nowDay,7-weekDay(nowDay));
        const exams=planningRows().filter(t=>t.kind==='考试'&&t.date>=day&&t.date<=dayShift(day,6)&&t.from);
        if(exams.length)group.append(help(exams.map(t=>t.name+' · '+t.date+' '+t.from).join('\n')),
          preview('为下周考试预排复习',()=>extendedReview('安排未来七天复习，每天学习'+(rememberedStudy().minutes||50)+'分钟',
            [...new Set(exams.map(t=>t.name))])));
      }
    }
    if(/班车|校车|跨校区|去(?:沙河|清水河)/.test(q)) {
      const campus=q.match(/去(沙河|清水河)/)?.[1];
      const next=planningRows().filter(t=>['课程','考试'].includes(t.kind)&&t.from&&!t.done&&
        t.date+t.from>nowDay+nowTime&&t.date>=date&&(!time||t.date<=time.to)&&(!campus||campusOf(t.place)===campus))
        .sort((a,b)=>(a.date+a.from).localeCompare(b.date+b.from))[0];
      if(next){
        const before=planningRows().filter(t=>t.date===next.date&&['课程','考试'].includes(t.kind)&&t.to&&t.from<next.from)
          .sort((a,b)=>a.to.localeCompare(b.to)).at(-1);
        const origin=before?campusOf(before.place):({'qsh-sh':'清水河','sh-qsh':'沙河'})[prefs.fromCampus];
        const dest=campusOf(next.place);
        group.append(help(next.name+' · '+next.date+' '+next.from+' · '+nextTrip(next,before)));
        if(origin&&dest&&origin!==dest){
          const direction=origin==='清水河'?'qsh-sh':'sh-qsh';
          const day=next.date===prefs.holiday?'weekend':busDayType(new Date(next.date+'T00:00Z').getUTCDay());
          const {best}=tripAdvice(direction,next.date,Math.max(before?minute(before.to):0,next.date===nowDay?minute(nowTime)+1:0),
            minute(next.from),prefs.transit??60,day);
          if(best&&minute(best)>15&&when(next.date,best)>Date.now()+900000){
            const at=clock(minute(best)-15);
            group.append(preview('预览班车前 15 分钟提醒',()=>planSlot({kind:'作业',name:'准备乘车 · '+origin+' → '+dest+' '+best,
              date:next.date,from:at,to:at})));
          }
        }
      }else group.append(help('未找到与出行时间和校区匹配的课程或考试，请自行选择班次。'));
      group.append(btn('班车与通勤',()=>{if(active()){hide();navigate('bus','tripPlan');}}));
    }
    if(/天后考|每天.*(?:小时|分钟)/.test(q))group.append(jump('预览课程复习计划','knowledge',{studyPrompt:question}));
    if(/科研|论文|训练任务|组会/.test(q))group.append(jump('科研项目','growth',{track:'research'}));
    if(/竞赛|比赛/.test(q))group.append(jump('竞赛与报名','growth',{track:'contest'}));
    if(/实习|求职|简历|面试/.test(q))group.append(jump('求职进度','growth',{track:'job'}));
    if(/保研|考研|夏令营/.test(q))group.append(jump('升学清单','growth',{track:'school'}));
    if(/分摊|垫付|宿舍账/.test(q))group.append(jump('宿舍账本','house'));
    if(/毕业|学分|培养方案/.test(q))group.append(jump('查看毕业要求','degree'));
    if(/资料|错题|组卷|知识库/.test(q)&&!/准备.*考试|备考|复习|学习/.test(q))group.append(jump('课程知识库','knowledge'),jump('安排复习','revision'));
    if(/电费|用电|消费|预算|充电/.test(q))group.append(jump('查看生活预测','watch'),jump('分析流水','bill'));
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
