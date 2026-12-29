export const termPicker = String.raw`
  const picker = select([], '', '课表学期');
  picker.id = 'scheduleTerm';
  const termStatus = el('span', {role:'status', className:'term-status'});
  const fillTerms = btn('补齐课表', () => loadTerms());
  fillTerms.title = '从教务系统依次获取尚未保存的学期，保留已有课表';
  const toAgenda = btn('查看日程', () => {
    const start = viewedTerm()?.calendar?.startDate;
    if (!start) return;
    anchor = dayShift(start, (state.selectedWeek - 1) * 7);
    period = 'week';
    selectPlanPart('plan-agenda');
    navigate('plan');
  });
  const fixDates = btn('设置校历', () => open('settings', {key:'academic'}));
  const toolbar = box('term-toolbar', box('term-select', icon('calendar'), picker),
    flex(toAgenda, fillTerms, fixDates), termStatus);
  const termHelp = box('term-help');
  termHelp.hidden = true;
  const library = el('details',{className:'term-library'});
  const shelf = box('term-shelf');
  const stopTerms = btn('完成本次后停止',()=>{stopRequested=true;stopTerms.disabled=true;});
  stopTerms.hidden=true;
  library.append(node('summary','学期管理中心'),shelf);
  library.ontoggle=()=>{if(library.open) renderShelf();};
  toolbar.append(stopTerms);
  document.querySelector('.weekbar').after(toolbar, termHelp, library);
  let stopRequested=false;
  function inStudyRange(t) {
    const year=Number(t.key.slice(0,4));
    const range=prefs.schoolYears;
    return !range || !year || (year>=range.start && year<range.start+range.years);
  }
  function renderShelf() {
    if (!library.open) return;
    const first=inp('number',prefs.schoolYears?.start || '',{min:1990,max:2100,placeholder:'不限'});
    const years=inp('number',prefs.schoolYears?.years || 4,{min:1,max:12});
    const range=flex(label('入学年份',first),label('学制（年）',years),btn('应用范围',()=>{
      if(!first.validity.valid || !years.validity.valid || !years.value || first.validity.badInput)
        return notifyUI('请填写有效年份与 1 到 12 年的学制。');
      if(first.value)prefs.schoolYears={start:+first.value,years:+years.value};
      else delete prefs.schoolYears;
      save();renderShelf();
    }));
    const list=box('term-cards');
    const rows=books.filter(t=>inStudyRange(t)||t.saved||t.current);
    for(const t of rows){
      const meta=t.saved ? t.courses.length+' 条课程'+(t.calendar?.startDate?' · '+t.calendar.startDate+' 开学':' · 待补校历'):'尚未获取课表';
      const actions=flex();
      if(t.saved)actions.append(btn('查看课表',()=>viewTable(t)));
      if(!state.mode && owner && t.semesterId && inStudyRange(t))
        actions.append(btn(t.saved?'更新课表':'获取课表',()=>loadTerms(t.key,true)));
      if(t.saved && !t.calendar?.startDate && !state.mode)actions.append(btn('设置校历',()=>fixDates.click()));
      for(const button of actions.children)button.disabled=loadingTerms;
      const desc=t.papers?.length ? t.papers.length+' 场考试' : t.paperTime ? '暂无考试' : '考表未获取';
      const stamp=t.syncedAt ? new Date(t.syncedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'';
      const card=box('term-card',node('strong',termName(t)+(t.current?' · 本学期':'')),node('small',meta),
        node('small',desc+(stamp?' · 课表更新 '+stamp:'')),actions);
      card.classList.toggle('selected',viewedTerm()?.key===t.key);
      list.append(card);
    }
    const exportAll=btn('导出全部学期日历',()=>toCalendar(agendaIndex.filter(t=>['课程','考试'].includes(t.kind))));
    exportAll.disabled=layout.private || !agendaIndex.some(t=>['课程','考试'].includes(t.kind));
    shelf.replaceChildren(range,help('范围仅影响批量补齐。留空入学年份恢复全部。已保存的课表始终保留，日历仅导出有日期的课程和考试。'),list,exportAll);
  }

  let books = [], loadingTerms = false;
  const viewedTerm = () => books.find(t => archive ? t.key === archive.key : t.current);
  const termName = t => /^\d+$/.test(t.key) ? '学期 ' + t.key : termTitle(t.key);
  function rebuildBooks() {
    const cal = new Map();
    for (const t of state.calendar || []) cal.set(t.academicYear + '-' + t.semester.match(/[12]/)?.[0], t);
    const b = state.brief;
    const activeId = b.cacheStatus?.semesterId;
    const catalog = state.scheduleTerms || [];
    const labels = new Map(termList.map(t => [t.id, termKey(t.label)]));
    const activeKey = state.calendarLabel || labels.get(activeId) ||
      termKey(catalog.find(t => t.id === activeId)?.label || activeId) || '本学期';
    if (b.term?.startDate) cal.set(activeKey, b.term);
    const byKey = new Map();
    const put = (id, key, table) => {
      if (!key) return;
      const existing = byKey.get(key);
      const current = key === activeKey;
      let courses = existing?.courses;
      if (current) courses = state.courses;
      else if (table?.courses?.length) {
        const changes = prefs.lessons?.[id] || prefs.lessons?.[key] || [];
        courses = withAdjustments(lessonVersion(table)?.courses || table.courses, changes);
      }
      byKey.set(key, {
        key, current, label:key, calendar:cal.get(key), semesterId:id || existing?.semesterId, courses,
        source:table?.courses?.length ? table : existing?.source,
        syncedAt:table?.syncedAt || existing?.syncedAt || (current ? stamps.schedule : undefined),
        papers:current ? state.exams : table?.papers?.filter(__uestcClient.isActiveExam) || existing?.papers,
        paperTime:current ? stamps.exams : table?.paperTime || existing?.paperTime,
        saved: current ? !!(original.length || courses.length) : !!(table?.courses?.length || existing?.saved),
      });
    };
    put(activeId, activeKey);
    if (!termList.length && !catalog.some(t => !t.courses)) {
      for (const key of cal.keys()) if (!byKey.has(key) && !state.mode) put('', key);
    }
    for (const t of catalog) put(t.id, labels.get(t.id) || termKey(t.label), t);
    for (const t of termList) put(t.id, termKey(t.label));
    books = [...byKey.values()].sort((a,b) => b.key.localeCompare(a.key));
    if (archive) archive = books.find(t => !t.current && t.saved && t.key === archive.key) || null;
    picker.replaceChildren(...books.map(t => el('option', {
      value:t.key, text: termName(t) + (t.current ? ' · 本学期' : t.saved ? '' : ' · 未获取')
    })));
    paintTerm();
  }
  function paintTerm(note) {
    const t = viewedTerm();
    if (!t) return;
    if (picker.value !== t.key) picker.value = t.key;
    picker.disabled = loadingTerms;
    stopTerms.hidden=!loadingTerms;
    renderShelf();
    fillTerms.hidden = !!state.mode || !owner;
    fillTerms.disabled = loadingTerms;
    fillTerms.textContent = loadingTerms ? '正在获取…' : '补齐课表';
    toAgenda.disabled = !t.calendar?.startDate;
    fixDates.hidden = !!t.calendar?.startDate || !!state.mode;
    const restored=lessonVersion(t.source);
    termStatus.textContent = (restored?'本机历史课表 · '+lessonStamp(restored.syncedAt)+' · 管理课表可返回最新。':'')+(note || (!t.saved ? '课表尚未获取' : t.calendar?.startDate
      ? (t.courses?.length || 0) + ' 条课程 · ' + t.calendar.startDate + ' 起 · ' +
        books.filter(row => row.saved && row.calendar).length + ' 个学期已排入日程'
      : '缺少第一周日期，设置校历后可排入日程。'));
  }
  function viewTable(t) {
    archive = t.current ? null : t;
    const weeks = t.courses.flatMap(c => c.weeks).filter(w => w > 0);
    state.selectedWeek = t.current ? state.currentWeek || 1 : weeks.length ? Math.min(weekLimit(), ...weeks) : 1;
    if (archive && tableMode === 'day') {
      const first = t.courses.find(c => c.weeks.includes(state.selectedWeek));
      if (first?.slots[0]) singleDay.value = String(first.slots[0].dayOfWeek);
    } else if (!archive && tableMode === 'day') singleDay.value = String(state.brief.dayOfWeek);
    $('courseDrawer').classList.remove('show');
    renderTimetable();
    paintTerm();
    saveWorkspace();
  }
  async function loadTerms(wanted,force=false) {
    if (busy || loadingTerms || pendingMessageReads.size) return paintTerm('请等待当前操作结束。');
    if (!owner || state.mode || state.health !== 'active') return paintTerm('未获取该学期课表，请在线登录后补齐。');
    const account = owner;
    termHelp.hidden = true;
    let saved = 0, empty = 0, message = '', challenge;
    stopRequested=false;
    stopTerms.disabled=false;
    loadingTerms = true;
    setBusy(true);
    try {
      paintTerm('正在核对教务学期…');
      const terms = await apiGet('/api/campus/terms');
      if (owner !== account) return;
      if (!Array.isArray(terms) || !terms.length) throw Error('暂未取得学期列表，已保留本地课表。');
      termList = terms;
      rebuildBooks();
      const available = new Set(terms.map(t => t.id));
      const targets = books.filter(t => (!t.saved || (force && wanted===t.key)) && (wanted || inStudyRange(t)) && available.has(t.semesterId) &&
        /^\d{1,10}$/.test(t.semesterId) && (!wanted || t.key === wanted));
      if (wanted && !targets.length) message = '学校列表中暂无该学期，已保留当前视图。';
      for (const [i, t] of targets.entries()) {
        if (account !== owner) return;
        if(stopRequested){message='已停止 · 本次已保存 '+saved+' 个学期';break;}
        paintTerm('正在获取 ' + termName(t) + '（' + (i + 1) + '/' + targets.length + '）');
        const r = await apiPost('/api/academic/schedule?term=' + t.semesterId, {});
        if (r.count) saved++;
        else empty++;
      }
      message ||= saved || empty ? '已补齐 ' + saved + ' 个学期' + (empty ? ' · ' + empty + ' 个学期未返回课程' : '') : '范围内的课表均已保存或暂无可补齐的学期。';
    } catch (e) {
      message = (saved ? '已保存 ' + saved + ' 个学期。' : '') + e.message;
      if (e.kind === 'unauthenticated' || e.kind === 'captcha') challenge = e;
    } finally {
      try {
        if (saved && account === owner) {
          const data = await get('local');
          if (account !== owner || data.brief.principal !== state.brief.principal) return;
          const before = viewedTerm()?.key, week = state.selectedWeek;
          applyAcademicData(state.brief, data, 'schedule');
          const target = books.find(t => t.key === (wanted || before) && t.saved);
          if (target && wanted) viewTable(target);
          else if (target && !target.current) {
            archive = target;
            state.selectedWeek = Math.min(week, weekLimit());
            renderTimetable();
          }
          if (view === 'plan') redraw();
        }
      } catch {
        message = '课表已保存，请刷新页面查看。';
      } finally {
        loadingTerms = false;
        setBusy(false);
        if (challenge && account === owner) {
          termHelp.hidden = false;
          termHelp.textContent = message;
          const resume = challenge.authScope==='webvpn' && challenge.requiresMfa && beginVpn && !stopRequested;
          academicHelp(termHelp, challenge, resume ? async()=>{
            if(account===owner)await loadTerms(wanted,force);
          } : undefined);
          message = resume?'完成学校验证后继续本次课表获取。':'通过验证后，请再点「补齐课表」。';
        }
        paintTerm(account === owner ? message : '');
      }
    }
  }
  picker.onchange = () => {
    const t = books.find(t => t.key === picker.value);
    if (!t || loadingTerms) return paintTerm();
    if (t.current || t.saved) viewTable(t);
    else void loadTerms(t.key);
  };

  function agendaTerms(choose) {
    const ready = books.filter(t => t.saved && t.calendar?.startDate);
    const missing = books.filter(t => t.saved && !t.calendar?.startDate);
    const jump = select([['', '跳转到学期'], ...ready.map(t => [t.key, termName(t)])], '', '日程学期');
    jump.onchange = () => {
      const t = ready.find(t => t.key === jump.value);
      if (!t) return;
      const first = agendaIndex.find(e => e.termKey === t.key);
      choose(first?.date || t.calendar.startDate, 'week');
    };
    const row = box('term-jump', node('span', '全部学期 · ' + ready.length + ' 份课表'), jump);
    if (missing.length) row.append(btn(missing.length + ' 个学期待设置校历', () => open('settings',{key:'academic'})));
    return row;
  }
`;
