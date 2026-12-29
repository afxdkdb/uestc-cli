export const studyPlanner = String.raw`
  const studyDefaults = ['08:00', '12:00', '14:00', '17:30', '19:00', '22:00'];
  // The agenda includes real dates from every saved timetable. Keep current-term
  // widgets and reminders on their existing index.
  const planningRows = () => typeof agendaIndex !== 'undefined' && agendaIndex.length ? agendaIndex : index;
  function rememberedStudy() {
    const m=prefs.studyMemory;
    if(!m || (typeof layout!=='undefined' && layout.private)) return {};
    return {late:m.late===true, weekdays:m.weekdays===true, minutes:[25,45,50,60,90].includes(m.minutes)?m.minutes:50};
  }
  function studyBlocks(
    e,
    windows = prefs.studyWindows || studyDefaults,
    ignore = new Set(),
    travel = prefs.travel ?? 30
  ) {
    const until = when(e.day, e.start) - travel * 60000;
    const blocks = [];
    const now = Date.now();
    const limit = dayShift(nowDay, 180);
    const memory=rememberedStudy();
    const bookings = new Map();
    for (const row of planningRows()) {
      if (row.done || row.date < nowDay || row.date > e.day || ignore.has(row.id)) continue;
      if (!bookings.has(row.date)) bookings.set(row.date, []);
      bookings.get(row.date).push(row);
    }
    for (let date = nowDay; date <= e.day && date <= limit; date = dayShift(date, 1)) {
      if (memory.weekdays && [0,6].includes(new Date(date+'T00:00:00Z').getUTCDay())) continue;
      const midnight = when(date, '00:00');
      const busy = (bookings.get(date) || []).sort((a,b)=>(a.from||'').localeCompare(b.from||''));
      // A paper without a time range blocks the whole date until the timetable is confirmed.
      if (busy.some((r) => r.kind === '考试' && (!r.from || !r.to))) continue;
      for (let i = 0; i < windows.length; i += 2) {
        let cursor = Math.max(memory.late?600:0,minute(windows[i]), Math.floor((now - midnight) / 60000) + 1);
        const end = Math.min(minute(windows[i + 1]), Math.floor((until - midnight) / 60000));
        if (cursor >= end) continue;
        for (const r of busy) {
          if (!r.from || !r.to) continue;
          if (minute(r.from) > cursor) blocks.push({ date, start: cursor, end: Math.min(end, minute(r.from)) });
          cursor = Math.max(cursor, minute(r.to));
          if (cursor >= end) break;
        }
        if (cursor < end) blocks.push({ date, start: cursor, end });
      }
    }
    return blocks;
  }
  function studyTime(e) {
    return (studyBlocks(e).reduce((s, b) => s + b.end - b.start, 0) / 60).toFixed(1);
  }
  function chooseSessions(blocks, duration, count, dailyLimit = Infinity) {
    const days = new Map();
    for (const b of blocks) {
      for (let m = Math.ceil(b.start / 5) * 5; m + duration <= b.end; m += duration + 10) {
        if (!days.has(b.date)) days.set(b.date, []);
        if((days.get(b.date).length+1)*duration>dailyLimit)break;
        days.get(b.date).push({ date: b.date, from: clock(m), to: clock(m + duration) });
      }
    }
    // Distribute backwards from the exam, one session per available day per round.
    const result = [],
      lists = [...days.values()].reverse();
    for (let i = 0; result.length < count; i++) {
      const previous = result.length;
      for (const slots of lists) {
        if (slots[i]) result.push(slots[i]);
        if (result.length === count) break;
      }
      if (previous === result.length) break;
    }
    return result.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
  }
  function shiftReviews() {
    if (!prefs.rollReviews || !owner || (modal.open && ($('taskForm') || view === 'studyPlan'))) return;
    const exams = state.exams.map(toExam);
    let moved = 0;
    for (const t of prefs.tasks || []) {
      if (!t.generated || t.done) continue;
      const e = exams.find((r) => examKey(r) === t.exam);
      if (!e?.day || !e.start || when(e.day, e.start) <= Date.now()) continue;
      if (when(t.date, t.from) <= Date.now() && when(t.date, t.to) > Date.now()) continue;
      if (
        when(t.date, t.to) > Date.now() &&
        when(t.date, t.to) <= when(e.day, e.start) - (prefs.travel ?? 30) * 60000 &&
        !t.conflict
      )
        continue;
      const [slot] = chooseSessions(studyBlocks(e, undefined, new Set([t.id])), minute(t.to) - minute(t.from), 1);
      if (slot) {
        Object.assign(t, slot);
        moved++;
        makeIndex();
      }
    }
    if (moved) {
      save();
      if (modal.open && ['revision', 'todos', 'plan'].includes(view)) redraw();
      notifyUI('已重新安排 ' + moved + ' 项未完成的自动复习任务');
    }
  }
  function leaveTime(e) {
    if (!e.day || !e.start) return '';
    return '建议 ' + fmt(when(e.day, e.start) - (prefs.travel ?? 30) * 60000) + ' 出发';
  }
  panels.studyPlan = (id) => {
    const e = state.exams.map(toExam).find((x) => examKey(x) === id);
    if (!e?.day || !e.start || when(e.day, e.start) <= Date.now()) {
      main.append(
        help('请先核对考试日期与时间。'),
        btn('返回复习计划', () => open('revision'))
      );
      return;
    }
    const config = prefs.studyConfig?.[id] || {};
    const field = (options, v, title) =>
      select(
        options.map((name, i) => [String(i), name]),
        String(v),
        title
      );
    const difficulty = field(['较易', '中等', '较难'], config.level ?? 1, '课程难度');
    const mastery = field(['刚开始', '有基础', '已熟悉'], config.mastery ?? 1, '掌握程度');
    const goal = inp('number', config.goal ?? 85, { min: 1, max: 100, step: 1 });
    const length = select(
      ['25', '45', '60', '90'].map((n) => [n, n + ' 分钟']),
      String(config.length || 45),
      '每次时长'
    );
    const travel = inp('number', prefs.travel ?? 30, { min: 0, max: 180, step: 5 });
    const windows = (prefs.studyWindows || studyDefaults).map((t) => inp('time', t));
    const preview = box('desk-box');
    const count = inp('number', '', { placeholder: '自动', min: 1, max: 40, step: 1 });
    const roll = inp('checkbox', '');
    roll.checked = !!prefs.rollReviews;
    const build = () => {
      const hours = windows.map((w) => w.value);
      preview.replaceChildren();
      if (
        hours.some((t, i) => !t || (i > 0 && t <= hours[i - 1])) ||
        !goal.value ||
        !travel.value ||
        ![travel, count, goal].every((x) => x.validity.valid)
      ) {
        preview.append(
          help('请按先后顺序填写时间，目标分 1–100，出发提前量 0–180 分钟（5 分钟一档），次数 1–40。')
        );
        return;
      }
      const level = Number(difficulty.value),
        known = Number(mastery.value);
      const duration = Number(length.value);
      const target =
        Number(count.value) ||
        Math.ceil(
          ((2 + level * 2 + 2 * (2 - known) + Math.max(0, Math.ceil((+goal.value - 75) / 10))) * 45) / duration
        );
      const old = (prefs.tasks || []).filter(
        (t) =>
          t.exam === id &&
          t.generated &&
          !t.subtasks?.length && !t.dependsOn?.length && !prefs.tasks.some(row=>row.dependsOn?.includes(t.id)) &&
          !t.done &&
          !(when(t.date, t.from) <= Date.now() && when(t.date, t.to) > Date.now())
      );
      const ignore = new Set(old.map((t) => t.id));
      const slots = chooseSessions(studyBlocks(e, hours, ignore, +travel.value), duration, target);
      preview.append(
        node(
          'strong',
          '考前可排 ' + slots.length + ' / ' + target + ' 次 · 共 ' + slots.length * duration + ' 分钟'
        )
      );
      if (slots.length < target)
        preview.append(help('可用时间不足，还差 ' + (target - slots.length) + ' 次。可缩短单次时长或调整作息。'));
      if (!slots.length) return;
      if (old.length)
        preview.append(
          help('确认将替换本门 ' + old.length + ' 项未完成的自动任务，已完成、进行中和手动编辑的任务保留。')
        );
      const byDay = new Map();
      for (const s of slots) {
        if (!byDay.has(s.date)) byDay.set(s.date, []);
        byDay.get(s.date).push(node('span', s.from + '–' + s.to));
      }
      for (const [date, ranges] of byDay) {
        const day =
          date === nowDay ? '今天' : date === dayShift(nowDay, 1) ? '明天' : '周' + '一二三四五六日'[weekDay(date)];
        preview.append(box('study-day', node('b', date.slice(5) + ' · ' + day), box('', ...ranges)));
      }
      const source = planningRows();
      preview.append(
        btn(
          '确认加入日程',
          () => {
            if (
              source !== planningRows() ||
              !state.exams.map(toExam).some((r) => examKey(r) === id && r.day === e.day && r.start === e.start) ||
              when(slots[0].date, slots[0].from) <= Date.now()
            ) {
              build();
              notifyUI('时间或日程已变化，请重新核对预览。');
              return;
            }
            const batch = crypto.randomUUID();
            const added = slots.map((s, i) => ({
              ...s,
              kind: '复习',
              exam: id,
              generated: batch,
              id: crypto.randomUUID(),
              name: '复习 · ' + e.courseName + ' ' + (i + 1) + '/' + slots.length,
              done: false,
            }));
            prefs.studyWindows = hours;
            prefs.travel = +travel.value;
            prefs.rollReviews = roll.checked;
            (prefs.studyConfig ??= {})[id] = { level, mastery: known, goal: +goal.value, length: duration };
            if(!writeTasks([...(prefs.tasks || []).filter((t) => !ignore.has(t.id)), ...added]))return;
            open('revision', id);
            main.querySelector('h2').after(
              btn('撤销本次排期', () => {
                if(!writeTasks([...prefs.tasks.filter((t) => t.generated !== batch), ...old]))return;
                open('revision', id);
              })
            );
            notifyUI('已添加 ' + added.length + ' 项复习任务');
          },
          'primary'
        )
      );
    };
    main.append(
      flex(
        btn('返回复习计划', () => open('revision', id)),
        node('strong', e.courseName),
        help(e.day + ' ' + e.start)
      ),
      box(
        'desk-box',
        flex(
          label('难度', difficulty),
          label('掌握', mastery),
          label('目标分', goal),
          label('时长', length),
          label('次数', count)
        ),
        help('按难度、基础和目标估算次数，可手动指定。倒排时优先分散到不同日期，连续两次之间留 10 分钟。'),
        node('h3', '每日作息 · 对所有课程生效'),
        flex(
          ...windows.map((w, i) => label(['起床', '午休', '下午开始', '晚餐', '晚上开始', '休息'][i], w)),
          label('提前出发（分钟）', travel)
        ),
        label('自动重排逾期、冲突或改期后超时的自动任务', roll),
        help('仅在页面打开时重排，有空位才移动。确认后保存设置。')
      ),
      preview
    );
    for (const x of [...windows, goal, travel, count, length, difficulty, mastery]) x.oninput = build;
    build();
  };

  let focusTimer;
  function focusTick() {
    const active = prefs.focus;
    if (active && Date.now() >= active.end) {
      delete prefs.focus;
      const date = dayOf(new Date(active.end + 28800000));
      if (!active.break) {
        const log = (prefs.focusLog ??= {});
        log[date] = (log[date] || 0) + 25;
        if(active.course){
          const subjects=(prefs.courseFocus??={});
          const record=(subjects[active.course]??={});
          record[date]=(record[date]||0)+25;
        }
        prefs.restNext = true;
      } else prefs.restNext = false;
      save();
      $('focusControls')?.dispatchEvent(new Event('study-finished'));
      notifyUI(active.break ? '休息结束，可以继续复习了' : '专注完成，已记录 25 分钟');
      alertOnce('ev-focus-' + active.end, '番茄钟', active.break ? '休息结束' : '专注完成，休息 5 分钟吧');
    }
    if (!prefs.focus) clearInterval(focusTimer);
    if ($('plusClock')) {
      const seconds = Math.max(0,Math.ceil(((prefs.focus?.end||0)-Date.now())/1000));
      $('plusClock').textContent=seconds?'番茄钟 '+two(Math.floor(seconds/60))+':'+two(seconds%60):'番茄钟 · 复习计划';
    }
    if (!$('focusControls')) return;
    const current = prefs.focus;
    const s = current ? Math.max(0, Math.ceil((current.end - Date.now()) / 1000)) : 0;
    const log = prefs.focusLog || {};
    const week = Object.entries(log)
      .filter(([d]) => d >= dayShift(nowDay, -6) && d <= nowDay)
      .reduce((sum, [, v]) => sum + v, 0);
    $('focusClock').textContent = current
      ? (current.break ? '休息 ' : '专注 ') + two(Math.floor(s / 60)) + ':' + two(s % 60)
      : '番茄钟';
    $('focusLog').textContent = '今日 ' + (log[nowDay] || 0) + ' 分钟 · 近 7 天 ' + week + ' 分钟';
    $('focusToggle').textContent = current ? '停止计时' : prefs.restNext ? '休息 5 分钟' : '专注 25 分钟';
  }
  function startFocusClock() {
    clearInterval(focusTimer);
    focusTick();
    if (prefs.focus) focusTimer = setInterval(focusTick, 1000);
  }
  function focusTotals(log,day){
    const sum=(from,to)=>Object.entries(log).filter(([d])=>d>=from&&d<=to).reduce((s,[,n])=>s+n,0);
    const today=log[day]||0;
    const current=sum(dayShift(day,-6),day);
    const previous=sum(dayShift(day,-13),dayShift(day,-7));
    const streak=Array.from({length:56},(_,i)=>dayShift(day,i-55)).map(date=>({date,minutes:log[date]||0}));
    return {today,current,previous,month:sum(day.slice(0,7)+'-01',day),streak};
  }
  function focusControls(course='',labelText='') {
    const action = btn('', () => {
      if (prefs.focus) delete prefs.focus;
      else prefs.focus = { end: Date.now() + (prefs.restNext ? 5 : 25) * 60000, break: !!prefs.restNext,course };
      save();
      startFocusClock();
    });
    action.id = 'focusToggle';
    const summary=el('details',{className:'learn-tools'},[node('summary',course?'本课专注与复盘':'专注热力图与复盘')]);
    const content=box('learn-list');
    summary.append(content);
    function report(){
      const log=course?prefs.courseFocus?.[course]||{}:prefs.focusLog||{};
      const day=bj().slice(0,10);
      const {today,current,previous,month,streak}=focusTotals(log,day);
      const grid=box('learn-heat');
      const info=help('每格代表一天，颜色越深表示本日专注时间越长。');
      for(const r of streak){
        const title=r.date+' · '+r.minutes+' 分钟';
        const cell=el('button',{type:'button',title,'aria-label':title,onclick:()=>info.textContent=title,
          'data-fill':r.minutes>=100?4:r.minutes>=75?3:r.minutes>=50?2:r.minutes?1:0});
        grid.append(cell);
      }
      const delta=current-previous;
      content.replaceChildren(stats([['今天',today+' 分'],['近七天',current+' 分'],['本月',month+' 分']]),
        help('近八周专注 · 最近七天较前七天'+(delta===0?'持平':(delta>0?'多':'少')+Math.abs(delta)+' 分钟')+
          ' · 有 '+streak.slice(-7).filter(r=>r.minutes).length+' 天完成专注。'),grid,info);
      if(layout.private)return;
      const next=planningRows().find(r=>r.date>=day&&r.kind==='复习'&&!r.done&&(!labelText||r.name.includes(labelText)));
      if(next)content.append(line('下一项复习 · '+next.name,next.date+' '+(next.from||''),btn('查看日程',()=>open('plan'))));
      const nextDay=dayShift(day,1);
      const free=chooseSessions(studyBlocks({day:nextDay,start:'23:59'},undefined,new Set(),0),25,80)
        .filter(s=>s.date===day)[0];
      if(free)content.append(line('今天的专注空档',free.from+'–'+free.to,
        btn('预填日程',()=>open('reviewTask',{...free,kind:'复习',name:(labelText||'自主学习').slice(0,90)}))));
    }
    const immersive=btn('沉浸专注',async()=>{
      if(layout.private)return;
      const overlay=el('dialog',{className:'learn-immersive desk-sensitive','aria-label':'沉浸专注'});
      const numeral=node('strong','');
      const toggle=btn('',()=>{action.click();tick();},'primary');
      const stop=btn('退出沉浸',()=>overlay.close());
      overlay.append(node('p',prefs.focus&&prefs.focus.course!==course?'正在进行的专注':labelText||'学习时间'),numeral,
        node('p','完成一轮记入 25 分钟 · 按 Esc 或点下方按钮退出'),flex(toggle,stop));
      modal.append(overlay);
      const close=()=>overlay.close();
      const currentOwner=owner;
      const tick=()=>{
        if(!overlay.isConnected||!modal.open||layout.private||owner!==currentOwner){close();return;}
        numeral.textContent=$('focusClock')?.textContent||'番茄钟';
        toggle.textContent=action.textContent;
      };
      overlay.showModal();tick();
      const timer=setInterval(tick,1000);
      modal.addEventListener('close',close,{once:true});
      overlay.addEventListener('close',()=>{
        clearInterval(timer);modal.removeEventListener('close',close);overlay.remove();
        if(document.fullscreenElement===document.documentElement&&entered)document.exitFullscreen().catch(()=>{});
      },{once:true});
      let entered=false;
      if(!document.fullscreenElement&&document.documentElement.requestFullscreen){
        try{await document.documentElement.requestFullscreen();entered=true;
          if(!overlay.open)await document.exitFullscreen();
        }catch{/* Full-viewport dialog remains usable without a fullscreen API. */}
      }
    });
    const group = flex(el('b', { id: 'focusClock' }), el('small', { id: 'focusLog' }), action,immersive);
    group.id = 'focusControls';
    group.addEventListener('study-finished',()=>{summary.open=true;report();});
    summary.ontoggle=()=>{if(summary.open)report();};
    return box('learn-list desk-sensitive',group,summary);
  }
`;
