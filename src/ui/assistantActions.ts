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
    const hours=+(/([1-4])(?:个)?小时/.exec(q)?.[1] || (/三小时/.test(q)?3:2));
    if(/自习|空教室/.test(q)&&examDate(date)) {
      const slots=freeSessions(date,hours).filter(s=>/下午/.test(q)?s.from>='12:00'&&s.from<'18:00':
        /上午/.test(q)?s.from<'12:00':/晚上/.test(q)?s.from>='18:00':true);
      group.append(help(slots.length?'按本机安排查空教室':'没有足够的已知空档，可手动选择节次。'));
      for(const s of slots.slice(0,3))group.append(jump(s.date.slice(5)+' '+s.from+'–'+s.to,'room',s));
      if(!slots.length)group.append(jump('自习室查询','room'));
    }
    if(/班车|校车/.test(q)) {
      const next=planningRows().find(t=>t.kind==='课程' && t.date+t.from>nowDay+nowTime && t.date>=date);
      if(next)group.append(help(next.name+' · '+nextTravel(next)));
      group.append(btn('班车与通勤',()=>{if(active()){hide();navigate('bus','tripPlan');}}));
    }
    if(/毕业|学分|培养方案/.test(q))group.append(jump('查看毕业要求','degree'));
    if(/资料|错题|组卷|学习计划|知识库/.test(q))group.append(jump('课程知识库','knowledge'),jump('安排复习','revision'));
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
