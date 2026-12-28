export const syncTools = String.raw`
  window.addEventListener('online', async () => {
    if (!owner || state.mode || state.academic?.schoolWeb || !state.academic?.autoSync) return;
    const account = owner;
    try {
      const status = await apiPost('/api/academic/route?mode=reconnect', {owner: account});
      if (owner === account) state.academic = status;
    } catch { /* The existing background timer still runs. */ }
  });
  const sourceLabel = key => state.brief?.cacheStatus?.[key + 'Imported'] ? '导入 ' : '';
  const type = $('deskExamType');
  $('syncExamsOnly').onclick = () =>
    phoneConnected() ? syncPhone(!!schoolPause()?.verify) : partial('exams')
      .then(() => showToast('考表已更新'))
      .catch((e) => showToast(e.message));
  const updates = $('deskUpdates');
  function showUpdates() {
    autoSchoolStatus();
    updates.replaceChildren(help(updatesQuality()));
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
        text:
          title + ' · ' + (pendingModules.has(key) ? '加载中' : moduleErrors.has(key) ? '重试' : sourceLabel(key) + fmt(stamps[key])),
        title: moduleErrors.get(key) || '单独刷新' + title,
      });
      button.disabled = pendingModules.has(key);
      button.classList.toggle('desk-error', moduleErrors.has(key));
      button.onclick = async () => {
        if ((key === 'schedule' || key === 'exams') && phoneConnected()) return syncPhone(!!schoolPause()?.verify);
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
    if (state.academic?.autoSync) {
      const info = state.academic;
      const note = info.schoolWeb && schoolPause()?.verify ? '自动同步 · 需要验证' : info.running ? '正在自动同步' : info.message ? '自动同步未完成' : info.completedAt ? '自动同步 · ' + fmt(info.completedAt) : '等待自动同步';
      const button = btn(note, () => info.schoolWeb && schoolPause()?.verify ? syncPhone(true) : open('settings',{key:'academic'}));
      button.title = info.message || '每 6 小时自动更新课表和考表，点击查看偏好';
      button.classList.toggle('desk-error', !!info.message);
      updates.append(button);
    }
  }

  function refreshWarnings(b) {
    b.alerts = (b.alerts || []).filter((a) => !['power', 'ecard', 'inbox'].includes(a.category));
    const add = (category, level, title, detail) => b.alerts.push({ category, level, title, detail });
    scheduleTray();
    const p = b.power,
      c = b.ecard,
      i = b.inbox;
    const low = p && (p.remainingEnergyKwh < 10 || p.remainingMoneyCny < 10);
    if (p && (low || p.remainingEnergyKwh < 25))
      add(
        'power',
        low ? 'danger' : 'warn',
        low ? '宿舍电费告急' : '宿舍电量偏低',
        (p.live === false ? '上次记录 · ' : '') + p.remainingEnergyKwh + ' 度 · ' + money(p.remainingMoneyCny)
      );
    if (c?.balanceCny < 20) add('ecard', 'warn', '一卡通余额偏低', '当前余额 ' + money(c.balanceCny));
    if (i && (i.unreadEmails || i.todoCount))
      add('inbox', 'info', '有待处理校园消息', '未读邮件 ' + i.unreadEmails + ' 封，待办 ' + i.todoCount + ' 项');
    if (energyUsage([...state.powerHistory].sort((a, b) => a.ts - b.ts)).spike)
      add('power', 'warn', '用电量异常', '最近采样日用电超过此前均值两倍，请检查用电情况');
    renderHeaderAndAlerts();
    renderKpis();
  }
  const pendingModules = new Set();
  const moduleErrors = new Map();
  async function moduleLoad(key, showPending = false) {
    const b = state.brief;
    if (pendingModules.has(key)) return;
    pendingModules.add(key);
    moduleErrors.delete(key);
    showUpdates();
    if (['card', 'power', 'inbox'].includes(key) && showPending) renderKpis();
    try {
      if (key === 'profile' || key === 'loans') {
        const d = await get(key);
        if (key === 'profile') b.displayName = d.displayName;
        else b.loans = d;
      } else if (key === 'inbox') {
        b.inbox = await get('inbox');
        resetInbox(true);
        resetMailbox(owner);
        renderInboxView();
        inboxTools();
        if (mailData) await refreshMailbox();
      } else if (key === 'card') {
        b.ecard = await get('card');
        renderPowerView();
      } else if (key === 'power') {
        const p = await apiPost('/api/power/query');
        const d = await get('local');
        b.power = { ...d.brief.power, ...p, live: true };
        state.powerHistory = d.history;
        state.powerTrend = d.trend;
        renderPowerView();
      } else if (key === 'news') {
        const allowPortal = __uestcClient.shouldFetchPortalNotices(state.health);
        const [portal, uni] = await Promise.all([
          allowPortal ? get('notices').catch(() => null) : null,
          get('jwc').catch(() => null),
        ]);
        if (uni || portal) {
          state.notices = state.notices.filter((n) =>
            n.source ? !uni || uni.unavailable?.includes(n.source) : !portal
          );
          await joinNews([...(uni?.notices || []), ...(portal?.notices || [])]);
          b.jwcUnavailable = uni?.unavailable || [];
          if (portal) b.portalNoticeTotal = portal.total;
          noticePage = portalPage = 1;
          renderNoticePanels();
        }
        await publicNews();
        if (!uni || (!portal && allowPortal))
          throw Error('部分通知未能加载，请稍后重试');
      }
      stamps[key] = Date.now();
    } catch (e) {
      if (b === state.brief) moduleErrors.set(key, e.message);
      throw e;
    } finally {
      pendingModules.delete(key);
      if (b === state.brief) refreshWarnings(b);
      showUpdates();
    }
  }
  async function hydrate(connected, retained) {
    moduleErrors.clear();
    let health = connected ? 'checking' : 'signed-out';
    if (connected) {
      // 先核验统一身份认证状态：若已明确过期或登出，跳过需认证的实时模块避免连发 401
      const session = await apiGet('/api/session').catch(() => ({ health: 'unknown' }));
      health = __uestcClient.normalizeSessionHealth(session?.health);
      state.health = health;
      sessionBanner(state.health);
    }
    const list = __uestcClient.selectHydrationModules(connected, health);
    if (__uestcClient.isSessionInactive(health)) {
      // 会话已失效时不让公开公告/新闻加载阻塞「重新登录」按钮，改在后台加载公开资讯
      expireMailbox();
      scheduleTray();
      renderKpis();
      showUpdates();
      const bgOwner = state.brief?.principal ?? null;
      void Promise.allSettled(
        list.map((k) =>
          moduleLoad(k).catch(() => {
            if ((state.brief?.principal ?? null) !== bgOwner) return;
          })
        )
      );
      return;
    }
    const current = state.brief;
    if (retained && !__uestcClient.isSessionInactive(health)) {
      for (const [key,field] of [['card','ecard'],['inbox','inbox'],['loans','loans'],['profile','displayName']]) {
        if (current[field] == null && retained.brief[field] != null) {
          current[field] = retained.brief[field];
          stamps[key] = retained.stamps[key];
        }
      }
      if (!state.notices.length && retained.notices.length) {
        state.notices = retained.notices;
        stamps.news = retained.stamps.news;
      }
      renderInboxView();
      renderPowerView();
      renderNoticePanels();
      renderHeaderAndAlerts();
    }
    let doneCount = 0;
    const totalCount = Math.max(1, list.length);
    const tasks = list.map((k) =>
      moduleLoad(k).finally(() => {
        doneCount++;
        if ($('btnRefresh').getAttribute('aria-busy') === 'true') {
          setActionProgress($('btnRefresh'), 0.2 + 0.8 * (doneCount / totalCount));
        }
      })
    );
    renderKpis();
    await Promise.allSettled(tasks);
    if (!connected) {
      const session = await apiGet('/api/session').catch(() => ({ health: 'unknown' }));
      state.health = __uestcClient.normalizeSessionHealth(session?.health);
      sessionBanner(state.health);
    }
    scheduleTray();
    renderKpis();
    if (state.health !== 'active') expireMailbox();
    else {
      compareSchedule();
      checkExams();
    }
    showUpdates();
  }
  async function partial(key, requestedType = type.value, semesterId, saveImport) {
    if (busy || pendingMessageReads.size || $('loginDialog').open) throw Error('请等待当前操作完成');
    const restoringPair = key === 'both' && !!saveImport;
    if (
      !restoringPair &&
      key !== 'schedule' &&
      key !== 'exams' &&
      __uestcClient.isAuthModule(key) &&
      !__uestcClient.canAccessAuthModule(state.health)
    ) {
      throw Error('校园登录已过期，请先点击顶部「重新登录」');
    }
    setBusy(true);
    try {
      if (!restoringPair && key !== 'schedule' && key !== 'exams') return await moduleLoad(key, true);
      if (!saveImport && !semesterId && phoneConnected()) {
        setBusy(false);
        await syncPhone(!!schoolPause()?.verify);
        return;
      }
      const b = state.brief;
      if (saveImport) await saveImport();
      else await apiPost(
        '/api/academic/' +
          key +
          '?type=' +
          requestedType +
          (semesterId ? '&term=' + encodeURIComponent(semesterId) : '')
      );
      const data = await get('local');
      if (data.brief.principal !== b.principal) throw Error('账号已切换，请刷新页面');
      applyAcademicData(b, data, key, saveImport);
      if ($('problem').dataset.module === key) $('problem').hidden = true;
    } catch (e) {
      if (!saveImport && (key === 'schedule' || key === 'exams') && (e.kind === 'captcha' || e.kind === 'unauthenticated' || e.http202 === 'incomplete')) {
        const bar = $('problem');
        bar.hidden = false;
        bar.dataset.module = key;
        bar.textContent = (key === 'schedule' ? '课表' : '考表') + '未更新。' +
          (stamps[key] ? '已保留 ' + fmt(stamps[key]) + ' 的记录。' : '') + e.message;
        academicHelp(bar, {kind:e.kind, message:e.message, http202:e.http202, authScope:e.authScope, requiresMfa:e.requiresMfa, otherTerm:!!semesterId});
      }
      throw e;
    } finally {
      setBusy(false);
    }
  }
  function applyAcademicData(b, data, key, saveImport) {
      const before = previousAcademics();
      const previous = state.exams;
      const follow = !state.currentWeek || state.selectedWeek === state.currentWeek;
      const examsUpdated = stamps.exams !== data.brief.cacheStatus?.examsSyncedAt;
      state.exams = (data.exams || []).filter(__uestcClient.isActiveExam);
      for (const prop of [
        'dayOfWeek',
        'todayClasses',
        'tomorrowClasses',
        'tomorrowWeek',
        'cacheStatus',
        'term',
      ])
        b[prop] = data.brief[prop];
      b.upcomingExams = (data.brief.upcomingExams || []).filter(__uestcClient.isActiveExam);
      b.alerts = [
        ...(b.alerts || []).filter((a) => a.category !== 'cache' && a.category !== 'exam'),
        ...(data.brief.alerts || []).filter((a) => a.category === 'cache' || a.category === 'exam'),
      ];
      state.currentWeek = b.term?.currentWeek;
      resetExamCheck(data.examScope);
      if (!saveImport && key === 'both' && examsUpdated && previous?.length && prefs.watchExams) {
        examCheck.changes = examDiff(previous.map(toExam), state.exams.map(toExam));
        examCheck.checked = Date.now();
        examCheck.applied = true;
        void notifyExamChanges(examCheck, owner);
        examCheck.message = '已自动更新本地考表';
        showExamChange();
        if (examCheck.changes.length) notifyUI('考表已自动更新，有 ' + examCheck.changes.length + ' 处变化');
      }
      if (key !== 'exams') changeNotice(comparePlans(original, data.courses), true);
      termHelp.hidden = true;
      state.scheduleTerms = data.scheduleTerms || [];
      state.calendar = data.calendar || state.calendar;
      state.calendarLabel = b.term ? b.term.academicYear + '-' + b.term.semester.match(/[12]/)?.[0] : '';
      stamps.schedule = b.cacheStatus?.scheduleSyncedAt;
      applyLessons(data.courses || []);
      state.selectedWeek = follow ? state.currentWeek || 1 : Math.min(state.maxWeek, state.selectedWeek);
      compareAcademics(before);
      makeIndex();
      updateTrips();
      lastMinute = '';
      state.academic = data.academic || state.academic;
      stamps.exams = b.cacheStatus?.examsSyncedAt;
      if (saveImport && !$('problem').hidden && $('problem').textContent.includes('HTTP 202')) {
        if (key === 'both' || $('problem').querySelector('.phone-academic-help')) $('problem').hidden = true;
        else $('problem').textContent = '在线同步未完成。' + (key === 'schedule' ? '课表' : '考表') + '已从教务网页导入。';
      }
      showUpdates();
      todayStrip();
      renderAll();
  }
  let pollingAcademic = false;
  async function readAutoSync() {
    if (state.academic?.schoolWeb || !state.academic?.autoSync || document.hidden || pollingAcademic || state.mode || busy || archive ||
        document.querySelector('dialog[open]') || pendingMessageReads.size) return;
    const b = state.brief;
    pollingAcademic = true;
    try {
      const info = await apiGet('/api/academic/route');
      if (busy || state.brief !== b || archive || document.querySelector('dialog[open]')) return;
      state.academic = info;
      showUpdates();
      const scheduleAt = info.scheduleAt ?? info.completedAt ?? 0;
      const examsAt = info.examsAt ?? info.completedAt ?? 0;
      if (!info.autoSync || (scheduleAt <= (stamps.schedule || 0) && examsAt <= (stamps.exams || 0))) return;
      const data = await get('local');
      if (busy || b !== state.brief || archive || pendingMessageReads.size || data.brief.principal !== b.principal ||
          document.querySelector('dialog[open]')) return;
      applyAcademicData(b, data, 'both');
      scheduleTray();
    } catch { /* Keep the last known timetable while the local service is unavailable. */ }
    finally { pollingAcademic = false; }
  }
  document.addEventListener('visibilitychange', readAutoSync);
  setInterval(readAutoSync, 60000);
  function liveTable() {
    drawTime();
    const next = archive ? null : index.find((e) => e.kind === '课程' && e.date + e.from > nowDay + nowTime);
    for (const n of document.querySelectorAll('.tt-block[data-start]')) {
      const from = Number(n.dataset.start),
        end = Number(n.dataset.end),
        m = minute(nowTime);
      const on =
        !archive &&
        state.selectedWeek === state.currentWeek &&
        +n.dataset.day === state.brief.dayOfWeek &&
        m >= from &&
        m < end;
      n.classList.toggle('live-class', on);
      n.classList.toggle(
        'next-class',
        !!next &&
          next.date ===
            dayShift(
              nowDay,
              7 * (state.selectedWeek - state.currentWeek) + Number(n.dataset.day) - state.brief.dayOfWeek
            ) &&
          minute(next.from) === from
      );
      if (on) n.style.setProperty('--live-pos', ((m - from) / (end - from)) * 100 + '%');
    }
  }
  let rolling = false,
    nextRoll = 0;
  function tick(today, time, departures) {
    const b = state.brief;
    if (!b || state.isStatic) return;
    automaticTheme();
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
    checkLater();
    if (!busy) {
      checkExams();
      shiftReviews();
    }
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
    dayGuide();
    if ($('tripPlan')) updateTrips();
    renderExamsList($('todayExamsList'), b.upcomingExams);
    todayStrip();
    renderHeaderAndAlerts();
    renderKpis();
    scheduleTray();
    reminders(departures);
    if (view === 'plan' && !$('taskForm')) {
      const visible = agendaIndex.filter(
        (e) => e.date >= ($('agendaRows')?.dataset.start || '') && e.date < ($('agendaRows')?.dataset.end || '')
      );
      document.querySelectorAll('#agendaRows .desk-remaining').forEach((n, i) => {
        if (visible[i]) n.textContent = remaining(visible[i]);
      });
    }
  }
  document.addEventListener('selection-reset', resetTrips);
  async function loaded(data) {
    const b = data.brief;
    const key = b.principal && crypto.subtle ? 'uestc-campus-v1-' + (await digest(String(b.principal))) : '';
    if (key !== owner) {
      leaveStudyRoom();
      moduleErrors.clear();
      document.dispatchEvent(new Event('selection-reset'));
      helper.reset();
      owner = key;
      deskInfo=null;
      desktopSeq=0;
      resetFeed();
      lastValues.clear();
      trayOnline = false;
      prefs = key ? read(owner, {}) : {};
      await loadProtected(key);
      if(key!==owner)return;
      void resumeDeviceSync(key);
      stamps = {};
      bodies.clear();
      indexed.clear();
      changeNotice([]);
      gradeStatus = [];
      newMarks.clear();
      bills = [];
      termList = [];
      anchor = '';
      termHelp.replaceChildren();
      termHelp.hidden = true;
      if (modal.open) modal.close();
    }
    state.academic = data.academic;
    if(state.hasTray && !desktopTimer) desktopTimer=setTimeout(desktopPoll,50);
    $('importSchedule').hidden = $('importExams').hidden = !!state.mode || !owner;
    nowDay = b.beijingDate || bj().slice(0, 10);
    nowTime = b.beijingTime || bj().slice(11, 16);
    state.clock = nowTime;
    lastMinute = '';
    resetInbox(true);
    noticePage = portalPage = 1;
    stopScan = stopPages = true;
    state.calendarLabel = b.term ? b.term.academicYear + '-' + b.term.semester.match(/[12]/)?.[0] : '';
    resetExamCheck(data.examScope);
    const stamp = b.generatedAt || Date.now();
    Object.assign(stamps, {
      schedule: b.cacheStatus?.scheduleSyncedAt,
      exams: b.cacheStatus?.examsSyncedAt,
      power: b.power?.live ? stamp : state.powerHistory.at(-1)?.ts,
      card: b.ecard ? stamp : 0,
      inbox: b.inbox ? stamp : 0,
      news: state.notices.length ? stamp : 0,
    });
    startFocusClock();
    resetMailbox(key);
    state.scheduleTerms = data.scheduleTerms || [];
    applyLessons(state.courses);
    restoreWorkspace();
    makeIndex();
    updateTrips();
    inboxTools();
    showUpdates();
    todayStrip();
    if (state.health && !data.local) publicNews();
  }
  appearance();
  return {
    syncNavigation, loaded, showFeedChannel, showFeedReader, leaveFeed, paintFeed, closeEmbedded, messageDates, previousAcademics, compareAcademics, dayGuide, routeKey, routeTo, saveWorkspace, centerToday, drawTime, expandWeek, syncFeedback, markTile,
    manualTheme,
    toolPage, selectPlanPart,
    calendarTasks,
    extraMonths,
    alternateTable,
    hasCalendarTasks: () => prefs.tasks?.some((t) => !t.done),
    heroStatus,
    tileDetail,
    hydrate,
    partial,
    openAcademicImport,
    dueSchoolSync, syncPhone, phoneConnected, schoolPause, autoSchoolStatus,
    pendingModules,
    lastSyncTimes: () => ({...stamps}),
    moduleErrors,
    async switchAcademicVpn() {
      const account = owner;
      const route = await apiGet('/api/academic/route');
      if (!account || account !== owner) throw Error('登录账号已变更，请刷新页面。');
      if (route.fixed) throw Error('启动参数已固定教务线路，请取消指定线路后重新启动。');
      if (route.selected === 'webvpn') throw Error('已使用学校 WebVPN，请在学校页面完成验证。');
      const updated = await apiPost('/api/academic/route?mode=webvpn', {owner: account, autoSync: !!route.autoSync});
      if (account !== owner) throw Error('登录账号已变更，请刷新页面。');
      state.academic = updated;
    },
    examTag, renderExamTrack,
    tick,
    tiles,
    watchGrades,
    liveTable,
    scheduleView,
    weekLimit,
    adjustButton,
    filterNews,
    noticeActions,
    captureNotice,
    readerList,
    noticeList,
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
