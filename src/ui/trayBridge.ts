export const trayBridge = String.raw`
  let trayTimer,
    trayOnline = false;
  function scheduleTray() {
    if (!state.hasTray) return;
    clearTimeout(trayTimer);
    trayTimer = setTimeout(syncTray, 300);
  }
  async function syncTray() {
    if (!owner || !state.hasTray || $('loginDialog').open) return;
    const detail = prefs.trayDetails && !layout.private;
    const enabled = !!prefs.background;
    const events = [];
    function add(kind, ts, title, lead) {
      if (ts > Date.now() && Number.isFinite(ts))
        events.push([kind, ts, detail ? String(title).slice(0, 36) : '', enabled ? lead : 0]);
    }
    for (const e of index) {
      if (e.done || !e.from) continue;
      const ts = when(e.date, e.from);
      const text = [e.name, e.place].filter(Boolean).join(' · ');
      if (e.kind === '考试') {
        add('考试', ts, text, prefs.examSoon ?? 120);
        if (enabled && (prefs.examDay ?? 1440) > (prefs.examSoon ?? 120))
          add('考试', ts, text, prefs.examDay ?? 1440);
      } else if (e.kind === '课程') add('上课', ts, text, prefs.classLead ?? 15);
      else if (enabled) add('日程', ts, text, prefs.taskLead ?? 60);
    }
    if (enabled)
      for (const d of state.brief.nextBus?.departures || []) {
        if (![d.direction, 'both'].includes(prefs.route)) continue;
        for (const shift of [0, 1]) {
          const day = dayShift(nowDay, shift),
            type = busDayType(new Date(day + 'T00:00Z').getUTCDay());
          for (const hour of shuttleTimes[d.direction]?.[type] || [])
            add('班车', when(day, hour), d.routeName, prefs.busLead ?? 10);
        }
      }
    events.sort((a, b) => a[1] - b[1]);
    const summary = ['考试', '上课'].map((kind) => events.find((e) => e[0] === kind)).filter(Boolean);
    const balance = state.brief.ecard?.balanceCny;
    const rows = [...new Set([...summary, ...events])].slice(0, 72);
    const account = owner;
    try {
      const response = await apiPost('/api/tray', {
        owner,
        health: state.health,
        quiet: [prefs.quietStart || '22:30', prefs.quietEnd || '07:30'],
        balance: detail && Number.isFinite(balance) ? balance.toFixed(2) : '',
        events: detail || enabled ? rows : [],
      });
      if (owner === account) trayOnline = response.ready;
    } catch {
      trayOnline = false;
    }
  }
  function trayControls() {
    if (!state.hasTray) return help('使用新版 Windows 托盘快捷方式启动后，可开启网页关闭后的提醒。');
    return box(
      'desk-box',
      flex(check('托盘后台提醒', 'background'), check('托盘显示课程、考试和余额详情', 'trayDetails')),
      help(
        '开启后台提醒后，托盘会保留接下来最多 72 条课表、考试、个人日程与今明班车提醒，退出托盘或重启后需重新打开页面同步。摘要取自最近刷新，隐私模式下隐藏详情。'
      )
    );
  }
`;
