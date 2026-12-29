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
    if(layout.lowData || !layout.weather || state.mode || layout.private || !navigator.onLine)return;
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
  // Keep exam seat numbers out of saved labels and outbound map searches.
  const atlasLabel=value=>String(value||'').replace(/\s*座位\s*[:：]?\s*\S+\s*$/,'').trim();
  const atlasKey=value=>atlasLabel(value).normalize('NFKC').toUpperCase().replace(/(?:清水河|沙河)(?:校区)?|\s/g,'');
  const atlasPlaces=()=>Array.isArray(prefs.myPlaces)?prefs.myPlaces:[];
  function atlasSpot(event){
    const raw=event?.place||'', name=atlasLabel(raw), key=atlasKey(name);
    const inferred=prefs.destinations?.['r:'+raw] || prefs.destinations?.['r:'+name];
    const site=raw.includes('清水河')?'qsh':raw.includes('沙河')?'sh':
      inferred==='qsh-sh'?'sh':inferred==='sh-qsh'?'qsh':'';
    if(!key||raw.includes('清水河')&&raw.includes('沙河'))return {name,site:key?'':site};
    const candidates=atlasPlaces().filter(p=>{
      if(site && p.site!==site)return false;
      const k=atlasKey(p.name);
      if(!k || !key.startsWith(k))return false;
      // A building prefix can match its classrooms. Room 101 must never match 1010.
      return k.length===key.length || !/\d$/.test(k) || !/\d/.test(key[k.length]);
    }).sort((a,b)=>atlasKey(b.name).length-atlasKey(a.name).length);
    const a=candidates[0], b=candidates[1];
    const place=b&&atlasKey(a.name)===atlasKey(b.name)?undefined:a;
    return {name,site:place?.site||site,place};
  }
  const atlasLegs=p=>Array.isArray(p?.legs)?p.legs:[];
  const atlasLeg=(a,b)=>a&&b&&a.site===b.site&&a!==b?
    atlasLegs(a).find(v=>v.to===b.name)||atlasLegs(b).find(v=>v.to===a.name):null;
  const atlasValid=(leg)=>Number.isInteger(leg?.meters)&&leg.meters>0&&leg.meters<=50000&&
    Number.isInteger(leg.buffer??5)&&(leg.buffer??5)>=0&&(leg.buffer??5)<=120;
  function atlasSetLeg(places,a,b,leg){
    if(!a || !b || a===b || a.site!==b.site || !places.includes(a) || !places.includes(b) || (leg&&!atlasValid(leg)))
      throw Error('请选择同一校区的两个不同收藏地点，并核对距离和预留时间。');
    const out=places.map(p=>{
      if(p!==a&&p!==b)return p;
      const legs=atlasLegs(p).filter(v=>v.to!==(p===a?b:a).name);
      if(p===a&&leg)legs.push({...leg,to:b.name});
      return {...p,legs};
    });
    if(leg&&out.reduce((sum,p)=>sum+atlasLegs(p).length,0)>240)throw Error('最多登记 240 段路线，请先移除不再使用的路线。');
    return out;
  }
  const atlasMinutes=p=>Math.ceil(p.meters/(p.ride?200:75))+(p.buffer??5);
  const atlasClock=m=>(m<0?'前一天 ':'')+clock((m+1440)%1440);
  function departureOf(e){
    const p=atlasSpot(e).place;
    if(!e?.from||!atlasValid(p))return '';
    const mins=atlasMinutes(p);
    return atlasClock(minute(e.from)-mins)+' 出发 · '+(p.ride?'骑行':'步行')+'约 '+mins+' 分钟（含预留）';
  }
  function atlasTransfer(before,after){
    const a=atlasSpot(before), b=atlasSpot(after);
    const note=(status,title,detail)=>({status,title,detail,a,b});
    if(!before || before.date!==after.date){
      const first=departureOf(after);
      return note(first?'good':'pending',first?'从常用起点出发':'起点路线待补',first||'可在收藏地点中登记常用起点到此处的距离。');
    }
    if(!before.to||!after.from)return note('pending','时间待补','请核对上一个结束时间和下一个开始时间。');
    const gap=minute(after.from)-minute(before.to);
    if(gap<0)return note('late','日程重叠 '+(-gap)+' 分钟','先核对两项安排的起止时间。');
    const ready=Math.max(minute(before.to),after.date===nowDay&&after.from>=nowTime?minute(nowTime):0);
    if(a.site&&b.site&&a.site!==b.site){
      const direction=a.site+'-'+b.site;
      const transit=Number(prefs.transit)||60;
      const day=after.date===prefs.holiday?'weekend':busDayType(new Date(after.date+'T00:00Z').getUTCDay());
      const {best}=tripAdvice(direction,after.date,ready,minute(after.from),transit,day);
      const travel=siteNames[a.site]+' → '+siteNames[b.site]+' · 班车及步行按 '+transit+' 分钟估算。';
      return {...note(best?'good':'late',best?'最晚乘 '+best+' 班车':'没有能按时到达的参考班次',
        travel+' 请另留到站候车时间，并核对企业微信。'),cross:true};
    }
    if(!a.place||!b.place)return note('pending','请确认校区与地点','还没有唯一对应的收藏地点，暂不估算距离。');
    if(a.place===b.place)return note('pending','同一收藏地点','间隔 '+gap+' 分钟。请按入口、楼层和教室预留时间。');
    const leg=atlasLeg(a.place,b.place);
    if(!atlasValid(leg))return {...note('pending','楼间路线待录入','间隔 '+gap+' 分钟。请登记这两个地点之间的实际距离。'),missing:true};
    const duration=atlasMinutes(leg), leave=minute(after.from)-duration, spare=leave-ready;
    return {...note(spare<0?'late':'good',spare<0?'预计差 '+(-spare)+' 分钟':'最晚 '+atlasClock(leave)+' 出发',
      (spare<0?'原需 '+atlasClock(leave)+' 出发 · ':'可多留 '+spare+' 分钟 · ')+(leg.ride?'骑行':'步行')+
      ' '+leg.meters+' 米 · 预计 '+duration+' 分钟（含预留 '+(leg.buffer??5)+' 分钟）'),leave,spare,leg};
  }
  function atlasDay(rows,date){
    const events=rows.filter(e=>['课程','考试'].includes(e.kind)&&!e.done&&e.date===date&&e.from)
      .sort((a,b)=>a.from.localeCompare(b.from));
    return events.map((event,i)=>({event,before:events[i-1],...atlasTransfer(events[i-1],event)}));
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
    if(typeof showBrief==='function')showBrief(strip,phase,rows,next,near);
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
          const pin=btn(p.name,()=>{place.value=p.name;place.dispatchEvent(new Event('atlas-pick'));},'atlas-pin');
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
      if(['library','innovation'].includes(type)&&items.length){
        const active=items.filter(t=>!t.done);
        const upcoming=active.filter(t=>t.date>=nowDay).sort((a,b)=>a.date.localeCompare(b.date));
        const first=upcoming[0];
        const overview=box('service-progress',node('strong',type==='library'?'我的书单':'竞赛日历'),
          node('small','已完成 '+(items.length-active.length)+' / '+items.length+' · 已过期 '+active.filter(t=>t.date<nowDay).length));
        if(first)overview.append(help('下一项 '+first.date+' · '+first.name));
        list.append(overview);
      }
      for(const v of items){
        const detail=type==='library'||type==='innovation';
        const caption=()=>(type==='library'?'阅读计划':'报名材料与进度')+' · '+(v.steps||[]).filter(t=>t.done).length+'/'+(v.steps||[]).length;
        const tracker=detail?el('details',{className:'service-track'},[node('summary',caption())]):null;
        if(tracker)tracker.ontoggle=()=>{
            if(!tracker.open||tracker.childElementCount>1)return;
            const phases=type==='library'?['列入书单','阅读中','整理笔记','完成']:['准备报名','材料提交','项目实施','完成'];
            const stage=select(phases.map((s,i)=>[i,s]),v.done?3:v.stage||0,'当前进度');
            const materials=el('textarea',{rows:3,maxlength:800,placeholder:type==='library'?'输入阅读目标，每行一项':'输入报名所需材料，每行一项','aria-label':'计划清单'});
            materials.value=(v.steps||[]).map(s=>s.name).join('\n');
            tracker.append(label('阶段',stage));
            for(const step of v.steps||[]){
              const done=inp('checkbox','');done.checked=!!step.done;
              done.onchange=()=>{
                step.done=done.checked;save();
                tracker.querySelector('summary').textContent=caption();
              };
              tracker.append(label(step.name,done));
            }
            tracker.append(materials,btn('保存进度',()=>{
              v.steps=[...new Set(materials.value.split('\n').map(t=>t.trim()).filter(Boolean))].map(name=>({name,done:!!v.steps?.find(s=>s.name===name)?.done}));
              v.stage=+stage.value;v.done=v.stage===3;save();draw();
            }),btn(type==='library'?'安排阅读':'安排准备时间',()=>open('reviewTask',{kind:'其他',name:(type==='library'?'阅读':'准备')+' · '+v.name,date:nowDay,from:'19:00',to:'20:00'})));
        };
        list.append(line(v.name,(v.done?'已完成 · ':'')+v.date+' '+v.time,
        btn(v.done?'恢复':'完成',()=>{v.done=!v.done;if(!v.done&&v.stage===3)v.stage=0;save();draw();}),
        btn('设提醒',()=>remind(v)),btn('移除',()=>{
          prefs.lifeLog=prefs.lifeLog.filter(t=>t!==v);save();draw();
        })));
        if(tracker)list.append(tracker);
      }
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
    const account=owner;
    const start=atlasSpot({place:typeof query==='string'?query:''});
    const campus=select([['qsh','清水河'],['sh','沙河']],start.site||'qsh','校区');
    const local=()=>atlasPlaces().filter(p=>p.site===campus.value);
    const find=k=>local().find(p=>p.name===k);
    const name=inp('text',start.name.slice(0,60),{maxlength:60,placeholder:'如 品学楼 A 区'});
    const detail=inp('text','',{maxlength:100,placeholder:'如 西门上二楼'});
    const distance=hint=>inp('number','',{min:1,max:50000,step:1,placeholder:hint});
    const mode=()=>select([['walk','步行'],['ride','骑行']],'walk','出行方式');
    const reserve=()=>inp('number',5,{min:0,max:120,step:1});
    const meters=distance('起点距离可选'),way=mode(),buffer=reserve();
    const msg=el('p',{className:'desk-help',role:'status'}),list=box('studio-log');
    const mapHref=(site,place)=>'https://uri.amap.com/search?city='+encodeURIComponent('成都')+'&keyword='+encodeURIComponent('电子科技大学'+siteNames[site]+'校区 '+atlasLabel(place));
    const jump=serviceLink('在高德地图查看','');
    const from=select([],'','起点'),to=select([],'','终点');
    const length=distance('楼间实测距离'),travel=mode(),extra=reserve();
    const status=el('p',{className:'desk-help',role:'status'}),links=box('studio-log');
    const itinerary=box('atlas-itinerary'), date=inp('date',nowDay,{'aria-label':'查看行程日期'});
    function fillPlace(spot){
      const p=spot.place;
      if(spot.site)campus.value=spot.site;
      name.value=p?.name||spot.name.slice(0,60);
      detail.value=p?.detail||'';
      meters.value=p?.meters??'';
      buffer.value=p?.buffer??5;
      way.value=p?.ride?'ride':'walk';
      draw();name.focus();
    }
    function update(places){
      if(account!==owner||layout.private)return false;
      const prior=prefs.myPlaces;
      prefs.myPlaces=places;
      if(!save() && account){prefs.myPlaces=prior;return false;}
      draw();renderIntelligence();
      return true;
    }
    function preview(){
      jump.href=mapHref(campus.value,name.value.trim());
      const p={meters:+meters.value,ride:way.value==='ride',buffer:+buffer.value};
      msg.textContent=meters.value&&buffer.value&&atlasValid(p)?
        '从常用起点预计 '+atlasMinutes(p)+' 分钟（含预留）。':'只保存入口也可以，常用起点距离留空即可。';
    }
    function editLeg(a,b){
      campus.value=a.site;
      draw();
      from.value=a.name;to.value=b.name;
      showLeg();
      length.focus();
    }
    function showLeg(){
      const leg=atlasLeg(find(from.value),find(to.value));
      length.value=leg?.meters??'';
      travel.value=leg?.ride?'ride':'walk';
      extra.value=leg?.buffer??5;
      previewLeg();
    }
    function previewLeg(){
      const leg={meters:+length.value,ride:travel.value==='ride',buffer:+extra.value};
      status.textContent=local().length<2?'先在当前校区收藏两个不同地点。':
        !from.value||!to.value||from.value===to.value?'请选择两个不同的地点。':
        length.value&&extra.value&&atlasValid(leg)?'这段路预计 '+atlasMinutes(leg)+' 分钟（含预留）。正反向共用。':
        '步行按每分钟 75 米，骑行按每分钟 200 米估算。请按楼层和入口预留时间。';
    }
    function changeLeg(a,b,data){
      try{
        if(update(atlasSetLeg(atlasPlaces(),a,b,data)))status.textContent=data?'路线已更新，已重新核对行程。':'已移除路线。';
      }catch(e){status.textContent=e.message;}
    }
    const keepLeg=btn('保存楼间路线',()=>{
      if(!length.value||!extra.value||!length.validity.valid||!extra.validity.valid){
        status.textContent='距离为 1–50000 米，预留 0–120 分钟，均为整数。';return;
      }
      changeLeg(find(from.value),find(to.value),{meters:+length.value,ride:travel.value==='ride',buffer:+extra.value});
    },'primary');
    const add=btn('保存地点',()=>{
      const k=atlasLabel(name.value);
      if(!atlasKey(k)||!meters.validity.valid||!buffer.value||!buffer.validity.valid){
        msg.textContent='请填写有效地点、预留时间（0 至 120 分钟）和可选的距离（1 至 50000 米）。';return;
      }
      if((k.includes('沙河')&&campus.value!=='sh')||(k.includes('清水河')&&campus.value!=='qsh')){
        msg.textContent='地点与当前校区不一致，请检查所选校区。';return;
      }
      const prior=local().find(p=>atlasKey(p.name)===atlasKey(k));
      const rest=atlasPlaces().filter(p=>p!==prior);
      if(rest.length>=80){msg.textContent='最多收藏 80 个地点。';return;}
      const place={...prior,name:prior?.name||k,site:campus.value,detail:detail.value.trim(),
        meters:meters.value?+meters.value:null,ride:way.value==='ride',buffer:+buffer.value};
      if(update([place,...rest])){
        if(storedMap.open)name.value=place.name;
        else{name.value=detail.value=meters.value='';buffer.value=5;way.value='walk';}
        preview();
        msg.textContent='已保存 '+place.name+(storedMap.open?'，可点击上方校区图标注。':'，可继续添加下一处地点。');
      }
    },'primary');
    const storedMap=offlineAtlas(campus,name);
    const route=box('studio-panel atlas-routes',node('h3','楼间路线'),
      flex(label('从',from),label('到',to)),flex(label('距离（米）',length),label('方式',travel),label('预留（分钟）',extra),keepLeg),status,links);
    function drawDay(){
      itinerary.replaceChildren();
      if(!date.value||!date.validity.valid)return itinerary.append(help('请先选择日期。'));
      const rows=atlasDay(planningRows(),date.value);
      if(!rows.length)return itinerary.append(help('当天暂无已知课程或考试。可切换日期查看其他安排。'));
      for(const row of rows){
        const {event,before,a,b}=row;
        const actions=box('atlas-actions');
        if(row.cross)actions.append(btn('查看班车',()=>leaveFor('bus')));
        else if(row.missing||row.leg)actions.append(btn(row.missing?'补录这段':'编辑路线',()=>editLeg(a.place,b.place)));
        else if(!a.place&&a.name)actions.append(btn('收藏起点',()=>fillPlace(a)));
        if(!row.cross && !b.place&&b.name)actions.append(btn('收藏地点',()=>fillPlace(b)));
        if(b.place)actions.append(btn('查看入口',()=>fillPlace(b)));
        const caption=event.from+' · '+event.kind+' · '+event.name;
        const pair=(before?(a.name||'地点待定')+' → ':'')+(b.name||'地点待定');
        const meta=[a.place?.detail&&'离开时 '+a.place.detail,b.place?.detail&&'到达时 '+b.place.detail].filter(Boolean);
        const copy=box('atlas-copy',node('small',caption),node('strong',pair),help(row.detail));
        if(meta.length)copy.append(node('small',meta.join(' · ')));
        const entry=box('atlas-stage',copy,box('atlas-decision',node('b',row.title),actions));
        entry.dataset.status=row.status;
        itinerary.append(entry);
      }
    }
    function draw(){
      preview();
      if(storedMap.open)storedMap.dispatchEvent(new Event('atlas-refresh'));
      list.replaceChildren();links.replaceChildren();
      const places=local(),source=from.value,dest=to.value;
      for(const field of [from,to])field.replaceChildren(...places.map(p=>el('option',{value:p.name,text:p.name})));
      from.value=find(source)?.name || places[0]?.name || '';
      to.value=(find(dest)&&dest!==from.value?dest:places.find(p=>p.name!==from.value)?.name)||'';
      from.disabled=to.disabled=keepLeg.disabled=places.length<2;
      for(const p of places){
        const linked=places.some(other=>atlasLeg(p,other));
        list.append(line(p.name,[p.detail,atlasValid(p)?'距常用起点 '+p.meters+' 米 · '+(p.ride?'骑行':'步行')+' · 预留 '+(p.buffer??5)+' 分钟':''].filter(Boolean).join(' · '),
          serviceLink('地图',mapHref(p.site,p.name)),btn('编辑',()=>fillPlace({site:p.site,name:p.name,place:p})),btn('移除',()=>{
            if(linked&&!confirm('移除此地点和关联的楼间路线？'))return;
            update(atlasPlaces().filter(v=>v!==p).map(v=>v.site===p.site?
              {...v,legs:atlasLegs(v).filter(leg=>leg.to!==p.name)}:v));
          })));
        for(const leg of atlasLegs(p)){
          const dest=find(leg.to);
          if(!dest||!atlasValid(leg))continue;
          links.append(line(p.name+' ↔ '+dest.name,leg.meters+' 米 · '+(leg.ride?'骑行':'步行')+
            '约 '+atlasMinutes(leg)+' 分钟（含预留 '+(leg.buffer??5)+' 分钟）',btn('编辑',()=>editLeg(p,dest)),
            btn('移除',()=>changeLeg(p,dest,null))));
        }
      }
      if(!places.length)list.append(help('尚未收藏地点。可从下方行程填入，也可以直接输入楼名。'));
      showLeg();drawDay();
    }
    name.addEventListener('atlas-pick',()=>{
      const p=find(name.value);
      if(p)fillPlace({place:p,site:p.site,name:p.name});
    });
    for(const input of [name,way,buffer,meters])input.oninput=preview;
    for(const input of [length,travel,extra])input.oninput=previewLeg;
    from.onchange=to.onchange=showLeg;
    campus.onchange=draw;
    date.onchange=drawDay;
    const jumpDate=offset=>{date.value=dayShift(nowDay,offset);drawDay();};
    const address=box('studio-panel atlas-address',node('h3','常用地点与入口'),
      flex(label('楼名或教室',name),label('入口与楼层',detail)),
      flex(label('从常用起点出发（米）',meters),label('方式',way),label('预留（分钟）',buffer),add),msg,list);
    main.append(box('desk-sensitive atlas-workspace',
      box('atlas-head',box('',node('b','校园出行'),help('先收藏楼名或教室，再按实际路线填写距离。')),
        flex(campus,btn('跨校区班车',()=>leaveFor('bus')),btn('附近自习室',()=>open('room')))),
      flex(jump,serviceLink('清水河校区图','https://www.jwc.uestc.edu.cn/info/57')),
      help('仅点击高德地图链接时发送校区与查询地点。路线和入口保存在本机，估算不使用实时定位。'),storedMap,
      box('atlas-columns',address,route),
      box('studio-panel',flex(node('h3','课间与考试出行'),date,btn('今天',()=>jumpDate(0)),btn('明天',()=>jumpDate(1))),
        help('按当天课表和考试顺序估算。第一站从常用起点出发，此后只使用相邻地点间登记的距离。'),itinerary)));
    if(start.place)fillPlace(start);else draw();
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
.atlas-head,.atlas-stage{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.atlas-head{padding:16px 20px;border-radius:20px;background:linear-gradient(110deg,var(--accent-soft),var(--sky),var(--mint));margin-bottom:12px}
.atlas-head b{font-size:18px}
.atlas-head p,.atlas-copy p{margin:2px 0}
.atlas-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(355px,100%),1fr));gap:14px}
.atlas-columns .studio-panel{margin:0}
.atlas-workspace .desk-flex,.atlas-actions{display:flex;gap:8px;flex-wrap:wrap}
.atlas-workspace .desk-flex>*{min-width:0;max-width:100%}
.atlas-workspace input,.atlas-workspace select{box-sizing:border-box}
.atlas-workspace input[type=date]{flex:0 1 155px}
.atlas-workspace .desk-flex>h3{margin:0 auto 0 0}
.atlas-itinerary{display:grid;gap:10px}
.atlas-stage{background:var(--bg);padding:14px;border-radius:16px;border:1px solid var(--border)}
.atlas-copy{display:grid;gap:4px;flex:1 1 240px;min-width:0}
.atlas-copy small{font-size:12px;color:var(--sub)}
.atlas-decision{display:grid;gap:6px;justify-items:start}
.atlas-decision b{border-radius:12px;color:var(--accent-deep);background:var(--accent-soft);padding:6px 10px;font-size:13px}
.atlas-stage[data-status=good] b{background:var(--mint);color:var(--ok)}
.atlas-stage[data-status=late] b{background:var(--rose);color:var(--danger)}
@media(prefers-reduced-motion:no-preference){
  .atlas-stage{animation:atlas-enter .22s ease-out}
  @keyframes atlas-enter{from{opacity:.3;transform:translateY(4px)}}
}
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
