export const assistantThreads = String.raw`
    // Only previous approved model exchanges are eligible. Local facts, files and plans stay out.
    let turns=[],replyCache=null;
    function resetTurns(){
      turns=[];replyCache=null;
    }
    function saveTurn(q,a){
      if(!q||!a||!owner||layout.private||state.mode||secretLine.test(q)||secretLine.test(a))return;
      turns=[...turns.slice(-3),{q,a}];
    }
    function threadProperties(rows,key,patch){
      let found=false;
      const next=rows.map(r=>{
        if((r.thread||'legacy')!==key)return r;
        found=true;return {...r,...patch};
      });
      return found?next:null;
    }
    function modifyThread(key,patch){
      const account=owner,id=historyVersion;
      const live=()=>account&&account===owner&&!state.mode&&!layout.private&&prefs.chatRemember&&id===historyVersion;
      if(!live())return;
      writing=writing.catch(()=>{}).then(async()=>{
        if(!live())return;
        const k=historyKey(account),rows=threadProperties(retained(await readHistory(account)),key,patch);
        if(!rows||!live())return;
        const value=await sealDeviceSettings(k,rows);
        if(live())await deviceConfigStore(k,{value});
      }).catch(()=>{if(live())memoryState.textContent='保存对话信息失败，请检查本机存储。';});
      showSaved();
    }
    function threadControls(key,items){
      const first=items[0],title=inp('text',first.caption||'',{maxlength:40,placeholder:'对话名称','aria-label':'对话名称'});
      const course=inp('text',first.topic||'',{maxlength:40,placeholder:'所属课程（可选）','aria-label':'对话所属课程'});
      return box('helper-thread-edit',title,course,flex(
        btn('保存名称与课程',()=>{
          if(secretLine.test(title.value+course.value))return notifyUI('请勿填写登录信息。');
          modifyThread(key,{caption:title.value.trim().slice(0,40),topic:course.value.trim().slice(0,40)});
        }),
        btn(first.pinned?'取消置顶':'置顶',()=>modifyThread(key,{pinned:!first.pinned}))));
    }
    function renderSourceLinks(answer,parts,docs){
      for(const [index,part] of parts.entries()){
        const doc=docs[index];
        if(!doc||!part.snippets?.length)continue;
        const excerpt=help('点开出处后可在本机核对全文。');
        const chips=box('helper-source-chips');
        for(const item of part.snippets){
          chips.append(btn(item.ref,()=>{
            excerpt.textContent=doc.passages[item.index]?.text||'暂无原文。';
            excerpt.scrollTop=0;
          }));
        }
        answer.append(el('details',{className:'helper-references helper-source'},[
          node('summary',part.title+' · '+doc.name+' · '+part.snippets.length+' / '+part.total+' 段'+
            (part.matched?'':' · 无直接匹配，按位置抽样')),chips,excerpt]));
      }
    }
    let threadKey='', files=[], attachmentsVersion=0;
    const discardFiles=()=>{
      files=[];attachmentsVersion++;fileList.replaceChildren();fileList.hidden=true;
      chooser.value='';attach.disabled=false;
    };
    function newThread(rows=[],id=''){
      generation++;reading?.abort();reading=null;
      resetTurns();threadKey=id; discardFiles(); messages.replaceChildren();
      send.disabled=false;stopAnswer.hidden=true;send.hidden=false;
      question.value='';showPage('chat',false);showThread(false);
      let previous;
      for(const r of rows.slice(0,24).reverse()){
        if(r.contextAllowed&&previous?.who==='我')saveTurn(previous.text,r.text);
        say(r.who,r.text,[],false);previous=r;
      }
      question.focus();
    }
    function removeThread(key){
      const account=owner;
      const current=()=>account===owner && !layout.private && prefs.chatRemember;
      if(!current()||!confirm('删除这组对话在本机保存的所有消息？'))return;
      if((threadKey||'legacy')===key)newThread();
      writing=writing.catch(()=>{}).then(async()=>{
        if(!current())return;
        const next=(await readHistory(account)).filter(r=>(r.thread||'legacy')!==key);
        const k=historyKey(account),value=next.length?await sealDeviceSettings(k,next):null;
        if(current())await deviceConfigStore(k,{value});
      }).catch(()=>{if(current())memoryState.textContent='删除失败，请检查本机存储。';});
      showSaved();
    }
    const chooser=inp('file','',{accept:'.docx,.pptx,.pdf,.txt,.md,.jpg,.jpeg,.png,.webp',multiple:true,'aria-label':'选择问答资料'});
    chooser.hidden=true;
    const attach=action('添加资料','book',()=>chooser.click());
    const fileList=box('helper-file-list');
    fileList.hidden=true;
    const stopAnswer=btn('停止生成',()=>{
      if(!reading)return;
      reading.abort();reading=null;generation++;
      send.hidden=false;send.disabled=false;stopAnswer.hidden=true;
      messages.querySelectorAll('.helper-pending').forEach(n=>n.remove());
      say('本地提示','已停止生成。已处理的内容仍可能计费。',[],false);
    },'helper-stop');
    stopAnswer.hidden=true;
    const startChat=action('新对话','plus',()=>newThread());
    function drawFiles(){
      fileList.replaceChildren();fileList.hidden=!files.length;
      for(const f of files){
        const remove=btn(f.name+' ×',()=>{files=files.filter(x=>x!==f);drawFiles();});
        remove.title='移除 '+f.name;fileList.append(remove);
      }
    }
    chooser.onchange=async()=>{
      const selected=Array.from(chooser.files||[]);
      chooser.value='';
      if(!selected.length||layout.private||!owner||reading)return;
      if(files.length+selected.length>4||selected.some(f=>f.size>12*1024*1024))return notifyUI('最多同时使用 4 份资料，每份不超过 12 MB。');
      const seq=++attachmentsVersion,account=owner;
      const ready=()=>seq===attachmentsVersion&&account===owner&&!layout.private;
      attach.disabled=true;
      try{
        const module=await feature('degree');
        const parsed=[];
        for(const file of selected){
          if(!ready())return;
          const passages=await module.readLearningFile(file.name,await file.arrayBuffer());
          if(!passages.length)throw Error();
          parsed.push({name:file.name,passages});
        }
        if(ready()){files.push(...parsed);drawFiles();question.focus();}
      }catch{if(ready())notifyUI('读取失败。请改用文本型 PDF、Office 文档、Markdown 或纯文本。');}
      finally{if(ready())attach.disabled=false;}
    };
    function evidence(q){
      return rankAssistantFiles(files,q);
    }
    function recordUsage(row,reply){
      const u=reply?.usage;
      if(!u||!row||!owner||layout.private||state.mode||!prefs.modelCalls?.includes(row))return;
      if(assistantUsageReceipt(prefs,row,u))save();
    }
`;
