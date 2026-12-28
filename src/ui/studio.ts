export const studio = String.raw`
  const serviceLink=(name,href)=>el('a',{className:'desk-btn',target:'_blank',rel:'noopener noreferrer',href,text:name});
  function leaveFor(page,anchor) {
    if(modal.open) modal.close();
    navigate(page,anchor);
  }
  const homePhases=[['auto','自动切换'],['morning','早晨'],['class','课堂'],['lunch','午间'],['night','晚间'],['exam','考试周'],['away','假期']];
  function applyScene(){
    const b=bj(),m=Number(b.slice(5,7)),h=Number(b.slice(11,13));
    const html=document.documentElement;
    html.dataset.season=m>=3&&m<6?'spring':m>=6&&m<9?'summer':m>=9&&m<12?'autumn':'winter';
    html.dataset.dusk=h>=18||h<6?'yes':'no';
  }
  let weatherCache;
  function showWeather(area) {
    if(!layout.weather || state.mode || layout.private || !navigator.onLine)return;
    const key=layout.weather==='sh'?'sh':'qsh';
    if(!weatherCache || weatherCache.key!==key || Date.now()-weatherCache.at>=900000)
      weatherCache={key,at:Date.now(),task:apiGet('/api/weather?campus='+key).catch(()=>null)};
    const data=weatherCache;
    const chip=serviceLink('读取天气…','https://open-meteo.com/');
    chip.className='scene-weather';
    area.append(chip);
    data.task.then(v=>{
      if(!chip.isConnected||data!==weatherCache||layout.private)return;
      chip.textContent=(key==='sh'?'沙河':'清水河')+' · '+(v?v.celsius+'°C · '+(v.rain>0?'有降水，记得带伞':'风速 '+v.wind+' km/h'):'天气暂不可用')+' · Open-Meteo';
    });
  }
  const findPlace=e=>{const matches=(Array.isArray(prefs.myPlaces)?prefs.myPlaces:[]).filter(p=>e?.place&&e.place.includes(p.name)&&(!/沙河|清水河/.test(e.place)||e.place.includes(siteNames[p.site]))).sort((a,b)=>b.name.length-a.name.length);return matches[0]?.name===matches[1]?.name?undefined:matches[0];};
  function departureOf(e){
    const p=findPlace(e);
    if(!p || !e.from || !Number.isFinite(p.meters))return '';
    const mins=Math.ceil(p.meters/(p.ride?200:75))+(p.buffer??5);
    const leave=minute(e.from)-mins;
    return (leave<0?'前一天 ':'')+clock((leave+1440)%1440)+' 出发 · '+(p.ride?'骑行':'步行')+'约 '+mins+' 分钟（含预留）';
  }
  function sceneHome(mount,focus,near){
    applyScene();
    if(layout.private||!nowDay||!state.brief)return;
    const hour=+nowTime.slice(0,2);
    const rows=planningRows().filter(e=>e.date===nowDay&&!e.done);
    const current=rows.find(e=>e.kind==='课程'&&e.from<=nowTime&&e.to>nowTime);
    const next=rows.find(e=>['课程','考试'].includes(e.kind)&&e.from>nowTime);
    const later=planningRows().find(e=>e.date===dayShift(nowDay,1)&&e.kind==='课程');
    const holiday=prefs.returnDay&&prefs.returnDay>=nowDay && !rows.some(e=>e.kind==='课程');
    const automatic=focus?'exam':current?'class':holiday?'away':hour<11?'morning':hour<14?'lunch':hour<18?'class':'night';
    const phase=layout.homePhase&&layout.homePhase!=='auto'?layout.homePhase:automatic;
    const exam=phase==='exam',away=phase==='away',night=phase==='night';
    const lead=exam?near:night?later:current||next;
    const tags=homePhases.find(t=>t[0]===phase)?.[1]||'今日';
    const detail=away?(prefs.returnDay&&prefs.returnDay>=nowDay?'返校 · '+prefs.returnDay:'设置返校日期'):
      lead?(lead===current?'下课还剩 '+(minute(current.to)-minute(nowTime))+' 分钟':(night?'明日首课 ':exam?lead.date.slice(5)+' ':'下一站 ')+(lead.from||'时间未定'))+' · '+lead.name:
      night?'明日暂无已知课程':exam?'还没有可用的考试时间':hasSched()?'今天暂无后续课程':'同步课表后查看下一站';
    const note=away?'核对离校期间用电，设置返校前的计划。':lead?
      [lead.place,lead===current?lead.teacher:departureOf(lead)].filter(Boolean).join(' · '):
      (night?'今天完成 '+planningRows().filter(e=>e.done&&e.date===nowDay).length+' 项日程':'按已同步的课表和考试安排推荐');
    const intro=box('scene-copy',node('span',tags+' · '+nowTime),node('strong',detail),node('small',note));
    showWeather(intro);
    const change=btn(away?'假期用电':exam?'开始复习':current?'课程资料':lead?'查看路线':'打开日程',
      ()=>away?leaveFor('bill'):exam?open('revision'):current?open('knowledge'):lead?open('atlas',lead.place):open('plan'),'primary');
    const secondary=phase==='lunch'?btn('下午自习',()=>open('room')):btn('校园服务',()=>open('services'));
    const strip=box('campus-scene',box('scene-icon',icon(exam?'exam':away?'bolt':night?'moon':current?'book':'calendar')),intro,flex(change,secondary));
    if(current)strip.append(el('progress',{max:Math.max(1,minute(current.to)-minute(current.from)),value:minute(nowTime)-minute(current.from),'aria-label':'本节课进度'}));
    mount.prepend(strip);
    if(prefs.coach && owner && prefs.snoozeCoach!==nowDay &&
      !(prefs.quietStart && prefs.quietEnd && inWindow(nowTime,prefs.quietStart,prefs.quietEnd))){
      const future=planningRows().filter(t=>!t.done && t.date>=nowDay && t.date<=dayShift(nowDay,6) &&
        (t.date>nowDay || !t.to || t.to>nowTime));
      const clash=future.find(t=>t.conflict);
      const due=future.find(t=>t.kind==='作业' && t.date<=dayShift(nowDay,1));
      const paper=future.find(t=>t.kind==='考试'&&!future.some(r=>r.exam===t.examId));
      const slot=freeSessions(nowDay,2)[0];
      const recommendation=clash?[clash.date.slice(5)+' 有时间冲突',clash.name,'核对日程',()=>{anchor=clash.date;period='day';open('plan');}]:
        due?['即将截止',due.name+' · '+due.date.slice(5)+' '+due.from,'查看待办',()=>open('todos')]:
        paper?['这一周还有考试',paper.name+' · 未找到关联的复习安排','规划复习',()=>open('revision')]:
        slot?['今天有两小时可自习',slot.from+' – '+slot.to+(slot.near?' · 靠近'+slot.near:''),'查空教室',()=>open('room',slot)]:null;
      if(recommendation){
        const [title,detail,action,go]=recommendation;
        strip.after(box('today-coach',icon('sparkle'),box('',node('strong',title),node('small',detail)),
          flex(btn(action,go),btn('今天不再提醒',()=>{prefs.snoozeCoach=nowDay;save();renderIntelligence();}))));
      }
    }
    const original=mount.querySelector('.plus-top>div:first-child');
    if(!focus && near && prefs.examMode!=='off' && !exam)original.querySelector('small').textContent=near.date.slice(5)+' '+(near.from||'')+' · '+near.name;
    else original.hidden=true;
  }
  function studioOptions(){
    const coach=inp('checkbox','');
    coach.checked=!!prefs.coach;
    coach.onchange=()=>{prefs.coach=coach.checked;delete prefs.snoozeCoach;save();renderIntelligence();};
    const menu=select(homePhases,layout.homePhase||'auto','首页场景');
    const weather=select([['','关闭'],['qsh','清水河'],['sh','沙河']],layout.weather||'','校区天气');
    const day=inp('date',prefs.returnDay||'',{'aria-label':'返校日期'});
    day.onchange=()=>{prefs.returnDay=day.value;save();renderIntelligence();};
    menu.onchange=()=>{layout.homePhase=menu.value;saveAppearance();renderIntelligence();};
    weather.onchange=()=>{layout.weather=weather.value;saveAppearance();renderIntelligence();};
    const mode=select([['season','四季与昼夜'],['fixed','固定插画']],layout.scene||'season','校园横幅');
    mode.onchange=()=>{layout.scene=mode.value;saveAppearance();};
    const options=box('studio-options',flex(label('首页场景',menu),label('返校日期',day),label('横幅',mode),label('校区天气',weather)),
      help('开启天气后每 15 分钟按需查询 Open-Meteo，只使用校区中心位置。假期从无课且设置了返校日时开始。'));
    const pins=box('desk-flex');
    const choices=navButtons.filter(b=>b.dataset.view!=='today').map(b=>[b.dataset.view,b.querySelector('span').textContent]);
    const initial=mobileSlots();
    const slots=initial.map((item,i)=>{
      const s=select(choices,item,'手机导航第 '+(i+2)+' 项');
      s.onchange=()=>{
        const last=mobileSlots();
        const other=last.indexOf(s.value);
        if(other>=0&&other!==i)slots[other].value=last[i];
        layout.phoneTabs=slots.map(v=>v.value);
        saveAppearance();
      };
      pins.append(label('第 '+(i+2)+' 项',s));return s;
    });
    options.append(node('strong','手机底部导航'),pins,help('首页与全部服务固定，切换到其他页面时末个位置临时显示当前页。'));
    if(!state.mode&&!$('phoneLogin'))options.append(btn('安装 Web 应用',async()=>{
      if(!appInstall){notifyUI('请用支持安装的浏览器打开本机服务，在浏览器菜单中选择安装应用。');return;}
      await appInstall.prompt();appInstall=null;
    }),help('安装后仍需本机服务。离线仅显示启动说明，个人资料请通过离线快照查看。'));
    options.append(label('首页主动建议（仅本机，遵循免打扰）',coach));
    return options;
  }
  let appInstall;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();appInstall=e;});
  if(document.querySelector('link[rel="manifest"]')&&'serviceWorker' in navigator&&location.protocol==='http:')
    navigator.serviceWorker.register('/campus-worker.js').catch(()=>{});
  document.addEventListener('keydown',e=>{
    if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing||e.defaultPrevented||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||document.querySelector('dialog[open]'))return;
    const key=Number(e.key);
    if(Number.isInteger(key)&&key>=1&&key<=navButtons.length){
      e.preventDefault();navigate(navButtons[key-1].dataset.view);
    }
  });
  function mobileSlots(){
    return [...new Set([...(Array.isArray(layout.phoneTabs)?layout.phoneTabs:layout.pinned||[]),'schedule','plan','inbox'])]
      .filter(k=>k!=='today'&&navButtons.some(b=>b.dataset.view===k)).slice(0,3);
  }

  function bulletins(type,register){
    const area=box('studio-log'),hint=el('p',{className:'desk-help',role:'status'});
    const file=inp('file','',{accept:'.json,application/json','aria-label':'导入服务快照'});
    const query=inp('search','',{placeholder:'查找服务地点或内容',maxlength:50,'aria-label':'筛选已导入服务'});
    const scope=owner;
    const draw=()=>{
      area.replaceChildren();
      const info=prefs.campusSheets?.[type];
      if(!info)return;
      const expired=Date.now()>info.expires;
      hint.textContent='导入来源 · '+info.source+' · '+fmt(info.at)+' 更新 · '+(expired?'已过期，余量不再展示':'有效至 '+fmt(info.expires));
      for(const row of info.rows.filter(r=>(r.name+' '+r.detail).includes(query.value.trim()))){
        const qty=Number.isSafeInteger(row.free)&&!expired?'可用 '+row.free+' · ':'';
        area.append(line(row.name,qty+row.detail,btn('填入',()=>{register.value=row.name;register.focus();})));
      }
    };
    query.oninput=draw;
    file.onchange=async()=>{
      const f=file.files[0];file.value='';
      if(!f)return;
      try{
        if(f.size>100000)throw Error();
        const data=JSON.parse(await f.text()),at=Date.parse(data.updatedAt),expires=Date.parse(data.expiresAt);
        const valid=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u001f]/.test(s);
        if(data.type!==type||!valid(data.source,60)||!data.source.trim()||!Number.isFinite(at)||!Number.isFinite(expires)||
            at>Date.now()+60000||expires<=at||expires-at>31*86400000||
            !Array.isArray(data.rows)||!data.rows.length||data.rows.length>100)throw Error();
        const rows=data.rows.map(r=>{
          if(!valid(r.name,80)||!r.name.trim()||!valid(r.detail??'',150)||(r.free!=null&&(!Number.isSafeInteger(r.free)||r.free<0||r.free>100000)))throw Error();
          return {name:r.name,detail:r.detail||'',free:r.free};
        });
        if(scope!==owner||layout.private||!file.isConnected)return;
        if(!confirm('导入 '+data.source+' 提供的 '+rows.length+' 行记录并替换本分类快照？请核对来源和时间。'))return;
        (prefs.campusSheets??={})[type]={source:data.source,at,expires,rows};
        save();draw();
      }catch{hint.textContent='文件无效，请核对分类、有效期和数据格式。最多 100 条、100 KB。';}
    };
    const erase=btn('移除快照',()=>{if(prefs.campusSheets){delete prefs.campusSheets[type];save();}hint.textContent='';draw();});
    const panel=el('details',{className:'studio-panel'},[node('summary','服务方数据快照'),help('导入有权使用的公开 JSON 文件。分类代码 '+type+'，按来源时间标明有效期，仅供参考。'),flex(file,erase),hint,query,area]);
    panel.ontoggle=()=>{if(panel.open)draw();};
    const timer=setInterval(()=>{
      if(!panel.isConnected||owner!==scope){clearInterval(timer);return;}
      if(panel.open&&prefs.campusSheets?.[type]?.expires<Date.now())draw();
    },30000);
    return panel;
  }
  function offlineAtlas(campus,place){
    const account=owner;
    const view=box('atlas-map');
    const helpText=help('');
    const picture=el('img',{alt:'个人校区图',draggable:'false'});
    const file=inp('file','',{accept:'image/png,image/jpeg,image/webp','aria-label':'导入校区图'});
    let requestId=0;
    const controls=el('details',{className:'studio-panel'},[node('summary','我的离线校区图'),
      help('按校区分别导入有权使用的 PNG、JPG 或 WebP 地图，最多 4 MB。先收藏地点，再点击图中位置标记。地图只保存在此浏览器。'),view,helpText]);
    const key=()=>account+'/atlas/'+campus.value;
    const clearURL=()=>picture.removeAttribute('src');
    const show=async()=>{
      const k=key(),turn=++requestId;
      clearURL();
      view.replaceChildren();
      helpText.textContent='';
      if(!controls.open||owner!==account||layout.private)return;
      try{
        const data=await deviceConfigStore(k);
        if(turn!==requestId||owner!==account||k!==key()||!controls.open||!controls.isConnected||layout.private)return;
        if(!data?.image){helpText.textContent='当前校区还没有地图。';return;}
        const decoder=new FileReader();
        decoder.onload=()=>{if(turn===requestId&&account===owner&&controls.isConnected&&controls.open&&!layout.private)picture.src=decoder.result;};
        decoder.readAsDataURL(data.image);view.append(picture);
        for(const p of sitesAtCampus()){
          if(!p.pin||p.pin.map!==data.id)continue;
          const pin=btn(p.name,()=>{place.value=p.name;place.dispatchEvent(new Event('input'));},'atlas-pin');
          pin.style.left=p.pin.x+'%';pin.style.top=p.pin.y+'%';
          view.append(pin);
        }
        picture.onclick=e=>{
          const p=sitesAtCampus().find(v=>v.name===place.value.trim());
          if(!p){helpText.textContent='请先填写已收藏的地点名称。';return;}
          const rect=picture.getBoundingClientRect();
          p.pin={map:data.id,x:100*(e.clientX-rect.left)/rect.width,y:100*(e.clientY-rect.top)/rect.height};
          save();show();
        };
      }catch{helpText.textContent='本机地图暂不可用。';}
    };
    const sitesAtCampus=()=>(prefs.myPlaces||[]).filter(v=>v.site===campus.value);
    file.onchange=async()=>{
      const pic=file.files[0],k=key();file.value='';
      if(!pic)return;
      try{
        if(!/^image\/(jpeg|png|webp)$/.test(pic.type)||pic.size>4194304)throw Error();
        const bitmap=await createImageBitmap(pic);
        bitmap.close();
        if(!controls.isConnected||owner!==account||layout.private||k!==key())return;
        if(!confirm('替换本校区离线图和图上的标注？收藏地点仍会保留。'))return;
        await deviceConfigStore(k,{value:{image:pic,id:crypto.randomUUID()}});
        show();
      }catch{helpText.textContent='请选择 4 MB 以内的有效地图文件，并允许本机存储。';}
    };
    controls.append(flex(file,btn('删除本图',async()=>{
      if(!confirm('从本机删除这张校区图？'))return;
      try{await deviceConfigStore(key(),{});show();}catch{helpText.textContent='删除失败，请稍后重试。';}
    })));
    controls.ontoggle=show;
    campus.addEventListener('change',show);
    const cleanup=new MutationObserver(()=>{
      if(controls.isConnected){if(controls.open)show();return;}
      cleanup.disconnect();clearURL();
    });
    cleanup.observe(main,{childList:true});
    controls.addEventListener('atlas-refresh',show);
    return controls;
  }

  const portalURL='https://eportal.uestc.edu.cn/new/index.html?browser=no';
  const dailyServices=[
    ['wash','洗衣房','洗衣|烘干','楼栋、洗衣机编号','取衣'],
    ['food','食堂','食堂|餐厅|伙食','窗口、喜欢的菜或营业时间','用餐'],
    ['sport','场馆','体育|场馆|球场','运动、场地、预约信息','到场','https://news.uestc.edu.cn/info/1162/42072.htm'],
    ['parcel','快递','快递|驿站','取件地点（请勿填写取件码）','取件'],
    ['library','借阅','图书馆|借阅|还书','书名或馆藏地点','还书','https://lib.uestc.edu.cn/'],
    ['jobs','实习就业','实习|就业|招聘|宣讲','公司和岗位','投递','https://jiuye.uestc.edu.cn/career/'],
    ['innovation','竞赛','大赛|竞赛|创新创业|挑战杯','赛事和报名要求','报名','https://cxxl.uestc.edu.cn/System/Home/Default'],
    ['aid','奖助学金','奖学金|助学|评优|资助','项目和材料','提交','https://xgb.uestc.edu.cn/'],
    ['event','校园活动','讲座|论坛|活动|社团','活动名称或地点','参加']
  ];
  panels.services=key=>{
    if(layout.private){main.append(help('退出隐私模式后查看个人服务记录。'));return;}
    const [type,title,terms,hint,action,url]=dailyServices.find(v=>v[0]===key)||dailyServices[0];
    const mine=()=>Array.isArray(prefs.lifeLog)?prefs.lifeLog.filter(v=>v.type===type):[];
    const tabs=dailyServices.map(([k,name])=>{
      const tab=btn(name,()=>open('services',k));
      tab.setAttribute('aria-pressed',String(k===type));return tab;
    });
    const record=inp('text','',{maxlength:80,placeholder:hint});
    const date=inp('date',nowDay);
    const time=inp('time','');
    const status=el('p',{className:'desk-help',role:'status'});
    const list=box('studio-log'), external=box('studio-log');
    function remind(v){
      const time=v.time||'12:00';
      open('reviewTask',{kind:'其他',name:action+' · '+v.name,date:v.date,from:time==='23:59'?'23:58':time,to:clock(Math.min(1439,minute(time)+15)),place:''});
    }
    function draw(){
      list.replaceChildren();
      const items=mine().sort((a,b)=>Number(a.done)-Number(b.done)||(a.date+a.time).localeCompare(b.date+b.time));
      for(const v of items)list.append(line(v.name,(v.done?'已完成 · ':'')+v.date+' '+v.time,
        btn(v.done?'恢复':'完成',()=>{v.done=!v.done;save();draw();}),
        btn('设提醒',()=>remind(v)),btn('移除',()=>{
          prefs.lifeLog=prefs.lifeLog.filter(t=>t!==v);save();draw();
        })));
      if(!items.length)list.append(help('还没有'+title+'记录。登记后可加入日程提醒。'));
    }
    const add=btn('登记',()=>{
      if(!record.value.trim()||!date.value){status.textContent='请补全内容和日期。';return;}
      if(!Array.isArray(prefs.lifeLog))prefs.lifeLog=[];
      if(prefs.lifeLog.length>=300){status.textContent='已保存 300 条，请先移除不再需要的记录。';return;}
      prefs.lifeLog.push({type,date:date.value,time:time.value,name:record.value.trim(),done:false});
      save();draw();record.value='';status.textContent='已登记，仅在本机记录。';
    },'primary');
    const actions=flex(serviceLink(url?'学校相关页面':'融合门户',url||portalURL),btn('全部通知',()=>leaveFor('inbox')));
    actions.append(btn('查校内入口',()=>{
      leaveFor('search','learn-portal');
      const input=$('learnApp');
      if(input){input.value=terms.split('|')[0];input.dispatchEvent(new Event('input'));input.focus();}
    }));
    if(type==='library')actions.append(btn('馆藏与座位',()=>leaveFor('search')));
    if(['event','innovation','jobs','aid'].includes(type))actions.append(btn('我的日程',()=>open('plan')));
    for(const n of (state.notices||[]).filter(v=>new RegExp(terms).test(v.title)).slice(0,8)){
      external.append(line(n.title,[n.source,n.date].filter(Boolean).join(' · '),btn('登记此项',()=>{record.value=n.title.slice(0,80);record.focus();})));
    }
    if(!external.children.length)external.append(help('当前已加载的通知中没有相关内容。'));
    main.append(box('studio-tabs',...tabs),box('studio-panel',flex(node('h3',title),actions),
      help('实际余量、营业时间、取件及预约状态请以服务方为准。本机记录不会发起预约或提交申请。'),
      flex(label('内容',record),label('日期',date),label('时间',time),add),status,list),
      bulletins(type,record),node('h3','相关通知'),external);
    draw();
  };
  const siteNames={qsh:'清水河',sh:'沙河'};
  panels.atlas=query=>{
    if(layout.private){main.append(help('退出隐私模式后查看地点。'));return;}
    const sites=()=>Array.isArray(prefs.myPlaces)?prefs.myPlaces:[];
    const campus=select([['qsh','清水河'],['sh','沙河']],String(query||'').includes('沙河')?'sh':'qsh','校区');
    const name=inp('text',typeof query==='string'?query.slice(0,60):'',{maxlength:60,placeholder:'如 品学楼 A 区'});
    const detail=inp('text','',{maxlength:100,placeholder:'楼层、入口或起点'});
    const meters=inp('number','',{min:1,max:50000,placeholder:'从出发点算起'});
    const way=select([['walk','步行'],['ride','骑行']],'walk','出行');
    const buffer=inp('number',5,{min:0,max:120});
    const msg=el('p',{className:'desk-help',role:'status'}),list=box('studio-log');
    const mapHref=(site,place)=>'https://uri.amap.com/search?city='+encodeURIComponent('成都')+'&keyword='+encodeURIComponent('电子科技大学'+siteNames[site]+'校区 '+place);
    const jump=serviceLink('在高德地图查看','');
    const route=box('studio-panel');
    function draw(){
      jump.href=mapHref(campus.value,name.value.trim());
      const mins=Math.ceil(+meters.value/(way.value==='ride'?200:75))+(+buffer.value);
      msg.textContent=+meters.value>0?'预计 '+mins+' 分钟（含预留）。步行按每分钟 75 米，骑行按每分钟 200 米估算。':'填写常用路线距离，自动估算出发时间。';
      if(storedMap.open)storedMap.dispatchEvent(new Event('atlas-refresh'));
      list.replaceChildren();
      for(const p of sites().filter(v=>v.site===campus.value))list.append(line(p.name,
        [p.detail,p.meters+' 米',p.ride?'骑行':'步行','预留 '+p.buffer+' 分钟'].filter(Boolean).join(' · '),
        serviceLink('地图',mapHref(p.site,p.name)),btn('编辑',()=>{
          name.value=p.name;detail.value=p.detail;meters.value=p.meters;way.value=p.ride?'ride':'walk';buffer.value=p.buffer;draw();name.focus();
        }),btn('移除',()=>{prefs.myPlaces=sites().filter(t=>t!==p);save();draw();renderIntelligence();})));
      if(!list.children.length)list.append(help('还没有收藏地点，收藏后可离线查看路线备注。'));
      route.replaceChildren(node('h3','今天与明天'));
      for(const v of planningRows().filter(e=>e.place&&['考试','课程'].includes(e.kind)&&[nowDay,dayShift(nowDay,1)].includes(e.date)&&!e.done))
        route.append(line(v.place,v.date.slice(5)+' '+v.from+' · '+(departureOf(v)||'待填写路线'),btn('填入',()=>{name.value=v.place.slice(0,60);if(/沙河|清水河/.test(v.place))campus.value=v.place.includes('沙河')?'sh':'qsh';draw();name.focus();})));
      if(route.children.length===1)route.append(help('没有带地点的课程或考试。'));
    }
    for(const input of [campus,name,way,buffer,meters])input.oninput=draw;
    const add=btn('保存地点',()=>{
      const k=name.value.trim();
      if(!k||!meters.value||!meters.checkValidity()||!buffer.value||!buffer.checkValidity()){
        msg.textContent='请填写地点、距离（1 至 50000 米）和预留时间（0 至 120 分钟）。';return;
      }
      const prior=sites().find(p=>p.name===k&&p.site===campus.value);
      const rest=sites().filter(p=>p.name!==k||p.site!==campus.value);
      if(rest.length>=80){msg.textContent='最多收藏 80 个地点。';return;}
      prefs.myPlaces=[{pin:prior?.pin,name:k,site:campus.value,detail:detail.value.trim(),meters:+meters.value,ride:way.value==='ride',buffer:+buffer.value},...rest];
      save();draw();renderIntelligence();
    },'primary');
    const storedMap=offlineAtlas(campus,name);
    main.append(flex(campus,jump,serviceLink('清水河校区图','https://www.jwc.uestc.edu.cn/info/57'),btn('跨校区班车',()=>leaveFor('bus')),btn('附近自习室',()=>open('room'))),
      help('点击地图链接才会将校区、查询地点发给地图服务。收藏保存在本机。'),
      storedMap,box('studio-panel',flex(label('地点',name),label('路线备注',detail)),flex(label('距离（米）',meters),way,label('预留（分钟）',buffer),add),msg,list),route);
    draw();
  };

`;
export const studioStyle = String.raw`
html[data-accent=pink]{--accent:#de5e9e;--accent-deep:#b13978;--action:#bf387a;--action-hover:#a72765;--accent-soft:#fce6f1}
html[data-accent=minimal]:not([data-theme=dark]){--bg:#fff;--surface:#fff;--surface-alt:#f6f7f9;--accent:#475569;--accent-deep:#23364f;--action:#334155;--action-hover:#1e293b;--accent-soft:#edf1f5;--shadow:none}
html[data-accent=navy][data-theme=dark]{--bg:#09142f;--surface:#101e3b;--surface-alt:#192b4c;--accent:#90baff;--accent-deep:#b6d1ff;--accent-soft:#1d355c}
html[data-accent=oled][data-theme=dark]{--bg:#000;--surface:#080808;--surface-alt:#141417;--border:#2c2c30;--shadow:none}
html[data-accent=pink][data-theme=dark]{--accent:#ffa7d1;--accent-deep:#feb8d9;--accent-soft:#49273a}
html[data-scene=season][data-season=spring] .hero .campus{filter:hue-rotate(-16deg) saturate(1.16)}
html[data-scene=season][data-season=summer] .hero .campus{filter:saturate(1.26)}
html[data-scene=season][data-season=autumn] .hero .campus{filter:sepia(.25) saturate(1.26)}
html[data-scene=season][data-season=winter] .hero .campus{filter:hue-rotate(12deg) saturate(.85)}
html[data-scene=season][data-dusk=yes] .hero .campus{filter:brightness(.8) hue-rotate(20deg)}
.campus-helper[data-display=work] .helper-body{width:min(900px,var(--helper-width));height:var(--helper-height)}
.campus-helper[data-display=side] .helper-body{height:var(--helper-height)}
.campus-helper[data-display=work] .helper-title,.campus-helper[data-display=side] .helper-title{cursor:default}
.helper-extras{display:grid;gap:10px;overflow-wrap:anywhere}
.helper-extras input:not([type=checkbox]),.helper-extras select{max-width:100%;width:100%;color:var(--text);border:1px solid var(--border);border-radius:10px;background:var(--surface);padding:8px}
.chat-ledger{display:grid;overflow-y:auto;max-height:220px;gap:6px;margin-block:8px}
.chat-ledger p{white-space:pre-wrap}
.helper-copy code,.chat-math{padding:2px 4px;background:var(--accent-soft);border-radius:4px;color:var(--accent-deep)}
.chat-math{font:italic 1.08em Cambria,serif}
.chg-forecast{font-size:12px;color:var(--muted);margin-block:6px 12px}
.chg-card-foot{flex-wrap:wrap;gap:5px}
.chg-mini-btn[aria-pressed=true],.chg-watch-alert{background:var(--accent-soft);color:var(--accent-deep)}
.chg-watch-alert:not([hidden]){display:flex;gap:9px;flex-wrap:wrap;align-items:center;padding:10px 14px;border-radius:16px}
.private .chg-watch-alert,.private .chg-card-foot button[aria-pressed]{display:none}
.campus-scene{position:relative;display:flex;align-items:center;gap:16px;padding:18px 22px;background:linear-gradient(116deg,var(--accent-soft),var(--surface) 60%,var(--mint));border-radius:20px;overflow:hidden}
.campus-scene>progress{position:absolute;inset:auto 0 0;width:100%;height:4px;accent-color:var(--accent)}
.scene-icon{background:var(--surface);padding:13px;border-radius:18px;color:var(--accent-deep);display:grid}
.scene-icon svg{width:26px;height:26px}
.scene-copy{display:grid;gap:4px;flex:1;overflow-wrap:anywhere}
.scene-copy>span,.scene-weather{font-size:12px;color:var(--accent-deep);font-weight:650}
.scene-copy>strong{font-size:17px;color:var(--text)}
.scene-copy small{color:var(--sub)}
.scene-copy small:empty{display:none}
.atlas-map{position:relative;isolation:isolate;margin:10px 0;overflow:hidden;border-radius:14px}
.atlas-map img{display:block;width:100%;height:auto;cursor:crosshair}
.atlas-map .atlas-pin{position:absolute;transform:translate(-50%,-50%);font-size:12px;line-height:1.2;background:var(--accent-deep);color:var(--surface);padding:6px 8px;max-width:10em}
.studio-panel summary{font-weight:650;color:var(--accent-deep);cursor:pointer}
.studio-panel .desk-flex{flex-wrap:wrap}
.studio-panel .desk-flex input[type=file]{width:auto;max-width:100%}
.studio-panel label input[type=number]{max-width:100%;width:100%}
#plusHome>.campus-scene{margin-bottom:10px;background:transparent;padding:4px 0 12px;border-radius:0;border-bottom:1px solid var(--border)}
#plusHome>.campus-scene + .plus-top>div[hidden]{display:none}
.studio-panel,.studio-options{margin-block:15px;border:1px solid var(--border);background:var(--surface);padding:18px;border-radius:20px;overflow-wrap:anywhere}
.studio-options>.desk-flex,.studio-panel>.desk-flex{gap:12px;align-items:end;margin-block:10px}
.studio-options label,.studio-panel label{min-width:0;display:grid;gap:6px;font-size:13px;color:var(--sub);flex:1 1 135px}
.studio-panel label:first-child{flex-grow:2}
.studio-panel input,.studio-panel select,.studio-options select,.studio-options input{width:100%;max-width:100%;min-width:0}
.studio-tabs{display:flex;gap:7px;flex-wrap:wrap}
.studio-tabs .desk-btn[aria-pressed=true]{color:white;background:var(--action,var(--accent))}
.studio-log .desk-line{flex-wrap:wrap;gap:8px}
.studio-log .desk-line>div:first-child{flex:1 1 180px;overflow-wrap:anywhere}
@media(max-width:740px){.campus-scene{gap:10px;flex-wrap:wrap;padding:14px}.campus-scene>.desk-flex{width:100%}.scene-copy>strong{font-size:15px}.atlas-map{position:relative;isolation:isolate;margin:10px 0;overflow:hidden;border-radius:14px}
.atlas-map img{display:block;width:100%;height:auto;cursor:crosshair}
.atlas-map .atlas-pin{position:absolute;transform:translate(-50%,-50%);font-size:12px;line-height:1.2;background:var(--accent-deep);color:var(--surface);padding:6px 8px;max-width:10em}
.studio-panel summary{font-weight:650;color:var(--accent-deep);cursor:pointer}
.studio-panel .desk-flex{flex-wrap:wrap}
.studio-panel .desk-flex input[type=file]{width:auto;max-width:100%}
.studio-panel label input[type=number]{max-width:100%;width:100%}
#plusHome>.campus-scene{margin-bottom:10px;background:transparent;padding:4px 0 12px;border-radius:0;border-bottom:1px solid var(--border)}
#plusHome>.campus-scene + .plus-top>div[hidden]{display:none}
.studio-panel,.studio-options{padding:12px}}
@media(prefers-reduced-motion:no-preference){html[data-motion=normal] .studio-panel{animation:campus-enter .25s ease-out}html[data-motion=normal] .scene-icon{transition:transform .25s ease-out}html[data-motion=normal] .campus-scene:hover .scene-icon{transform:translateY(-3px) rotate(-5deg)}}
`;
