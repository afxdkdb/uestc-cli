export const pulse = String.raw`
  let lastScene='',briefOpen,briefFor='';
  function showBrief(strip,phase,lessons,next,exam){
    const home=$('view-today'), key=String(owner||state.mode)+'/'+nowDay;
    if(briefFor!==key){briefFor=key;briefOpen=layout.digest!==false&&read(owner+'-digest','')!==nowDay;}
    home.classList.toggle('pulse-light',!!layout.minimal);
    if(lastScene!==phase&&$('editHomeRegion')?.hidden!==false){
      lastScene=phase;
      const preset=layout.scenes?.[phase]||layout.scenes?.base;
      if(preset){Object.assign(layout,structuredClone(preset));tiles();drawDeck();}
    }
    const summary=el('details',{className:'pulse-summary desk-sensitive'});
    const deadlines=planningRows().filter(t=>!t.done&&t.kind==='作业'&&t.from&&when(t.date,t.from)>=Date.now()&&when(t.date,t.from)<=Date.now()+172800000);
    const growth=(prefs.growth||[]).filter(r=>!growthClosed(r)&&r.due<=dayShift(nowDay,6));
    const electricity=state.brief.power?.estimatedDaysRemaining;
    const upcoming=lessons.filter(e=>e.kind==='课程');
    const short=upcoming.length+' 节已知课程 · '+deadlines.length+' 项作业即将截止';
    const mini=btn(layout.minimal?'完整首页':'极简首页',()=>{layout.minimal=!layout.minimal;saveAppearance();renderIntelligence();});
    strip.lastElementChild?.matches('.desk-flex')?strip.lastElementChild.append(mini):strip.querySelector('.desk-flex')?.append(mini);
    const tile=(name,value,go)=>{
      const b=btn('',go,'pulse-link');b.append(node('small',name),node('strong',value),icon('chevron'));return b;
    };
    const grid=box('pulse-digest',
      tile('课程与出发',next?[next.from,next.name,departureOf(next)].filter(Boolean).join(' · '):'查看今日课表',()=>next?open('atlas',next.place):leaveFor('schedule')),
      tile('48 小时内截止',deadlines.length?deadlines[0].name+' 等 '+deadlines.length+' 项':todoSummary(),()=>open('todos')),
      tile('复习计划',exam?exam.date.slice(5)+' · '+exam.name:'查看复习日程',()=>open('revision')),
      tile('成长中心',growth.length?'临近或逾期 '+growth.length+' 项':'科研、竞赛与升学',()=>open('growth',growth[0]?{track:growth[0].track}:{})),
      tile('宿舍用电',Number.isFinite(electricity)?'预计还可用 '+electricity+' 天':'查看用电记录',()=>leaveFor('power')),
      tile('消费计划',prefs.budget?'月预算 ¥'+prefs.budget:'查看开支与预算',()=>leaveFor('bill')));
    const launchCounts=read(owner+'-launch-counts',{});
    const hot=Object.keys(layout.recommend===false?{}:launchCounts).filter(k=>quickDestinations.includes(k)).sort((a,b)=>launchCounts[b]-launchCounts[a]).slice(0,3);
    summary.append(el('summary',{},[node('strong','今日简报'),node('span',short)]),grid);
    if(hot.length)summary.append(flex(node('small','常用'),...hot.map(k=>btn(titles[k],()=>open(k)))));
    summary.open=briefOpen;
    summary.ontoggle=()=>{if(summary.isConnected&&briefFor===key){briefOpen=summary.open;if(owner)store(owner+'-digest',nowDay);}};
    strip.after(summary);
    if(prefs.roomAlarm&&prefs.roomAlarm.date===nowDay&&prefs.roomAlarm.until>=nowTime&&minute(prefs.roomAlarm.until)-minute(nowTime)<=10)
      summary.after(box('today-coach',icon('calendar'),node('strong',prefs.roomAlarm.name+' · '+prefs.roomAlarm.until+' 空档结束'),btn('换教室',()=>open('room'))));
  }
  const quickDestinations=['plan','room','degree','grade','todos','find','revision','growth','atlas','house','services','knowledge','bill'];
  function noteLaunch(k){
    if(!layout.private&&owner&&quickDestinations.includes(k)&&layout.recommend!==false){
      const stats=read(owner+'-launch-counts',{});stats[k]=(stats[k]||0)+1;store(owner+'-launch-counts',stats);
    }
  }
  function sceneTools(){
    const prefsView=()=>structuredClone({order:layout.order||[0,1,2,3],hidden:layout.hidden||[],sizes:layout.sizes||{},inks:layout.inks||{},symbols:layout.symbols||{},
      sections:layout.sections||[0,1,2,3],fold:layout.fold||[],full:layout.full||[]});
    const choices=select([['base','默认布局'],...homePhases.slice(1)],lastScene||'base','应用到场景');
    const scene=btn('保存当前编排',()=>{
      layout.scenes??={base:prefsView()};layout.scenes[choices.value]=prefsView();saveAppearance();
      notifyUI('已保存。切换场景时使用此布局。');
    });
    const forget=btn('取消单独编排',()=>{
      if(choices.value==='base')delete layout.scenes;
      else if(layout.scenes)delete layout.scenes[choices.value];
      lastScene='';saveAppearance();renderIntelligence();
    });
    const toggle=(k,name)=>{
      const c=inp('checkbox','');c.checked=layout[k]!==false;
      c.onchange=()=>{layout[k]=c.checked;if(k==='digest')briefOpen=c.checked;
        if(k==='recommend'&&!c.checked&&owner)localStorage.removeItem(owner+'-launch-counts');
        saveAppearance();renderIntelligence();};
      return label(name,c);
    };
    const low=inp('checkbox','');low.checked=!!layout.lowData;
    low.onchange=()=>{layout.lowData=low.checked;saveAppearance();renderIntelligence();window.dispatchEvent(new Event('campus-network-mode'));};
    return box('studio-panel',node('strong','场景编排'),help('先调整首页卡片，再按场景保存颜色、图标、大小、顺序及显示范围。'),
      flex(choices,scene,forget),flex(toggle('digest','每日首次展开简报'),toggle('recommend','按本机使用次数推荐入口'),label('省流量 · 暂停天气，降低充电站刷新频率',low)));
  }
`;
