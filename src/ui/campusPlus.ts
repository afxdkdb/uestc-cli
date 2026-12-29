import { impactActions } from './impactActions.js';

export const campusPlus = String.raw`
  ${impactActions}
  function groupSettings(privacy, entries, previous) {
    const nav = box('plus-menu'), rail = box('pref-rail'), sections = box('plus-sections');
    const search = inp('search',previous?.query || '', {placeholder:'搜索设置', 'aria-label':'搜索偏好设置'});
    const none = help('没有匹配设置，请换个关键词。');
    none.setAttribute('role','status');
    const heading = main.querySelector('h2');
    const top = box('pref-head', heading, privacy);
    const root = box('plus-settings',nav,sections);
    rail.setAttribute('role','group');
    rail.setAttribute('aria-label','设置分类');
    const groups = entries.map(([key,title,symbol,...children]) => {
      const section = el('section',{className:'plus-group pref-'+key, id:'pref-'+key,'aria-label':title},
        [node('h3',title), ...children]);
      const item = btn(title, () => activate(key));
      item.prepend(icon(symbol));
      item.setAttribute('aria-controls',section.id);
      rail.append(item);
      sections.append(section);
      return {key,section,item};
    });
    function activate(key) {
      root.dataset.current = key;
      for (const group of groups) {
        const active = group.key === key;
        group.section.hidden = !active;
        group.item.setAttribute('aria-pressed',String(active));
      }
      none.hidden = !!key;
      main.scrollTop = 0;
    }
    function filter(preferred) {
      const q = search.value.trim().toLowerCase();
      for (const {item,section} of groups) {
        item.hidden = !!q && !section.textContent.toLowerCase().includes(q);
      }
      const hits = groups.filter(g => !g.item.hidden);
      activate((hits.find(g => g.key === preferred) || hits[0])?.key || '');
    }
    search.oninput = () => filter(root.dataset.current);
    nav.append(box('pref-search',icon('search'),search),rail);
    sections.append(none);
    main.append(top,root);
    filter(previous?.key);
    if (previous?.scroll) main.scrollTop = previous.scroll;
  }

  function updatesQuality() {
    const items = [['schedule','课表'],['exams','考表'],['card','校园卡'],['power','电量'],['inbox','消息'],['news','公告']];
    const missing = [], stale = [], failed = [], loading = [];
    for (const [key,title] of items) {
      if (pendingModules.has(key)) loading.push(title);
      else if (moduleErrors.has(key)) failed.push(title);
      else if (!stamps[key]) missing.push(title);
      else if (Date.now() - stamps[key] > 86400000) stale.push(title);
    }
    return [[failed,'更新失败'],[loading,'加载中'],[stale,'超过一天'],[missing,'未记录更新时间']]
      .filter(([v])=>v.length).map(([v,t])=>v.join('、')+' '+t).join(' · ') || '六项数据均在 24 小时内更新';
  }
  function nextTravel(row) {
    const campus = place => /清水河/.test(place) ? 'sh-qsh' : /沙河/.test(place) ? 'qsh-sh' : prefs.destinations?.['r:'+place];
    const before = planningRows().filter(t => t !== row && !t.done && t.date === row.date && t.to && t.from &&
      t.from < row.from && ['课程','考试'].includes(t.kind)).at(-1);
    const origin = before ? campus(before.place) : prefs.fromCampus;
    const dest = campus(row.place);
    if (!origin || !dest) return '请确认出发地和上课校区';
    if (origin !== dest) return '同校区，无需换乘';
    const earliest = Math.max(row.date === nowDay ? minute(nowTime)+1 : 0, before ? minute(before.to) : 0);
    const type = row.date === prefs.holiday ? 'weekend' : busDayType(new Date(row.date+'T00:00Z').getUTCDay());
    const {best,backup} = tripAdvice(origin,row.date,earliest,minute(row.from),Number(prefs.transit || 60),type);
    return (origin === 'qsh-sh' ? '清水河 → 沙河' : '沙河 → 清水河') +
      (best ? ' · 建议 ' + best + ' 出发' : ' · 预计没有能按时到达的班次' + (backup ? '，下一班 '+backup : ''));
  }
  function impacts() {
    const changes = (prefs.activity || []).filter(i=>['课表','考表'].includes(i.kind) &&
      i.at > Math.max(prefs.impactSeen || 0,Date.now()-14*86400000) && (!i.term || i.term === currentTerm()));
    return changes;
  }
  function matchChanges(change, rows, now) {
    const ref=change.target;
    // Old title-only entries can be ambiguous, even when only one future row remains.
    if(!ref || !change.termKey || /未列出|已移除/.test(change.note))return [];
    const matches=rows.filter(r=>{
      if(r.termKey!==change.termKey || !r.from || !r.to || r.date+r.from<now)return false;
      if(change.kind==='考表')return r.kind==='考试' && ref.examId && r.examId===ref.examId &&
        r.date===ref.date && r.from===ref.from;
      return r.kind==='课程' && change.termStart===r.termStart && Array.isArray(ref.keys) && ref.keys.includes(r.occurrenceKey) &&
        (!ref.sectionId || ref.sectionId===r.sectionId) && (ref.room==null || ref.room===(r.place||'')) &&
        (ref.teacher==null || ref.teacher===(r.teacher||''));
    });
    const unique=new Set(matches.map(r=>r.occurrenceKey||r.examId));
    return matches.length===unique.size ? matches : [];
  }
  panels.impact = () => {
    const changes = impacts();
    const panel = box('desk-sensitive plus-results');
    main.append(panel);
    panel.append(help('对照最近两周的变化和当前课表，班车按内置时刻估算。'+updatesQuality()));
    if (!changes.length) panel.append(help('暂无未读的课表或考表变化。'));
    const flexible=new Set();
    for (const change of changes) {
      const affected=matchChanges(change,planningRows(),nowDay+nowTime);
      const row=affected[0];
      const block = box('plus-group',node('strong',change.title),help(fmt(change.at)+' · '+change.note));
      if (!row?.from || !row.to || /未列出|已移除/.test(change.note)) {
        block.append(help('请核对原安排及相关提醒。'),btn('查看日程',()=>open('plan')));
      } else {
        const clash = planningRows().filter(t=>!t.done && t.from && affected.some(r=>t!==r &&
          t.date===r.date && t.from<r.to && t.to>r.from));
        if(affected.length>1)block.append(help('涉及 '+affected.length+' 次上课，下方列出最近一次和全部冲突。'));
        const late = row.examId ? planningRows().filter(t=>t.exam===row.examId && !t.done && t.date+t.to>row.date+row.from) : [];
        block.append(line(row.date+' '+row.from+'–'+row.to+' · '+(row.place || '地点待定'), nextTravel(row)));
        const routes=el('details',{className:'lesson-ledger'},[node('summary','逐次核对通勤 · '+affected.length+' 次')]);
        for (const r of affected) {
          const legs=atlasDay(planningRows(),r.date);
          for(const leg of legs.filter(l=>l.event===r||l.before===r))
            routes.append(line(r.date+' · '+leg.event.name+' · '+leg.title,leg.detail));
        }
        block.append(routes);
        for(const r of [...clash,...late])if(r.id)flexible.add(r);
        for (const t of new Set([...clash,...late])) block.append(line(t.name, late.includes(t)?'复习晚于考试时间':'时间冲突 · '+t.date+' '+t.from+'–'+t.to,
          t.id ? btn('编辑安排',()=>open('reviewTask',t)) : btn('查看日程',()=>open('plan'))));
        block.append(flex(btn('查看班车',()=>{modal.close();navigate('bus');}),
          btn('调整复习',()=>open(row.examId?'studyPlan':'revision',row.examId)),
          btn('更新提醒',()=>{scheduleTray();open('settings',{key:'reminders'});})));
      }
      panel.append(block);
    }
    impactPreview(panel,flexible);
    panel.append(flex(btn('完整时间线',()=>open('timeline')),btn('标为已阅',()=>{
      prefs.impactSeen = Math.max(prefs.impactSeen || 0, ...changes.map(c=>c.at));
      save();renderIntelligence();open('impact');
    })));
  };
  function renderIntelligence() {
    const home = $('view-today'), mount = $('plusHome');
    if (!mount) return;
    const focus = !!prefs.focusWeekOn && !layout.private;
    home.classList.toggle('plus-exam',focus);
    const near = planningRows().find(t=>t.kind==='考试' && t.date+(t.to || '23:59')>=nowDay+nowTime && t.date<=dayShift(nowDay,14));
    const changed = impacts().length;
    const hour = +nowTime.slice(0,2);
    const next = planningRows().find(t=>!t.done && t.date===nowDay && t.from>nowTime && ['课程','考试'].includes(t.kind));
    const title = focus ? '考试周专注' : near && prefs.examMode!=='off' ? '考试临近' : hour<12 ? '今天的安排' : hour<18 ? '接下来的安排' : '今晚与明天';
    const actions = flex();
    if (changed) actions.append(btn('查看 '+changed+' 项变化',()=>open('impact'),'primary'));
    if (near && prefs.examMode!=='off' || focus) actions.append(btn(focus?'退出专注':'进入考试周',()=>{
      prefs.focusWeekOn = !focus;save();renderIntelligence();
    },'primary'));
    const tabs = [['availability',studyRoom?'自习协作中':'约自习'],['watch','生活预测'],['recap','年度报告']];
    for (const [k,v] of tabs) if (!focus || k==='availability') actions.append(btn(v,()=>open(k)));
    const note = focus ? (near ? near.name + ' · ' + near.date + ' ' + (near.from||'时间待定') : '请核对考表')
      : hour >=18 ? '明天有 '+planningRows().filter(t=>t.date===dayShift(nowDay,1) && t.kind==='课程').length+' 节已知课程'
      : next ? next.from+' · '+next.name : todoSummary();
    mount.replaceChildren(box('plus-top',box('',node('strong',title),node('small',note)),actions));
    if (focus) {
      const tasks = planningRows().filter(t=>t.kind==='复习' && t.date===nowDay);
      const done = tasks.filter(t=>t.done).length;
      const tick = btn('',()=>{open('revision');});
      function paintTimer() {
        const sec = Math.max(0,Math.ceil(((prefs.focus?.end||0)-Date.now())/1000));
        tick.textContent = sec ? '番茄钟 '+two(Math.floor(sec/60))+':'+two(sec%60) : '番茄钟 · 复习计划';
      }
      paintTimer();
      tick.id='plusClock';
      mount.append(line('今日复习 '+done+'/'+tasks.length,tasks.filter(t=>!t.done).map(t=>t.name).join(' · ') || '暂无未完成的复习任务',tick,btn('查自习室',()=>open('room'))));
      if (tasks.length) mount.append(el('progress',{max:tasks.length,value:done,'aria-label':'今日复习进度'}));
    }
    sceneHome(mount, focus, near);
    mount.hidden = !!layout.private;
  }

  // Keep a live room across navigation, but never across identities or privacy changes.
  let studyRoom, roomGeneration=0;
  function leaveStudyRoom() {
    roomGeneration++;
    if(!studyRoom)return;
    studyRoom.close();
    studyRoom=undefined;
    if(view==='availability' && modal.open)open('availability');
    if(nowDay && state.brief)renderIntelligence();
  }
  document.addEventListener('campus-signed-out',leaveStudyRoom);
  window.addEventListener('pagehide',leaveStudyRoom);
  async function startStudyRoom(slots, dorm=false, resume) {
    if(layout.private || studyRoom || view!=='availability') return;
    if(!dorm && !resume && typeof RTCPeerConnection!=='function') {notifyUI('当前环境不支持实时连接，请使用空档码。');return;}
    const account=owner, generation=++roomGeneration;
    const active=()=>owner===account && generation===roomGeneration && !layout.private;
    const current=s=>freeSessions(s.date,(minute(s.to)-minute(s.from))/60).find(v=>v.from===s.from&&v.to===s.to);
    try {
      const {createStudyRoom}=await feature('studyRoom');
      if(!active() || view!=='availability' || !modal.open)return;
      if(slots && slots.some(s=>!current(s))) {notifyUI('空档已变化，请重新选择。');return;}
      studyRoom=createStudyRoom({
        slots,dorm,resume,active,leave:leaveStudyRoom,free:s=>!!current(s),
        save(board,id,edits) {
          if(!active() || !account)return false;
          const previous=prefs.roomHistory||[];
          const key=board.roomId||resume?.key;
          if(!key)return false;
          const copy={key,board:JSON.parse(JSON.stringify(board)),edits:structuredClone(edits),id,at:Date.now()};
          prefs.roomHistory=[copy,...previous.filter(v=>v.key!==key || v.id!==id)].slice(0,8);
          if(!store(account,prefs)){prefs.roomHistory=previous;return false;}
          return true;
        },
        rooms(s) {
          if(!active())return;
          const first=PERIODS.find(([,start])=>start===s.from);
          const last=PERIODS.findLast(([,start])=>start<s.to);
          if(first && last)open('room',{date:s.date,from:s.from,to:s.to,first:String(first[0]),last:String(last[0])});
          else open('room');
        },
        add(s) {
          if(!active() || !owner)return '请使用已登录的账号添加日程。';
          const before=prefs.tasks || [];
          if(before.some(r=>r.name==='共同自习' && r.date===s.date && r.from===s.from && r.to===s.to))return '这次自习已经在日程中。';
          if(!current(s))return '这个时段已过或有冲突，请先核对日程。';
          prefs.tasks=[...before,{id:crypto.randomUUID(),name:'共同自习',kind:'复习',date:s.date,from:s.from,to:s.to,done:false}];
          if(!save()){prefs.tasks=before;return '保存失败，请检查本机存储。';}
          makeIndex();todayStrip();
          return '已加入我的日程。';
        }
      });
      open('availability');
      renderIntelligence();
    } catch {if(active())notifyUI('无法开启协作，请刷新后重试或使用空档码。');}
  }

  // Only dates and explicitly selected intervals leave the current device.
  function sharedSlots(own, codes) {
    const matches = [...own];
    for (const code of codes) {
      if (!/^CD1:\d{4}-\d\d-\d\d:(?:[0-2]\d[0-5]\d-[0-2]\d[0-5]\d,?){1,32}$/.test(code)) throw Error('请每行粘贴一份完整的空档码');
      const [,date,text] = code.split(':');
      const ranges = text.split(',').map(v=>v.split('-'));
      if (!examDate(date)||ranges.some(([a,b])=>!b||a>=b||b>'2359')) throw Error('空档码中的时间无效');
      for (let i=matches.length-1;i>=0;i--) {
        const slot = matches[i];
        if (slot.date!==date || !ranges.some(([a,b])=>a<=slot.from.replace(':','') && b>=slot.to.replace(':',''))) matches.splice(i,1);
      }
    }
    return matches;
  }
  panels.availability = () => {
    if(layout.private){main.append(help('请退出隐私模式后使用协作。'));return;}
    if(studyRoom){main.append(studyRoom.root);return;}
    const date = inp('date',nowDay,{min:nowDay,max:dayShift(nowDay,90)});
    const duration = select([['60','1 小时'],['90','90 分钟'],['120','2 小时'],['180','3 小时']],'90','连续时长');
    const slots = flex(), results = box('plus-results'), code = el('textarea',{readOnly:true,rows:2,'aria-label':'我的空档码'});
    const others = el('textarea',{rows:3,maxlength:8000,placeholder:'每位同学一行空档码','aria-label':'同学的空档码'});
    let candidates = [];
    const selected = () => candidates.filter((s,i)=>slots.querySelectorAll('input')[i]?.checked);
    const reset = () => {code.value='';results.replaceChildren();};
    function draw() {
      reset();slots.replaceChildren();
      if (!date.value || !date.validity.valid) return;
      candidates = freeSessions(date.value,+duration.value/60);
      for (const s of candidates) slots.append(label(s.from+'–'+s.to,inp('checkbox','1')));
      if (!candidates.length) slots.append(help('当天没有已知的连续空档，试试其他日期。'));
    }
    function valid() {
      const check = freeSessions(date.value,+duration.value/60);
      const mine = selected();
      if (!mine.length || mine.some(s=>!check.some(c=>c.date===s.date && c.from===s.from && c.to===s.to))) {
        reset();notifyUI('请选择仍然空闲的时段。课表变化后请重新选择。');return [];
      }
      return mine;
    }
    date.onchange=duration.onchange=draw;
    slots.onchange=reset;
    others.oninput=()=>results.replaceChildren();
    draw();
    const entry=box('room-entry plus-top',
      box('',node('strong','实时约自习'),help('勾选时间后发起，或用同学的邀请加入。最多 8 人投票、共用清单。')),
      flex(btn('发起协作',()=>{const mine=valid();if(mine.length)startStudyRoom(mine);},'primary'),btn('加入协作',()=>startStudyRoom()),
        btn('创建共享宿舍',()=>startStudyRoom(undefined,true))));
    const recent=box('plus-group',node('strong','本机房间历史'),
      help('保留本账号最近 8 个房间的投票、任务和账本，不保存配对码或网络凭据。恢复后请重新邀请原成员。'));
    for(const r of prefs.roomHistory||[]) {
      const title=r.board.dorm?'共享宿舍':'约自习 · '+r.board.slots[0]?.date;
      const roles=r.board.members.map(m=>m.name).filter(Boolean);
      recent.append(line(title+' · '+(r.id?'成员':'发起人'),
        [fmt(r.at),r.board.members.length+' 人',r.board.tasks.length+' 项任务',
          r.board.dorm?r.board.dorm.length+' 笔记录':'',r.edits?.length?r.edits.length+' 项离线修改':'',roles.join('、')].filter(Boolean).join(' · '),
        btn(r.id?'查看并重连':'恢复房间',()=>startStudyRoom(undefined,false,r)),
        btn('删除历史',()=>{
          if(!confirm('仅从本机删除这条房间历史？'))return;
          const before=prefs.roomHistory;
          prefs.roomHistory=before.filter(row=>row!==r);
          if(!store(owner,prefs))prefs.roomHistory=before;
          open('availability');
        })));
    }
    recent.hidden=!prefs.roomHistory?.length;
    main.append(box('desk-sensitive plus-results',
      entry,recent,help('按教学节次推荐，勾选愿意分享的时段。空档码仅包含日期和时间，不含姓名、账号或课表。'),
      help(updatesQuality()),flex(label('自习日期',date),label('连续时长',duration)),slots,
      btn('生成我的空档码',()=>{
        const mine = valid();
        if (mine.length) {code.value='CD1:'+date.value+':'+mine.map(t=>(t.from+'-'+t.to).replaceAll(':','')).join(',');code.select();}
      }),code,others,btn('寻找共同空档',()=>{
        results.replaceChildren();
        const mine=valid();
        if (!mine.length) return;
        try {
          const codes=others.value.trim().split(/\s+/).filter(Boolean);
          const shared = sharedSlots(mine,codes);
          results.append(help((codes.length+1)+' 人 · '+shared.length+' 个可选时段'));
          for (const s of shared) results.append(line(s.date,s.from+'–'+s.to,btn('查询空教室',()=>open('room',s))));
        } catch(e){notifyUI(e.message);}
      },'primary'),results));
  };
`;
