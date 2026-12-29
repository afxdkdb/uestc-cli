export const degreeRoute=String.raw`
  panels.pathway = async cached=>{
    if(layout.private || !owner)return main.append(help('请先登录并退出隐私模式。'));
    const seq=fetchId,account=owner;
    const active=()=>seq===fetchId && owner===account && !layout.private && view==='pathway' && modal.open;
    const status=help('正在读取培养方案…');
    const wrap=box('learn-page desk-sensitive',status);
    main.append(wrap);
    try{
      const [data,module]=await Promise.all([cached?.summary?cached:get('plan'),feature('degree')]);
      if(!active())return;
      const courses=data.courses;
      const gap=creditDiff(numeric(data.summary.requiredCredits),numeric(data.summary.earnedCredits));
      const cap=inp('number',24,{min:1,max:60,step:0.5});
      const periods=inp('number',4,{min:1,max:12});
      const season=select([[1,'第 1 学期'],[2,'第 2 学期']],termKey(state.calendarLabel).endsWith('-1')?'2':'1','起始学期');
      const mode=select([['graduate','毕业缺口优先'],['balanced','均衡负担'],['gpa','绩点优先 · 前期减负']],'graduate','多目标偏好');
      const relax=inp('checkbox','');
      const enrolled=new Set(),failed=new Set();
      const rows=module.remainingPlan(courses,prefs.prereqs,degreeProof());
      const history={...(prefs.pathEvidence||{})};
      const choose=select(rows.map(r=>[r.key,r.course.name+' · '+r.course.code]),rows[0]?.key||'','课程');
      const term=select([['','选择历史学期']],'','查询历史学期');
      const drop=select([['','不模拟退课']],'','退课影响');
      const repeat=select([['','无挂科']],'','挂科后重修');
      const suspend=select([['','无停开'],...rows.map(r=>[r.key,r.course.name+' · '+r.course.code])],'','模拟停开课程');
      const exchange=select([],'','交换学期'),suspendAt=select([],'','停开学期');
      const seasonal=inp('checkbox','');
      function scenarioPeriods(){
        for(const sel of [suspendAt,exchange]){
          const prev=sel.value;
          const choices=Array.from({length:Math.min(12,Math.max(0,+periods.value||0))},(_,i)=>new Option('后续第 '+(i+1)+' 学期',String(i+1)));
          sel.replaceChildren(new Option(sel===exchange?'不交换':'整个推演期','0'),...choices);
          sel.value=Number(prev)>choices.length?'0':prev||'0';
        }
      }
      scenarioPeriods();
      const experiments=el('details',{className:'learn-tools'},[
        node('summary','毕业情景 · 挂科、停开与交换'),
        help('在修课程勾选后可模拟挂科。交换学期按本校零学分处理。限历史学期仅对查到记录的课程生效，实际开课仍需学校确认。'),
        flex(label('挂科后重修',repeat),label('停开课程',suspend),label('停开范围',suspendAt),label('交换学期',exchange)),
        label('仅在历史曾开设的学期类型排入',seasonal)]);
      const report=box('learn-list');
      const settings=box('learn-list');
      const message=help('');
      const checks=box('learn-rows');
      const rerender=()=>{
        const previous=drop.value,last=repeat.value;
        repeat.replaceChildren(new Option('无挂科',''),...rows.filter(r=>enrolled.has(r.key))
          .map(r=>new Option(r.course.name+' · '+r.course.code,r.key)));
        repeat.value=enrolled.has(last)?last:'';
        drop.replaceChildren(new Option('不模拟退课',''),...rows.filter(r=>enrolled.has(r.key))
          .map(r=>new Option('退掉 '+r.course.name,r.key)));
        drop.value=enrolled.has(previous)?previous:'';
        draw();
      };
      function entries(){
        checks.replaceChildren();
        const proof=new Set(degreeProof().map(gradeText));
        for(const r of rows){
          const c=r.course;
          const name=gradeText(c.name);
          const ambiguous=courses.some(other=>gradeText(other.name)===name&&gradeText(other.code)!==gradeText(c.code));
          if(r.status!=='missing'||proof.has(gradeText(c.code))||(!ambiguous&&proof.has(name)))continue;
          const hit=item=>c.code&&(item.courseCode||item.courseId) ?
            gradeText(c.code)===gradeText(item.courseCode||item.courseId).split('.')[0]:
            !ambiguous&&name===gradeText(item.courseName);
          const current=state.courses?.some(hit);
          const bad=gradeStatus.some(g=>hit(g)&&(/^(不及格|不通过|不合格)$/.test(g.finalScore||g.overall)||
            (numeric(g.finalScore||g.overall)!=null && numeric(g.finalScore||g.overall)<60)));
          const inTerm=inp('checkbox',''),retry=inp('checkbox','');
          inTerm.checked=enrolled.has(r.key);
          retry.checked=failed.has(r.key);
          inTerm.onchange=()=>{if(inTerm.checked)enrolled.add(r.key);else enrolled.delete(r.key);rerender();};
          retry.onchange=()=>{if(retry.checked)failed.add(r.key);else failed.delete(r.key);draw();};
          checks.append(line(c.name,[c.code,current?'课表有同名或同课号':'',bad?'有未通过成绩':'',r.reason].filter(Boolean).join(' · '),
            label('在修',inTerm),label('重修',retry)));
        }
      }
      const grades=btn('核对历次成绩',async()=>{
        grades.disabled=true;
        try{
          const res=await get('grades',{mode:'all'});
          if(!active())return;
          gradeStatus=res.items.filter(r=>mark(r));
          entries();draw();
          message.textContent='已核对成绩。请手动勾选本学期在修和需要重修的课程。';
        }catch{if(active())message.textContent='读取失败，保留原有成绩。';}
        finally{grades.disabled=false;}
      });
      const evidence=btn('查历史开课',async()=>{
        const row=rows.find(r=>r.key===choose.value), id=term.value;
        const key=termKey(term.selectedOptions[0]?.textContent);
        if(!row||!id||!/^\d{4}-\d{4}-[12]$/.test(key)){message.textContent='请选择课程和有效学期。';return;}
        evidence.disabled=true;
        try{
          const data=await get('courses',{term:id,keyword:row.course.name,limit:'50'});
          if(!active())return;
          if(data.semesterId&&String(data.semesterId)!==id)throw Error();
          const matched=data.items.filter(c=>gradeText(c.courseName)===gradeText(row.course.name)&&
            (!row.course.code||gradeText(c.courseNo).split('.')[0]===gradeText(row.course.code)));
          if(!matched.length){message.textContent='未找到精确匹配，不能据此判断该学期没有开课。';return;}
          history[row.key]=[...new Set([...(history[row.key]||[]),key])].sort().slice(-12);
          const prior=prefs.pathEvidence;
          prefs.pathEvidence=history;
          const ok=save();
          if(!ok)prefs.pathEvidence=prior;
          message.textContent=row.course.name+' · '+key+' 找到 '+matched.length+' 个班次'+(ok?'，已记录开课学期。':'，仅本次有效。');
          draw();
        }catch{if(active())message.textContent='未能确认该学期的开课情况。';}
        finally{evidence.disabled=false;}
      });
      const constraints=el('details',{className:'learn-tools'},[
        node('summary','在修与重修 · 核对课程'),grades,checks]);
      const auditEvidence=module.auditGroups(data.groups||[]);
      const auditBox=el('details',{className:'learn-tools'},[
        node('summary','毕业风险核对 · '+auditEvidence.filter(r=>r.priority===2).length+' 项缺口 · '+auditEvidence.filter(r=>r.priority===1).length+' 项学分待核实'),
        help('培养方案审核 · '+(data.summary.auditResult||'未返回结论')+' '+(data.summary.auditTime||'')+
          '。父子模块可能重叠，不累加缺口。备注只供本人复核，不参与学分计算。')]);
      const outstanding=inp('checkbox','',{checked:true}),auditList=box('learn-rows');
      function reviewRules(){
        auditList.replaceChildren();
        for(const {group:g,gap,action,i,priority} of auditEvidence){
          if(outstanding.checked&&!priority)continue;
          const key=JSON.stringify([i,g.title,g.requiredCredits]);
          const note=inp('text',prefs.pathChecks?.[key]||'',{placeholder:'记录课程替代、认定依据或待问事项',maxlength:320,
            'aria-label':g.title+' 的个人核对记录'});
          const keep=btn('保存备注',()=>{
            if(!active())return;
            const prev=prefs.pathChecks;
            if(key.length>1024||(!prev?.[key]&&Object.keys(prev||{}).length>=1000))return notifyUI('模块标识过长或备注超过 1000 条，未保存。');
            prefs.pathChecks={...prev};
            if(note.value.trim())prefs.pathChecks[key]=note.value.trim();
            else delete prefs.pathChecks[key];
            if(save())notifyUI('已保存到本账号');
            else prefs.pathChecks=prev;
          });
          auditList.append(el('details',{className:'learn-tools'},[
            node('summary',g.title+' · '+(gap===null?'学分不详':gap?'缺 '+gap+' 学分':'已达学分数')),
            help('认定 '+(g.earnedCredits||'—')+' / 要求 '+(g.requiredCredits||'—')+' · '+(g.gapNote||'无分项说明')+' · '+action),
            flex(note,keep)]));
        }
        if(!auditList.childElementCount)auditList.append(help(auditEvidence.length?'没有识别到缺口，仍需对照学校审核结果。':'未返回模块明细。'));
      }
      outstanding.onchange=reviewRules;
      auditBox.ontoggle=()=>{if(auditBox.open&&!auditList.childElementCount)reviewRules();};
      auditBox.append(label('只看缺口与待核实项',outstanding),auditList);
      const historyBar=el('details',{className:'learn-tools'},[
        node('summary','历史开课依据'),flex(choose,term,evidence),help('按课名和课号匹配，只记录实际查到的学期。历史开课只能参考，未查询和未命中均不等于停开。')]);
      historyBar.ontoggle=async()=>{
        if(!historyBar.open||term.options.length>1||state.mode==='offline')return;
        try{
          const list=termList.length?termList:await get('terms');
          if(!active())return;
          const current=termKey(state.calendarLabel || assistantTerm('本学期'));
          term.replaceChildren(new Option('选择历史学期',''),...list.filter(t=>termKey(t.label)<current)
            .map(t=>new Option(termKey(t.label),t.id)));
        }catch{if(active())message.textContent='暂时无法获取学期。';}
      };
      function draw(){
        report.replaceChildren();
        let path;
        try{
          path=module.graduationRoute(courses,{semesters:+periods.value,cap:+cap.value,start:+season.value,
            mode:mode.value,passed:degreeProof(),rules:prefs.prereqs,enrolled:[...enrolled],failed:[...failed],gap,history,
            groups:data.groups,exchange:+exchange.value,suspend:suspend.value,suspendAt:+suspendAt.value,
            repeat:repeat.value,seasonal:seasonal.checked,relaxUnknown:relax.checked,drop:drop.value});
        }catch(e){report.append(help(e.message));return;}
        const {nodes,result,baseline,shifted}=path;
        const scenarios=box('learn-grid');
        const metrics=stats([['总学分缺口',gap??'未知'],['模拟新增',result.total],['推演后仍缺',result.short??'待核实'],
          ['未排入的必修与先修',result.requiredLeft+' 门']]);
        if(result!==baseline)report.append(box('learn-alert',node('b','情景对照 · 仅改变估算'),
          help('推演期末缺口 '+(baseline.short??'未知')+' → '+(result.short??'未知')+' 分，未排必修及先修 '+
            baseline.requiredLeft+' → '+result.requiredLeft+' 门。'+
            (shifted.length?'推迟或无法安排 · '+shifted.map(r=>r.course.name).join('、'):'未发现可确认的延迟。'))));
        report.append(metrics);
        if(result.electives.length||result.review.length){
          const unmet=result.electives.filter(g=>g.projected<g.count||g.projectedCredits<g.credits);
          report.append(el('details',{className:'learn-tools'},[
            node('summary','选修认定推演 · '+unmet.length+' 组仍有缺口 · '+result.review.length+' 组待核对'),
            help('按课程所属的直接分组模拟，学分上限仅影响预计认定分，不减少排课负担。跨组或复合条件需人工核对。'),
            ...result.electives.map(g=>line(g.title,'已修 '+g.initial+' 门 · 预计 '+g.projected+' 门'+
              (g.count?' / 至少 '+g.count+' 门':'')+' · 认定 '+g.initialCredits+' → '+g.projectedCredits+
              (g.credits?' / '+g.credits:'')+' 学分'+(g.cap!=null?' · 上限 '+g.cap+' 分':''),
              node('b',unmet.includes(g)?'仍需补足':'已达识别条件'))),
            ...result.review.map(title=>line(title,'无法唯一判定，需按学校规则核对'))]));
        }
        if(result.current.length)report.append(help('假设本学期通过 · '+result.current.map(r=>r.course.name).join('、')));
        const uncovered=result.terms.flatMap(t=>t.rows).filter(r=>r.uncertain).length;
        const audit=(data.groups||[]).filter(g=>creditDiff(numeric(g.requiredCredits),numeric(g.earnedCredits))>0);
        report.append(box('learn-alert',node('b','毕业风险核对'),help([
          result.requiredLeft?'存在未排入的必修、重修或其先修':'仍需复核必修范围',
          result.short>0?'模拟学分不足':'核对各模块认定及选修上限',
          uncovered?'假设无先修 '+uncovered+' 门':'',
          audit.length?'当前有学分缺口的模块 · '+audit.slice(0,5).map(g=>g.title).join('、'):''
        ].filter(Boolean).join('。'))));
        for(const [i,t] of result.terms.entries()){
          const courses=box('learn-rows');
          for(const r of t.rows){
            const record=r.history.some(h=>h.endsWith('-'+t.season))?'同学期曾开设':r.history.length?'仅查到其他学期':'开课待核实';
            courses.append(line(r.course.name,[r.need+' 分',r.retake||r.key===repeat.value?'重修':'',record,r.uncertain?'假设无先修':''].filter(Boolean).join(' · '),
              btn('查班次',()=>{modal.close();const b=$('openSelection');b.dataset.course=r.course.name;b.click();})));
          }
          scenarios.append(box('learn-block',node('b','后续第 '+(i+1)+' 学期 · '+t.load+' 学分'),
            help('对应学年第 '+t.season+' 学期'),t.rows.length?courses:help(t.away?'计划交换 · 不排本校课程':'无可排课程或已达到目标。')));
        }
        const graph=box('learn-rows');
        const urgent=nodes.filter(r=>result.taken.get(r.key)!==0 && result.latest.get(r.key)===1);
        if(urgent.length)report.append(box('learn-alert',node('b','只剩下一学期可安排'),
          help(urgent.map(r=>r.course.name).join('、')+'。按必修先修链和开课假设推算，请核对选课资格。')));
        graph.append(help('最晚学期按必修先修链倒推，考虑停开与交换，不预留其他课程占用的学分和时间。'));
        for(const r of nodes){
          const k=result.taken.get(r.key);
          const destination=k===0?'本学期':k?'后续第 '+k+' 学期':'尚未排入';
          const before=node('span',r.rule||'先修要求待核实');
          const after=node('b',r.course.name);
          graph.append(box('learn-edge',before,node('span','→'),after,
            node('small',destination+(k===0?'':result.latest.get(r.key)?' · 最晚后续第 '+result.latest.get(r.key)+' 学期':' · 无可确认窗口')+(r.history.length?' · 曾开设 '+r.history.join('、'):''))));
        }
        report.append(scenarios,el('details',{className:'learn-tools'},[
          node('summary','先修关系图 · '+nodes.length+' 门'),graph]),
          el('details',{className:'learn-tools'},[node('summary','未排入与风险依据 · '+result.missing.length+' 门'),
            ...result.missing.map(r=>line(r.course.name,r.blocked+' · '+(r.rule||'先修要求待核实')))]));
      }
      settings.append(flex(label('剩余学期',periods),label('学分上限',cap),season,mode),
        flex(drop,label('可假设未知先修为无',relax)),auditBox,constraints,experiments,historyBar,message);
      for(const f of [mode,season,relax,suspend,suspendAt,exchange,cap,seasonal])f.onchange=draw;
      drop.onchange=()=>{if(drop.value===repeat.value)repeat.value='';draw();};
      repeat.onchange=()=>{if(repeat.value===drop.value)drop.value='';draw();};
      periods.onchange=()=>{scenarioPeriods();draw();};
      entries();
      wrap.replaceChildren(flex(btn('返回学业规划',()=>open('degree')),btn('课程知识库',()=>open('knowledge'))),
        help('从下一学期起推演。先勾选在修与重修，未知先修默认不排，可在「未修清单」修正规则。所有估算均假定按时通过，学分按课程汇总，不能替代学校毕业审核。'),settings,report);
      draw();
    }catch{if(active())status.textContent='无法读取培养方案，请刷新后再试。';}
  };
`;
