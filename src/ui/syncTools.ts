export const syncTools = String.raw`
  const type = $('deskExamType');
  $('syncExamsOnly').onclick = () =>
    partial('exams')
      .then(() => showToast('考表已更新'))
      .catch((e) => showToast(e.message));
  const updates = $('deskUpdates');
  function showUpdates() {
    updates.replaceChildren();
    for (const [key, title] of [
      ['schedule', '课表'],
      ['exams', '考表'],
      ['power', '用电'],
      ['card', '校园卡'],
      ['inbox', '消息'],
      ['news', '公告'],
    ]) {
      const button = el('button', {
        type: 'button',
        text: title + ' · ' + fmt(stamps[key]),
        title: '单独刷新' + title,
      });
      button.onclick = async () => {
        button.disabled = true;
        try {
          await partial(key);
          notifyUI(title + '已更新');
        } catch (e) {
          notifyUI(e.message);
        } finally {
          button.disabled = false;
        }
      };
      updates.append(button);
    }
  }
  async function partial(key) {
    if (busy || pendingMessageReads.size || $('loginDialog').open) throw Error('请等待当前操作完成');
    setBusy(true);
    const b = state.brief;
    try {
      if (key === 'schedule' || key === 'exams') {
        await apiPost('/api/academic/' + key + '?type=' + type.value);
        const data = await get('local');
        state.courses = data.courses;
        state.exams = data.exams;
        for (const prop of ['todayClasses', 'tomorrowClasses', 'upcomingExams', 'cacheStatus', 'term'])
          b[prop] = data.brief[prop];
        b.alerts = [
          ...b.alerts.filter((a) => a.category !== 'cache' && a.category !== 'exam'),
          ...data.brief.alerts.filter((a) => a.category === 'cache' || a.category === 'exam'),
        ];
        state.currentWeek = b.term?.currentWeek;
        state.maxWeek = computeMaxWeek();
        makeIndex();
        lastMinute = '';
        renderAll();
      }
      if (key === 'inbox') {
        b.inbox = await get('inbox');
        resetInbox(true);
        resetMailbox(owner);
        if (mailData) await listLetters(1, mailLimit);
        renderInboxView();
        inboxTools();
      }
      if (key === 'card') {
        b.ecard = await get('card');
        renderPowerView();
      }
      if (key === 'power') {
        const p = await apiPost('/api/power/query');
        const d = await get('local');
        b.power = { ...d.brief.power, ...p, live: true };
        state.powerHistory = d.history;
        state.powerTrend = d.trend;
        renderPowerView();
      }
      if (key === 'news') {
        const old = state.notices;
        const portal = state.health === 'active' ? await get('notices').catch(() => null) : null;
        const uni = await get('jwc');
        if (uni.notices.length || portal) {
          state.notices = old.filter((n) => (n.source ? uni.unavailable.includes(n.source) : !portal));
          await joinNews([...uni.notices, ...(portal?.notices || [])]);
          state.brief.jwcUnavailable = uni.unavailable;
          if (portal) b.portalNoticeTotal = portal.total;
          noticePage = portalPage = 1;
          renderNoticePanels();
        }
        await publicNews();
      }
      stamps[key] = Date.now();
      renderKpis();
      showUpdates();
    } finally {
      setBusy(false);
    }
  }
  function liveTable() {
    for (const n of document.querySelectorAll('.tt-block[data-start]')) {
      const from = Number(n.dataset.start),
        end = Number(n.dataset.end),
        m = minute(nowTime);
      const on =
        state.selectedWeek === state.currentWeek &&
        +n.dataset.day === state.brief.dayOfWeek &&
        m >= from &&
        m < end;
      n.classList.toggle('live-class', on);
      if (on) n.style.setProperty('--live-pos', ((m - from) / (end - from)) * 100 + '%');
    }
  }
  let rolling = false,
    nextRoll = 0;
  function tick(today, time, departures) {
    const b = state.brief;
    if (!b || state.isStatic) return;
    nowDay = today;
    nowTime = time;
    if (today !== b.beijingDate) {
      if (
        state.health &&
        !rolling &&
        Date.now() >= nextRoll &&
        !busy &&
        !noticeDialog.open &&
        !$('loginDialog').open &&
        !pendingMessageReads.size
      ) {
        rolling = true;
        nextRoll = Date.now() + 60000;
        refresh('refresh').finally(() => {
          rolling = false;
        });
      }
      return;
    }
    liveTable();
    if (lastMinute === today + time) return;
    lastMinute = today + time;
    const classes = b.todayClasses || [];
    for (const c of classes)
      c.status = time >= c.endTime ? 'finished' : time >= c.startTime ? 'ongoing' : 'upcoming';
    const exams = state.exams.length ? state.exams : b.upcomingExams || [];
    b.upcomingExams = exams
      .map((e) => termExam(e, today, time))
      .filter((e) => !e.finished)
      .map((e) => ({
        ...e,
        daysLeft: e.day ? Math.round((Date.parse(e.day) - Date.parse(today)) / 86400000) : null,
      }))
      .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || a.start.localeCompare(b.start));
    b.alerts = (b.alerts || []).filter((a) => a.category !== 'exam');
    const e = b.upcomingExams[0];
    if (e && e.daysLeft !== null && e.daysLeft <= 14)
      b.alerts.push({
        category: 'exam',
        level: e.daysLeft <= 3 ? 'danger' : 'warn',
        title: '近期考试倒计时（' + e.daysLeft + ' 天）',
        detail: [e.courseName, e.date, e.timeRange, e.address, e.seat ? '座位 ' + e.seat : '']
          .filter(Boolean)
          .join(' · '),
      });
    state.clock = time;
    renderClassList($('todayClassesList'), classes, '今天');
    renderExamsList($('todayExamsList'), b.upcomingExams);
    renderHeaderAndAlerts();
    renderKpis();
    todayStrip();
    reminders(departures);
    if (view === 'plan' && !$('taskForm')) {
      const visible = index.filter(
        (e) => e.date >= ($('agendaRows')?.dataset.start || '') && e.date < ($('agendaRows')?.dataset.end || '')
      );
      document.querySelectorAll('#agendaRows .desk-remaining').forEach((n, i) => {
        if (visible[i]) n.textContent = remaining(visible[i]);
      });
    }
  }
  async function loaded(data) {
    const b = data.brief;
    const key = b.principal && crypto.subtle ? 'uestc-campus-v1-' + (await digest(String(b.principal))) : '';
    if (key !== owner) {
      owner = key;
      prefs = key ? read(owner, {}) : {};
      stamps = {};
      bodies.clear();
      bills = [];
      termList = [];
      if (modal.open) modal.close();
    }
    nowDay = b.beijingDate || bj().slice(0, 10);
    nowTime = b.beijingTime || bj().slice(11, 16);
    state.clock = nowTime;
    lastMinute = '';
    resetInbox(true);
    noticePage = portalPage = 1;
    stopScan = true;
    const stamp = b.generatedAt || Date.now();
    Object.assign(stamps, {
      schedule: b.cacheStatus?.scheduleSyncedAt,
      exams: b.cacheStatus?.examsSyncedAt,
      power: b.power?.live ? stamp : state.powerHistory.at(-1)?.ts,
      card: b.ecard ? stamp : 0,
      inbox: b.inbox ? stamp : 0,
      news: state.notices.length ? stamp : 0,
    });
    resetMailbox(key);
    makeIndex();
    inboxTools();
    showUpdates();
    todayStrip();
    if (state.health) publicNews();
  }
  appearance();
  return {
    loaded,
    tick,
    tiles,
    watchGrades,
    liveTable,
    filterNews,
    noticeActions,
    flagged,
    bodies,
    newsPage,
    messagePage,
    resetInbox,
    refillUnread,
    closeMailReader,
    refreshMailbox,
    expireMailbox,
    clearSource: () => {
      noticePage = 1;
      origin.value = 'all';
    },
    open,
  };
})();
`;
