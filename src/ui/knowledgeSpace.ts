/** All views stay inside the active account and course closure of knowledgeView. */
export const knowledgeSpace=String.raw`
        const refs=new Map(data.files.map(f=>[f.id,new Map(f.passages.map(p=>[p.ref,p.text]))]));
        const noteOf=c=>data.reflections?.[c.id]||{};
        const hasQuestion=c=>noteOf(c).flag==='question';
        const flags=()=>cards.filter(hasQuestion);
        function citation(c){
          const id=c.file||c.id.split('-')[0];
          const passage=refs.get(id)?.get(c.ref);
          const contents=box('learn-source');
          const disclosure=el('details',{className:'learn-citation'},[node('summary',metadata(c)),contents]);
          disclosure.ontoggle=()=>{
            if(!disclosure.open||contents.childElementCount)return;
            contents.append(node('p',passage||'未找到本段，请重新打开课程资料。'));
            const prereqs=module.prerequisiteCards(c,allCards);
            if(prereqs.length){
              contents.append(node('strong','建议先读'),help('根据此前知识点在材料中的字面引用匹配。'));
              for(const base of prereqs)contents.append(el('details',{className:'learn-citation'},[
                node('summary',base.answer+' · '+metadata(base)),node('p',refs.get(base.id.split('-')[0])?.get(base.ref)||base.source)]));
            }
          };
          return disclosure;
        }
        function annotate(c,onUpdated){
          const current=noteOf(c);
          const flag=select([['','未标记'],['question','有疑问'],['understood','已理解']],current.flag||'','学习标记');
          const guide=help('');
          const reason=select([['','未标注错因'],...Object.entries(module.errorGuides).map(([k,v])=>[k,v[0]])],
            current.reason||'','错因分类');
          const update=()=>{guide.textContent=module.errorGuides[reason.value]?.[1]||'';};
          reason.onchange=update;
          update();
          const note=help('');
          note.setAttribute('role','status');
          const saveNote=btn('保存标记',async()=>{
            if(!saveNote.isConnected||!active()||saving)return;
            const reflection={at:Math.max(Date.now(),(noteOf(c).at||0)+1),flag:flag.value,reason:reason.value};
            const delta={[c.id]:reflection};
            saveNote.disabled=flag.disabled=reason.disabled=true;
            const ok=await saveLibrary({...data,reflections:{...data.reflections,...delta}},{action:'checkpoint',reflections:delta});
            saveNote.disabled=flag.disabled=reason.disabled=false;
            if(!ok)return void(note.textContent='未保存，请核对上方提示。');
            note.textContent=temporary?'仅本页暂存':'已保存，后续练习将据此调整顺序和间隔。';
            onUpdated?.();
          });
          const controls=flex(flag);
          if(data.marks[c.id]?.wrong)controls.append(reason);
          controls.append(saveNote);
          return box('learn-note',controls,guide,note);
        }
        function paperTrends(){
          const section=el('details',{className:'learn-tools'},[node('summary','历年卷对比 · '+templates.length+' 份')]);
          const comparison=module.paperComparison(templates);
          if(!comparison.length){
            section.append(help('请导入历年试卷，并核对题型、总题数与每题分值是否写在同一行。'));
          }else{
            const grid=box('learn-grid');
            const max=Math.max(...comparison.flatMap(row=>row.values.map(v=>v?.points||0)),1);
            for(const row of comparison){
              const chart=box('learn-block',node('strong',module.questionNames[row.kind]));
              for(const [i,v] of row.values.entries()){
                const name=templates[i].name;
                chart.append(line(name,v?v.count+' 题 · '+v.points+' 分':'未识别'));
                if(v)chart.append(el('progress',{max,value:v.points,'aria-label':name+' '+v.points+' 分'}));
              }
              grid.append(chart);
            }
            section.append(help('按资料导入顺序比较各题型分值。未识别的部分不计为零分。'),grid);
          }
          return section;
        }
        function studyHeader(plan,tools,options,coach){
          const heading=node('h3',course.courseName);
          const overview=box('learn-overview',heading);
          const description=help('');
          function update(){
            const read=cards.filter(c=>noteOf(c).flag==='understood').length;
            description.textContent='已理解 '+read+' 项 · 有疑问 '+flags().length+' 项 · 到期 '+due.length+' 题';
          }
          update();
          const navigation=flex();
          for(const [name,target] of [['课程资料',upload],['学习地图',coach],['期末复习',plan],['模拟出卷',options],['错题与原文',tools]]){
            const jump=btn(name,()=>{
              if(target.tagName==='DETAILS')target.open=true;
              target.scrollIntoView({block:'start'});
              (target.querySelector('summary,button,input,select')||target).focus({preventScroll:true});
            });
            navigation.append(jump);
          }
          overview.append(description,navigation);
          return {overview,update};
        }
`;
