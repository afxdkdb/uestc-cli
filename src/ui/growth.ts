export const growth = String.raw`
  const growthTracks={
    research:['科研','项目 论文阅读 文献笔记 实验 模型训练 组会 成果','计划中 进行中 待复核 已完成'],
    contest:['竞赛','赛事 报名 任务 分工 参赛材料 答辩','待报名 已报名 准备中 已提交 已完成'],
    school:['升学','目标院校 往年要求 保研 考研 英语四六级 夏令营 预推免 申请材料','收集信息 准备中 已提交 已完成'],
    job:['就业','企业 简历版本 实习投递 笔试 面试 复盘','待投递 已投递 面试中 已录用 已结束'],
    notice:['通知','报名 材料 截止 活动','待核对 准备中 已提交 已完成']
  };
  const growthClosed=r=>growthTracks[r.track][2].split(' ').slice(-1)[0]===r.stage||r.stage==='已录用';
  function growthTimeline(rows){
    const first=rows.reduce((d,r)=>d<r.start?d:r.start,nowDay);
    const last=rows.reduce((d,r)=>d>r.due?d:r.due,nowDay);
    const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
    const span=days(first,last)+1;
    return rows.map(r=>({r,left:100*days(first,r.start)/span,width:100*(days(r.start,r.due)+1)/span}));
  }
  function savePersonal(key,value){
    const prev=prefs[key];prefs[key]=value;
    if(save()||!owner)return true;
    if(prev===undefined)delete prefs[key];else prefs[key]=prev;
    return false;
  }
  function growthEditor(track, record, after){
    const account=owner;
    const [,types,stages]=growthTracks[track], r=record||{};
    const list=(s,chosen)=>select(s.split(' ').map(k=>[k,k]),chosen||s.split(' ')[0],s===types?'事项类型':'阶段');
    const field=(s,h,max=120)=>inp('text',s||'',{placeholder:h,maxlength:max});
    const title=field(r.title,'如 申请材料初稿'),project=field(r.project,'项目、院校或公司'),who=field(r.who,'成员昵称');
    const kind=list(types,r.kind),stage=list(stages,r.stage);
    const start=inp('date',r.start||nowDay),due=inp('date',r.due||r.start||nowDay),time=inp('time',r.time||'18:00');
    const note=el('textarea',{rows:3,maxlength:3000,placeholder:'实验参数、结果、成绩、复盘或材料出处，勿填写密码或证件号码'});
    note.value=r.note||'';
    const url=field(r.url,'https://github.com/… 或资料链接',500);
    const needed=el('textarea',{rows:3,maxlength:1500,placeholder:'每行一项，如成绩单、证明材料。在列表里逐项打勾。'});
    needed.value=(r.check||[]).map(c=>c.name).join('\n');
    const msg=el('div',{role:'status',className:'desk-help'});
    const submit=btn('保存记录',()=>{
      if(account!==owner||layout.private)return;
      const check=[...new Set(needed.value.split('\n').map(x=>x.trim()).filter(Boolean))];
      if(!title.value.trim()||!examDate(start.value)||!examDate(due.value)||due.value<start.value||!validTime(time.value)||check.length>30){
        msg.textContent='请填写名称、有效的起止日期和时间，清单最多 30 项。';return;
      }
      let href='';
      if(url.value.trim()){
        try{const link=new URL(url.value.trim());
          if(link.protocol!=='https:'||link.username||link.password||link.href.length>500)throw Error();
          href=link.href;
        }catch{msg.textContent='请提供不含登录信息的 HTTPS 链接。';return;}
      }
      const saved={id:r.id||crypto.randomUUID(),title:title.value.trim(),track,stage:stage.value,kind:kind.value,
        project:project.value.trim(),who:who.value.trim(),start:start.value,due:due.value,time:time.value,note:note.value.trim(),
        check:check.map(name=>({name,done:!!((prefs.growth||[]).find(x=>x.id===r.id)||r).check?.find(c=>c.name===name)?.done})),url:href};
      const rows=prefs.growth||[];
      if(!r.id&&rows.length>=400){msg.textContent='最多保存 400 条，请先整理已完成事项。';return;}
      if(r.id&&!rows.some(e=>e.id===r.id)){msg.textContent='记录已改变，请重新打开。';return;}
      if(savePersonal('growth',r.id?rows.map(t=>t.id===r.id?saved:t):[saved,...rows]))after();
    },'primary');
    return box('pulse-form',label('所属分组',project),label('名称',title),label('类型',kind),label('阶段',stage),label('负责人',who),
      label('资料或仓库链接',url),label('开始',start),label('截止',due),label('时间',time),label('记录与复盘',note),
      label('材料与子任务',needed),flex(submit,btn('取消',after)),msg);
  }
  panels.growth=(q={})=>{
    if(layout.private){main.append(help('退出隐私模式后查看成长档案。'));return;}
    const track=Object.hasOwn(growthTracks,q?.track)?q.track:'research', account=owner;
    const tabs=box('pulse-tabs'),header=box('pulse-head'),edit=box('pulse-edit'),viewRows=box('pulse-rows');
    for(const [key,[name]] of Object.entries(growthTracks)){
      const b=btn(name,()=>open('growth',{track:key}));b.setAttribute('aria-pressed',String(key===track));tabs.append(b);
    }
    const search=inp('search','',{placeholder:'筛选项目、成员或关键字','aria-label':'筛选成长记录'});
    const visibility=select([['all','全部阶段'],['active','进行中'],['late','已逾期'],['missing','材料不齐'],['done','已结束']],'all','筛选状态');
    const item=btn('新增'+growthTracks[track][0]+'记录',()=>showEdit(),'primary');
    function showEdit(record){
      edit.replaceChildren(growthEditor(track,record,()=>{edit.replaceChildren();draw();}));
      edit.querySelector('input')?.focus();
    }
    function draw(){
      if(owner!==account||layout.private)return;
      const all=(prefs.growth||[]).filter(t=>t.track===track);
      const rows=all.filter(r=>[r.title,r.project,r.who,r.note,r.kind].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())&&
        ({all:true,active:!growthClosed(r),late:!growthClosed(r)&&r.due+r.time<nowDay+nowTime,missing:r.check.some(c=>!c.done),done:growthClosed(r)})[visibility.value])
        .sort((a,b)=>(a.due+a.time).localeCompare(b.due+b.time));
      const pending=all.filter(r=>!growthClosed(r));
      header.replaceChildren(box('',node('small',growthTracks[track][0]+' · 个人工作台'),node('h3',pending.length+' 项进行中'),
        node('span','7 天内截止 '+pending.filter(r=>r.due>=nowDay&&r.due<=dayShift(nowDay,6)).length+' 项 · 已结束 '+(all.length-pending.length)+' 项')),item);
      viewRows.replaceChildren();
      if(!rows.length)viewRows.append(box('pulse-empty',icon('book'),node('strong',all.length?'没有符合条件的记录':'记录第一项'+growthTracks[track][0]+'计划'),
        help(growthTracks[track][1].split(' ').join(' · '))));
      for(const {r,left,width} of growthTimeline(rows)){
        const lineTrack=box('pulse-range',node('i',''));
        Object.assign(lineTrack.firstChild.style,{marginLeft:left+'%',width:width+'%'});
        const del=btn('移除',async()=>{
          if(await askConfirm('移除这条记录？','已加入日程的事项将保留。','移除',true)&&owner===account&&!layout.private){
            if(savePersonal('growth',prefs.growth.filter(t=>t.id!==r.id))){edit.replaceChildren();draw();}
          }
        });
        const buttons=flex(btn('编辑',()=>showEdit(r)),del);
        if(r.url)buttons.prepend(serviceLink('打开资料',r.url));
        const name=r.kind+' · '+r.title;
        if(!growthClosed(r))buttons.prepend(btn('加入日程',()=>open('reviewTask',(prefs.tasks||[]).find(t=>t.name===name&&t.date===r.due&&t.from===r.time)||
          {kind:'作业',date:r.due,from:r.time,to:r.time,name})));
        const count=r.check.filter(c=>c.done).length;
        const card=box('pulse-row',line(r.title,[r.project,r.kind,r.who,r.stage,r.check.length?count+'/'+r.check.length+' 项已备齐':''].filter(Boolean).join(' · '),buttons),
          lineTrack,node('small',r.start+' 至 '+r.due+' '+r.time));
        if(r.note)card.append(node('p',r.note));
        for(const c of r.check){
          const b=inp('checkbox','');b.checked=c.done;
          b.onchange=()=>{if(account!==owner||layout.private)return;
            savePersonal('growth',prefs.growth.map(t=>t.id===r.id?{...t,check:t.check.map(e=>e.name===c.name?{...e,done:b.checked}:e)}:t));draw();};
          card.append(label(c.name,b));
        }
        viewRows.append(card);
      }
    }
    search.oninput=visibility.onchange=draw;
    main.append(box('pulse-panel desk-sensitive',tabs,header,edit,flex(search,visibility,btn('保研与奖学金',()=>open('degree')),btn('待办中心',()=>open('todos'))),viewRows,
      help('条带按当前列表的起止日期绘制。项目和分工保存在本机，加入日程需单独确认。')));
    draw();if(q?.record)showEdit(q.record);
  };
  function noticeClues(n){
    const body=String(bodies.get(n.key)||'').slice(0,24000);
    const chunks=body.split(/[。\n；]/).map(t=>t.trim()).filter(Boolean);
    const info=[[/报名|申请时间/,'报名'],[/对象|参赛条件|资格/,'资格'],[/材料|附件|提交|证明/,'材料'],[/联系方式|联系人|主办|承办/,'联系']];
    const hints=info.map(([pattern,key])=>[key,chunks.find(s=>pattern.test(s))?.slice(0,180)]).filter(pair=>pair[1]);
    const list=chunks.filter(s=>/材料|附件|提交|证明/.test(s)).slice(0,8).map(s=>({name:s.slice(0,100),done:false}));
    return {note:hints.map(([k,s])=>k+' · '+s).join('\n'),check:list};
  }
`;
