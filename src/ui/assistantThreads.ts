export const assistantThreads = String.raw`
    // A thread is local display history. Only the current question and approved evidence can leave it.
    let threadKey='', files=[], attachmentsVersion=0;
    const discardFiles=()=>{
      files=[];attachmentsVersion++;fileList.replaceChildren();fileList.hidden=true;
      chooser.value='';attach.disabled=false;
    };
    function newThread(rows=[],id=''){
      generation++;reading?.abort();reading=null;
      threadKey=id; discardFiles(); messages.replaceChildren();
      send.disabled=false;stopAnswer.hidden=true;send.hidden=false;
      question.value='';showPage('chat',false);showThread(false);
      for(const r of rows.slice(0,24).reverse())say(r.who,r.text,[],false);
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
      const tokens=Array.from(new Set(q.toLowerCase().match(/[a-z\d]{2,}|[\u4e00-\u9fff](?=[\u4e00-\u9fff])/g)||[]));
      return files.map((file,i)=>{
        const ranked=file.passages.map((p,n)=>{
          const text=p.text.toLowerCase();
          return {p,n,hits:tokens.reduce((sum,t)=>sum+Number(text.includes(t)),0)};
        }).sort((a,b)=>b.hits-a.hits||a.n-b.n);
        const lines=ranked.slice(0,3).sort((a,b)=>a.n-b.n).map(({p,n})=>
          '['+(p.ref||'第 '+(n+1)+' 段')+'] '+p.text.slice(0,Math.floor(870/files.length)));
        return {title:'资料 '+(i+1),text:lines.join('\n'),share:true};
      });
    }
    function recordUsage(row,reply){
      const u=reply?.usage;
      if(!u||!row||!owner||layout.private||state.mode||!prefs.modelCalls?.includes(row))return;
      row.input=u.input;row.output=u.output;save();
    }
`;
