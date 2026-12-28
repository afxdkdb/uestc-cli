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
  document.querySelector('.weekbar').after(toolbar, termHelp);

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
        courses = withAdjustments(table.courses, changes);
      }
      byKey.set(key, {
        key, current, label:key, calendar:cal.get(key), semesterId:id || existing?.semesterId, courses,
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
    fillTerms.hidden = !!state.mode || !owner;
    fillTerms.disabled = loadingTerms;
    fillTerms.textContent = loadingTerms ? '正在获取…' : '补齐课表';
    toAgenda.disabled = !t.calendar?.startDate;
    fixDates.hidden = !!t.calendar?.startDate || !!state.mode;
    termStatus.textContent = note || (!t.saved ? '课表尚未获取' : t.calendar?.startDate
      ? (t.courses?.length || 0) + ' 条课程 · ' + t.calendar.startDate + ' 起 · ' +
        books.filter(row => row.saved && row.calendar).length + ' 个学期已排入日程'
      : '缺少第一周日期，设置校历后可排入日程。');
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
    saveWorkspace();
  }
  async function loadTerms(wanted) {
    if (busy || loadingTerms || pendingMessageReads.size) return paintTerm('请等待当前操作结束。');
    if (!owner || state.mode || state.health !== 'active') return paintTerm('未获取该学期课表，请在线登录后补齐。');
    const account = owner;
    termHelp.hidden = true;
    let saved = 0, empty = 0, message = '', challenge;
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
      const targets = books.filter(t => !t.saved && available.has(t.semesterId) &&
        /^\d{1,10}$/.test(t.semesterId) && (!wanted || t.key === wanted));
      if (wanted && !targets.length) message = '学校列表中暂无该学期，已保留当前视图。';
      for (const [i, t] of targets.entries()) {
        if (account !== owner) return;
        paintTerm('正在获取 ' + termName(t) + '（' + (i + 1) + '/' + targets.length + '）');
        const r = await apiPost('/api/academic/schedule?term=' + t.semesterId, {});
        if (r.count) saved++;
        else empty++;
      }
      message ||= saved || empty ? '已补齐 ' + saved + ' 个学期' + (empty ? ' · ' + empty + ' 个学期未返回课程' : '') : '学校列表中的课表均已保存。';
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
          academicHelp(termHelp, challenge);
          message = '通过验证后，请再点「补齐课表」。';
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
