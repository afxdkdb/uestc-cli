export const degreeMerit = String.raw`
  function degreeMerit(module,s){
    const area=el('details',{className:'merit-planner desk-sensitive'},[node('summary','保研与奖学金 · 成绩推演和成果档案')]);
    const account=owner;
    const active=()=>!!account && account===owner && !layout.private && area.isConnected;
    area.ontoggle=()=>{
      if(!area.open||area.childElementCount>1)return;
      const saved=prefs.merit||{};
      const grades=[...(saved.grades||[])],ranks=[...(saved.ranks||[])],evidence=[...(saved.evidence||[])];
      const rules=saved.rules;
      const text=(value,hint)=>inp('text',value||'',{placeholder:hint,maxlength:140,'aria-label':hint});
      const num=(value,max,min=0,step='any')=>inp('number',value??'',{min,max,step});
      const school=text(saved.school,'学院与评选项目'),source=text(saved.source,'制度文件名称或出处');
      const year=text(saved.year,'适用学年');
      const maxRank=num(rules?.rankLimit,100,0.01),goal=num(rules?.goal,100);
      const credits=num(saved.base?.credits??numeric(s.earnedCredits),800);
      const gpa=num(saved.base?.gpa??numeric(s.gpa),10);
      const names=['计绩课程','科研项目','竞赛成果'];
      const weights=names.map((_,i)=>num(rules?.weights?.[i]??[80,10,10][i],100));
      const caps=names.map((_,i)=>num(rules?.caps?.[i]??[4,10,10][i],i?10000:10,0.01));
      const headline=box('merit-report');
      headline.setAttribute('role','status');
      const fields=(...pairs)=>box('merit-fields',...pairs.map(([name,input])=>label(name,input)));
      const ruleFields=box('merit-rules',...names.map((n,i)=>box('merit-weight',node('b',n),
        fields(['满分',caps[i]],['权重 %',weights[i]]))));
      const list=box('merit-lines'),receipt=help('');
      receipt.setAttribute('role','status');
      const course=text('','课程名称'),units=num('',100,0.01),estimate=num('',10);
      const day=inp('date',nowDay,{max:nowDay}),place=num('',1000000,1,1),people=num('',1000000,1,1);
      const award=text('','论文、专利、项目或竞赛'),level=text('','级别、奖项或贡献');
      const awardDate=inp('date',nowDay,{max:nowDay}),points=num('',10000);
      const group=select([['1','科研项目'],['2','竞赛成果']],'1','成果类别');
      const file=inp('file','',{accept:'.pdf,.png,.jpg,.jpeg','aria-label':'校验成果证明'});
      const values=inputs=>inputs.map(v=>v.valueAsNumber);
      const data=()=>({school:school.value.trim(),source:source.value.trim(),year:year.value.trim(),
        base:{credits:credits.valueAsNumber,gpa:gpa.valueAsNumber},rules:{weights:values(weights),caps:values(caps),
          goal:goal.valueAsNumber,rankLimit:maxRank.valueAsNumber},grades,ranks,evidence});
      function score(){
        const d=data();
        return module.meritForecast(d.base,grades,evidence,ranks,d.rules);
      }
      function recalc(){
        receipt.textContent='更改只在当前面板，点「保存本机方案」后保留。';
        try{
          const r=score(),latest=r.history.at(-1);
          headline.replaceChildren(stats([['预测绩点',r.gpa.toFixed(3)],['综合分',r.total.toFixed(2)],
            ['距目标',r.short.toFixed(2)],['排名目标',latest?r.rankMet?'已达到':'尚有差距':'待录入']]),
            help(names.map((n,i)=>n+' '+r.values[i].toFixed(2)+' 分').join(' · ')+
              (latest?'。最近一次本人排名前 '+latest.percent.toFixed(2)+'%':'')+'。仅模拟已录入规则，不推断名额或资格。'));
        }catch(e){headline.replaceChildren(help(e.message));}
      }
      function lines(){
        list.replaceChildren();
        const remove=(rows,item)=>btn('移除',()=>{rows.splice(rows.indexOf(item),1);lines();});
        for(const item of grades)list.append(line(item.name,'预测 · '+item.credits+' 学分 · 绩点 '+item.gpa,remove(grades,item)));
        const ordered=[...ranks].sort((a,b)=>b.day.localeCompare(a.day));
        for(const item of ordered)list.append(line(item.day+' 排名',item.place+' / '+item.total+' · 前 '+(100*item.place/item.total).toFixed(2)+'%',remove(ranks,item)));
        for(const item of evidence)list.append(line(item.name,[item.day,names[item.category],item.level,item.points+' 分',
          item.proof?'证明 SHA-256 '+item.proof:'未登记证明'].filter(Boolean).join(' · '),remove(evidence,item)));
        recalc();
      }
      const valid=(...inputs)=>inputs.every(v=>v.value.trim() && v.validity.valid);
      const predict=btn('添加预测课程',()=>{
        if(!valid(course,units,estimate)||grades.length>=50)return notifyUI('填写课程名、学分和绩点，最多 50 门。');
        grades.push({name:course.value.trim(),credits:units.valueAsNumber,gpa:estimate.valueAsNumber});
        course.value=units.value=estimate.value='';lines();
      });
      const rank=btn('记录本人排名',()=>{
        if(!valid(day,place,people)||+place.value>+people.value||ranks.length>=50||ranks.some(r=>r.day===day.value))
          return notifyUI('核对名次和人数。每天限一条，最多 50 条。');
        ranks.push({day:day.value,place:+place.value,total:+people.value});place.value=people.value='';lines();
      });
      const add=btn('登记成果',async()=>{
        if(!valid(award,awardDate,points)||evidence.length>=80)return notifyUI('请填成果名称、日期与分值，最多 80 条。');
        const attachment=file.files?.[0];
        const item={category:+group.value,name:award.value.trim(),level:level.value.trim(),day:awardDate.value,points:+points.value};
        add.disabled=true;
        try{
          if(attachment){
            if(attachment.size>12*1024*1024||!attachment.size)throw Error();
            const hash=await crypto.subtle.digest('SHA-256',await attachment.arrayBuffer());
            item.proof=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
            if(evidence.some(r=>r.proof===item.proof))return notifyUI('同一份证明已登记，请先核对。');
          }
          if(!active())return;
          evidence.push(item);award.value=level.value=points.value=file.value='';lines();
        }catch{if(active())notifyUI('证明文件无法核验，请选择 12 MB 内的非空文件。');}
        finally{add.disabled=false;}
      });
      const keep=btn('保存本机方案',()=>{
        if(!active())return;
        if(!valid(school,source,year))return notifyUI('请填写学院或评选名称、规则出处与适用学年。');
        try{score();}catch(e){notifyUI(e.message);return;}
        const previous=prefs.merit;
        prefs.merit=structuredClone(data());
        if(save())receipt.textContent='已保存在本账号。后续更新成绩时请核对本方案的基准学分和绩点。';
        else prefs.merit=previous;
      },'primary');
      area.append(help('示例权重可改。请以本学院文件为准，按同一评选范围录入排名和成果。已认定学分不一定全部计绩。'),
        fields(['学院与项目',school],['制度出处',source],['适用学年',year],['目标综合分',goal],['排名前 %',maxRank],
          ['已计绩学分',credits],['当前绩点',gpa]),ruleFields,headline,
        node('h3','成绩与本人排名'),
        fields(['预测课程',course],['课程学分',units],['预测绩点',estimate]),predict,
        fields(['排名日期',day],['本人名次',place],['参评人数',people]),rank,
        node('h3','科研与竞赛'),
        fields(['类别',group],['成果名称',award],['级别或奖项',level],['获得日期',awardDate],['认定分值',points],['证明文件（可选）',file]),
        help('只在本机计算文件摘要用于查重，不上传或保存原件。请自行保管原件。'),add,list,flex(keep,receipt));
      for(const n of [school,source,year,goal,maxRank,credits,gpa,...weights,...caps])n.oninput=recalc;
      lines();
      receipt.textContent=saved.rules?'使用上次保存的评选规则及基准。':'尚未保存。';
    };
    return area;
  }
`;
