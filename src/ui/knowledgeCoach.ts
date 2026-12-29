/** Course study plan uses only the active term's explicitly matched exam and the all-term free slots. */
export const knowledgeCoach = String.raw`
        const coach=box('learn-list');
        const plan=el('details',{className:'learn-tools'},[node('summary','期末复习 · 按考试日分配复习任务')]);
        const chapterRows=Array.from(grouped,([id,items])=>{
          const reduced=module.chapterScore(items,data.marks,nowDay);
          const title=chapters.get(id)||'其他章节';
          return {id,name:title.includes(' · ')?title.split(' · ').slice(1).join(' · '):title,title,
            ...reduced,count:items.length,wrong:reduced.missing};
        }).sort((a,b)=>(a.value??-1)-(b.value??-1)||b.wrong-a.wrong);
        if(allCards.length){
          const roadmap=el('details',{className:'learn-tools',open:true},[node('summary','知识掌握地图 · '+chapterRows.length+' 章')]);
          const map=box('learn-map');
          let limit=0;
          const pageBtn=btn('再看 6 章',nextChapters);
          function nextChapters(){
            for(const row of chapterRows.slice(limit,limit+6)){
              const pick=btn(row.title,()=>{chapter=row.id;draw();},'learn-map-title');
              const bar=el('progress',{max:100,value:row.value??0,'aria-label':row.title+' 掌握度'});
              const tile=box('learn-concept',pick,
                flex(node('b',row.value===null?'未练习':row.value+'%'),node('small',row.advice)),
                bar,node('small','已练 '+row.seen+' / '+row.count+' 题 · 覆盖 '+row.coverage+'%'));
              tile.dataset.level=row.value===null?'idle':row.value<60?'weak':row.value<85?'mid':'good';
              map.append(tile);
            }
            limit+=6;pageBtn.hidden=limit>=chapterRows.length;
          }
          nextChapters();
          roadmap.append(map,pageBtn,help('点击章节名选中本章。未练知识点暂计 0，综合答对率、连续正确、复习间隔和材料难度估算。仅用于安排复习。'));
          const focus=focusControls(courseId,course.courseName);
          coach.append(roadmap,focus);
          const topicsPanel=el('details',{className:'learn-tools'},[node('summary','历年考点与学习提纲')]);
          const types=['背诵','理解','计算','应用'];
          const topicCards=cards.map(c=>({c,count:topics.get(c.answer.normalize('NFKC').toLowerCase().replace(/\s+/g,''))?.size||0}))
            .sort((a,b)=>b.count-a.count);
          topicsPanel.append(stats(types.map(t=>[t,cards.filter(c=>module.learningType(c.source)===t).length+' 项'])),
            help(templates.length?'已识别 '+templates.length+' 份试卷。按词条在不同卷名中的字面命中计数，不能预测试题。':
              '导入时选择「历年试卷」，即可按原文词条统计出现频次。'));
          let pageIndex=0;
          const list=box('learn-rows');
          const nextTopic=btn('继续看提纲',moreTopics);
          function moreTopics(){
            for(const {c,count} of topicCards.slice(pageIndex,pageIndex+8)){
              list.append(el('details',{className:'learn-tools'},[
                node('summary',module.learningType(c.source)+' · '+c.answer+(count?' · '+count+' 份试卷':'')),
                node('p',c.source),citation(c)]));
            }
            pageIndex+=8;nextTopic.hidden=pageIndex>=topicCards.length;
          }
          topicsPanel.ontoggle=()=>{if(topicsPanel.open&&!pageIndex)moreTopics();};
          topicsPanel.append(list,nextTopic);
          coach.append(topicsPanel,paperTrends());
          const daily=select([60,90,120,180,240,300,360,480].map(n=>[n,n+' 分钟']),180,'每日复习上限');
          const replace=inp('checkbox','');
          replace.disabled=Boolean(chapter);
          const prefix='study:'+courseId+':';
          const whenExam=inp('date',dayShift(nowDay,7),{min:nowDay,max:dayShift(nowDay,180)});
          const hour=inp('time','09:00');
          const duration=select([25,45,50,60,90].map(n=>[n,n+' 分钟']),rememberedStudy().minutes||45,'每次时长');
          const times=inp('number',Math.min(chapterRows.length+2,15),{min:1,max:40});
          const actual=()=>{
            if(course===general||state.examScope?.term&&String(state.examScope.term)!==String(term))return [];
            return (state.exams||[]).filter(e=>{
              const code=gradeText(course.courseCode||course.courseId).split('.')[0];
              const test=gradeText(e.courseCode).split('.')[0];
              return code&&test?code===test:gradeText(e.courseName)===gradeText(course.courseName);
            }).map(toExam).filter(e=>e.day&&e.start&&when(e.day,e.start)>Date.now());
          };
          const matches=actual();
          const hint=help('未唯一匹配考试，日期默认一周后。请先确认时间。');
          let link;
          if(matches.length===1){
            const exam=matches[0];
            whenExam.value=exam.day;hour.value=exam.start;link=examKey(exam);
            hint.textContent='已匹配 '+exam.courseName+'。手动更改时间将改为独立计划。';
          }
          const preview=box('learn-rows');
          previewIntent=draft=>{
            const date=dayShift(nowDay,draft.days);
            const match=matches.length===1&&matches[0].day===date?matches[0]:null;
            whenExam.value=date;
            hour.value=match?.start||'09:00';
            link=match?examKey(match):undefined;
            if(!Array.from(daily.options).some(item=>+item.value===draft.minutes))
              daily.add(new Option(draft.minutes+' 分钟',String(draft.minutes)));
            daily.value=String(draft.minutes);
            duration.value=String([60,45,50,25].find(n=>draft.minutes%n===0)||(draft.minutes>=45?45:25));
            times.value=String(Math.min(40,draft.days*Math.floor(draft.minutes/+duration.value)));
            hint.textContent=course.courseName+' · '+date+' · 每日最多 '+draft.minutes+' 分钟。'+
              (match?'已匹配考表。':'使用独立日期，默认 09:00，请核对考表。')+' 每批最多 40 次。';
            plan.open=true;
            build();
            plan.scrollIntoView({block:'start'});
          };
          promptBox.oninput=()=>{preview.replaceChildren();hint.textContent='';feedback.textContent='';};
          const selected=chapter?chapterRows.filter(r=>r.id===chapter):chapterRows;
          function build(){
            preview.replaceChildren();
            if(!whenExam.value||!hour.value||!whenExam.validity.valid||!hour.validity.valid||!times.value||!times.validity.valid||
              when(whenExam.value,hour.value)<=Date.now())return void preview.append(help('请选择未来半年内的时间及 1–40 次复习。'));
            const source=planningRows();
            const stamp=JSON.stringify(prefs.tasks||[]);
            const exam={day:whenExam.value,start:hour.value};
            const all=prefs.tasks||[];
            const old=replace.checked&&!chapter?all.filter(t=>t.kind==='复习'&&typeof t.generated==='string'&&
              t.generated.startsWith(prefix)&&!t.done&&!t.subtasks?.length&&!t.dependsOn?.length&&
              !all.some(r=>r.dependsOn?.includes(t.id))&&!(when(t.date,t.from)<=Date.now()&&when(t.date,t.to)>Date.now())):[];
            const ignore=new Set(old.map(t=>t.id));
            const slots=chooseSessions(studyBlocks(exam,undefined,ignore),+duration.value,+times.value,+daily.value);
            const route=module.reviewRoute(selected,grouped,data.marks,data.reflections||{},topics,nowDay,slots.length);
            const names=route.map(r=>chapters.get(r.chapter).split(' · ').slice(1).join(' · ')||r.card.name);
            if(!names.length)return void preview.append(help('暂时没有可用时段或知识点。请核对目标日期、时长和学习范围。'));
            const generated=prefix+crypto.randomUUID();
            const tasks=slots.map((s,i)=>({...s,generated,studyCard:route[i].card.id,kind:'复习',done:false,name:(course.courseName+' · '+names[i]).slice(0,90),
              id:crypto.randomUUID(),...(link?{exam:link}:{})}));
            preview.append(help('空档可排 '+tasks.length+' / '+times.value+' 次。按章节题量、错题和掌握度分配。确认后课程名和章节名将写入个人日程。'));
            if(old.length)preview.append(help('将替换本课 '+old.length+' 条未完成自动安排。已完成、进行中、存在依赖的项目会保留。'));
            const previewRev=data;
            tasks.forEach((t,i)=>{
              const {chapter,card,hits}=route[i];
              const intro=module.errorGuides[noteOf(card).reason]?.[1]||'先复述概念，再做一组章节练习。';
              preview.append(box('learn-block',line(t.date+' · '+t.from+'–'+t.to,card.answer+' · '+intro+
                (hits?' · 命中 '+hits+' 份历年卷':''),btn('本章练习',()=>assemble(grouped.get(chapter),false,true))),citation(card)));
            });
            const confirmPlan=btn('确认加入日程',()=>{
              if(!active()||!confirmPlan.isConnected)return;
              if(previewRev!==data||planningRows()!==source||stamp!==JSON.stringify(prefs.tasks||[])||when(tasks[0].date,tasks[0].from)<=Date.now()||
                (link&&!actual().some(e=>examKey(e)===link&&e.day===exam.day&&e.start===exam.start))){
                preview.replaceChildren(help('日程或考试已变化，请重新核对。'));return;
              }
              if(old.length&&!confirm('确认替换预览中的 '+old.length+' 条旧安排？'))return;
              if(!writeTasks([...all.filter(t=>!ignore.has(t.id)),...tasks]))return;
              const snapshot=JSON.stringify(tasks);
              showQueue();
              preview.replaceChildren(help('已加入 '+tasks.length+' 项复习任务。'),btn('撤销本次排期',()=>{
                if(snapshot!==JSON.stringify(tasks)||!tasks.every(t=>prefs.tasks?.includes(t)))return void notifyUI('任务已变化，请前往日程逐一核对。');
                if(writeTasks([...prefs.tasks.filter(t=>!tasks.includes(t)),...old])){
                  showQueue();
                  preview.replaceChildren(help('已撤销本次计划。'));
                }
              }));
            },'primary');
            preview.append(confirmPlan);
          }
          for(const field of [whenExam,hour,duration,times,daily,replace])field.oninput=()=>{
            if(field===whenExam||field===hour)link=undefined;
            hint.textContent='';
            preview.replaceChildren();
          };
          const queue=box('learn-rows');
          function showQueue(){
            queue.replaceChildren();
            const rows=(prefs.tasks||[]).filter(t=>t.kind==='复习'&&typeof t.generated==='string'&&
              t.generated.startsWith(prefix)&&byId.has(t.studyCard)).sort((a,b)=>(a.date+a.from).localeCompare(b.date+b.from));
            if(!rows.length)return;
            queue.append(help('本课累计完成 '+rows.filter(t=>t.done).length+' / '+rows.length+' 次 · 最近三项待复习'));
            for(const t of rows.filter(t=>!t.done).slice(0,3)){
              const c=byId.get(t.studyCard);
              queue.append(line(c.answer,t.date+' · '+t.from+'–'+t.to,btn('开始练习',()=>assemble(grouped.get(c.chapter),false,true))),citation(c));
            }
          }
          showQueue();
          plan.append(hint,queue,flex(label('考试日期',whenExam),label('开始',hour),label('次数',times),duration,
            label('每日上限',daily)),label('替换本课未完成的自动安排（全部章节可选）',replace),
            help('按已选章节和本次每日时长上限安排。结合掌握度、疑问标记和历年卷词条匹配推荐原文。'),
            btn('预览每日计划',build,'primary'),preview);
          coach.append(plan);
        }
`;
