export const preferences = String.raw`
  const times = [
    ['classLead', '上课前', 15],
    ['examDay', '考试首次', 1440],
    ['examSoon', '考试再次', 120],
    ['taskLead', '日程截止前', 60],
    ['busLead', '班车发车前', 10],
  ];
  function alertOnce(key, title, msg, visit) {
    const account=owner;
    if (!prefs.reminders || !owner || !window.Notification || Notification.permission !== 'granted') return;
    const start = prefs.quietStart || '22:30',
      end = prefs.quietEnd || '07:30';
    if (start < end ? nowTime >= start && nowTime < end : start !== end && (nowTime >= start || nowTime < end))
      return;
    const sent = (vault ? prefs.sentAlerts : read(owner + '-sent', [])) || [],
      uid = (key.startsWith('ev') ? '' : nowDay) + key;
    if (sent.includes(uid)) return;
    try {
      const n = new Notification('成电校园 · ' + title, {
        body: layout.private ? '请在控制台查看详情' : msg,
        tag: key,
      });
      n.onclick = () => {
        window.focus();
        n.close();
        if(account===owner && !layout.private && !$('loginDialog').open) visit?.();
      };
      const history=[...sent,uid].slice(-160);
      if(vault){prefs.sentAlerts=history;save();}
      else store(owner + '-sent', history);
    } catch {
      notifyUI('当前浏览器不支持桌面通知');
    }
  }
  function checkNews() {
    if (!prefs.reminders || !prefs.newNews) return;
    const ids = state.notices.map((n) => n.key);
    const words = String(prefs.words || '')
      .split(/[,，、\s]+/)
      .filter(Boolean);
    const news = state.notices.filter(
      (n) => !prefs.seen?.includes(n.key) && (!words.length || words.some((w) => n.title.includes(w)))
    );
    if (prefs.seen && news.length)
      alertOnce('notice' + news[0].id, '新增 ' + news.length + ' 条通知', news[0].title,()=>navigate('inbox'));
    if (owner && ids.length) {
      prefs.seen = Array.from(new Set([...ids, ...(prefs.seen || [])])).slice(0, 400);
      save();
    }
  }
  function reminders(departures) {
    if (!prefs.reminders) return;
    if(state.brief.power?.live && energyUsage([...state.powerHistory].sort((a,b)=>a.ts-b.ts)).spike)
      alertOnce('usage','宿舍用电偏高','最近采样日用电超过此前均值两倍，请核对电量记录。');
    if (prefs.background && state.hasTray && trayOnline) {
      if (state.brief.power?.live && state.brief.power.remainingEnergyKwh < (prefs.lowPower ?? 10))
        alertOnce('power', '宿舍余电不足', '请及时查看宿舍电量');
      return;
    }
    for (const event of index) {
      if (event.done || !event.from) continue;
      const delta = Math.ceil((when(event.date, event.from) - Date.now()) / 60000);
      const keys = event.kind === '考试' ? [1, 2] : event.id ? [3] : [0];
      for (const k of keys) {
        const [key, , d] = times[k],
          lead = prefs[key] ?? d;
        if (k === 1 && delta <= (prefs.examSoon ?? 120)) continue;
        if (lead > 0 && delta > 0 && delta <= lead)
          alertOnce(
            'ev' +
              k +
              event.date +
              event.from +
              (event.id || [event.kind, event.name, event.place, event.to].join('|')),
            event.kind + '提醒',
            event.name + ' · ' + delta + ' 分钟后 ' + (event.place || '')
          );
      }
    }
    for (const r of departures || [])
      if (
        r.minutesUntil > 0 &&
        r.minutesUntil <= (prefs.busLead ?? 10) &&
        [r.direction, 'both'].includes(prefs.route)
      )
        alertOnce('bus' + r.direction + r.nextTime, '班车发车提醒', r.routeName + ' · ' + r.nextTime);
    if (state.brief.power?.live && state.brief.power.remainingEnergyKwh < (prefs.lowPower ?? 10))
      alertOnce('power', '宿舍余电不足', '请及时查看宿舍电量');
  }
  function field(title, key, options, def, target = prefs) {
    const s = select(options, target[key] || def, title);
    s.onchange = () => {
      target[key] = s.value;
      if(key==='accent'){
        const t=['navy','oled'].includes(s.value)?'dark':'light';
        layout.mode='manual';setTheme(t);
        try{localStorage.setItem('uestc-ui-theme',t);}catch{}
      }
      target === layout ? saveAppearance() : save();
    };
    return label(title, s);
  }
  function check(title, key) {
    const input = inp('checkbox', '');
    input.checked = !!prefs[key];
    input.onchange = async () => {
      if (key === 'reminders' && input.checked) {
        try {
          if (!owner) throw Error('请先登录校园账号');
          if (!window.Notification || (await Notification.requestPermission()) !== 'granted')
            throw Error('请在浏览器中允许此网站发送通知。');
        } catch (e) {
          input.checked = false;
          notifyUI(e.message);
          return;
        }
      }
      prefs[key] = input.checked;
      if (key === 'newNews' || key === 'reminders') prefs.seen = state.notices.map((n) => n.key);
      if (key === 'newGrades') delete prefs.gradeIds;
      save();
      if (key === 'watchExams' && input.checked) checkExams();
      if (prefs.reminders && prefs.newGrades) watchGrades();
    };
    return label(title, input);
  }
  const palette = [
    ['purple', '成电紫'], ['blue', '清水河蓝'], ['green', '沙河绿'], ['gold', '银杏金'],
    ['pink','樱花粉'], ['minimal','极简白'], ['navy','深夜蓝'], ['oled','OLED 黑'],
  ];
  function academicConnection() {
    const options = [['auto', '自动选择'], ['direct', '校园直连'], ['webvpn', '学校 WebVPN']];
    const choice = select(options, 'auto', '本科教务连接');
    const automatic = inp('checkbox', '', {'aria-label':'自动同步课表和考表'});
    const status = help('正在读取教务连接设置…');
    const steps = box('sync-steps');
    steps.setAttribute('aria-label','登录与同步状态');
    const verify = btn('验证并开启自动同步', () => syncPhone(true), 'primary');
    verify.hidden = true;
    const account = owner;
    const render = (data) => {
      if (account !== owner) return;
      state.academic = data;
      const login = {active:'已登录', expired:'已过期', 'signed-out':'未登录'}[state.health] || '待确认';
      const last = (key,stamp) => {
        if(moduleErrors.has(key))return '未更新，保留原记录';
        if(data.running && data.step === (key==='schedule'?'读取课表':'读取考表'))return '正在读取';
        if (data.attemptedAt && !data.running && !data.schoolWeb && data.attemptedAt > (stamp || 0))
          return stamp ? '保留 '+fmt(stamp) : '本次未取得';
        return stamp ? '已保存 '+fmt(stamp) : '暂无记录';
      };
      steps.replaceChildren(...[
        ['统一认证',login],['同步进度',data.step || (data.autoSync?'等待同步':'手动同步')],
        ['课表',last('schedule',data.scheduleAt || stamps.schedule)],
        ['考表',last('exams',data.examsAt || stamps.exams)]
      ].map(([name,value])=>box('',node('small',name),node('strong',value))));
      choice.value = data.mode;
      choice.disabled = data.fixed;
      automatic.checked = !!data.autoSync;
      automatic.disabled = !owner;
      verify.hidden = !syncPort || !owner || data.mode === 'webvpn' || data.fixed;
      verify.textContent = data.schoolWeb ? '重新验证并同步' : '验证并开启自动同步';
      const route = options.find(([k]) => k === data.selected)?.[1];
      status.textContent = (data.fixed ? '启动参数已指定连接方式。' :
        (data.selected === 'auto' ? schoolPort ? '优先直连，网络不可达时使用学校 WebVPN。' : '教务优先使用学校 WebVPN，网络不可达时直连。电费、一卡通不受此设置影响。' : '当前使用' + route + '。') +
        (owner ? '设置已按账号保存在本机。' : '登录后可保存设置。')) +
        (data.schoolWeb ? '教务网页同步已开启。' + (schoolPause()?.verify ? '请重新验证。' : '') : '') +
        (data.autoSync ? data.running ? '正在同步…' : data.message || (data.completedAt ? '上次自动同步 ' + fmt(data.completedAt) : '将在服务空闲时首次同步。') : '');
      if (data.autoSync && !data.schoolWeb) {
        status.textContent += ' · ' + [data.step, data.attemptedAt && '尝试 ' + fmt(data.attemptedAt),
          '课表保存 ' + fmt(data.scheduleAt), '考表保存 ' + fmt(data.examsAt),
          data.nextAt && '下次检查 ' + fmt(data.nextAt)].filter(Boolean).join(' · ');
      }
      showUpdates();
    };
    choice.disabled = automatic.disabled = true;
    apiGet('/api/academic/route').then(render).catch(() => status.textContent = '暂时无法读取教务连接设置。');
    choice.onchange = automatic.onchange = async (event) => {
      if (account !== owner) return;
      if (event.target === automatic && automatic.checked && !verify.hidden) {
        automatic.checked = false;
        return syncPhone(true);
      }
      choice.disabled = automatic.disabled = true;
      try {
        const body = owner ? { owner, autoSync: automatic.checked } : {};
        render(await apiPost('/api/academic/route?mode=' + choice.value, body));
        if (event.target === choice && state.academic?.mode !== 'webvpn' && $('problem').querySelector('.webvpn-help'))
          $('problem').hidden = true;
        store(account + '-school-pause', null);
      } catch (e) {
        const data = await apiGet('/api/academic/route').catch(() => null);
        if (data) render(data);
        status.textContent = e.message;
      }
    };
    return box('desk-box', flex(label('本科教务连接', choice), label('自动同步课表和考表', automatic)), steps, status, verify,
      ...(syncPort ? [help('使用手机教务网页同步时，请先完成学校验证。之后打开应用会自动补同步。验证失效时暂停，取消勾选可关闭。')] : []),
      help(($('phoneLogin') ? '应用运行时' : '在线控制台或托盘运行时') +
        '，每 6 小时同步本学期课表和全部类型的考试。常规同步分别更新有效记录，未取得的数据保留原值。学校要求重新验证时暂停读取。'));
  }
  panels.settings = () => {
    const t = flex();
    for (const [key, name, d] of [...times, ['lowPower', '低电量（度）', 10]]) {
      if ($('phoneLogin') && ['lowPower','busLead'].includes(key)) continue;
      const v = inp('number', prefs[key] ?? d, { min: 0, max: 10080, step: 1 });
      v.onchange = () => {
        if (v.validity.valid) {
          prefs[key] = Number(v.value);
          save();
        }
      };
      t.append(label(name, v));
    }
    const q = flex();
    for (const [key, name, d] of [
      ['quietStart', '免打扰开始', '22:30'],
      ['quietEnd', '结束', '07:30'],
    ]) {
      const v = inp('time', prefs[key] || d);
      v.onchange = () => {
        prefs[key] = v.value;
        save();
      };
      q.append(label(name, v));
    }
    const words = inp('text', prefs.words || '', { placeholder: '奖学金、竞赛、推免', maxlength: 160 });
    words.onchange = () => {
      prefs.words = words.value;
      save();
    };
    const settings = box(
      'desk-box',
      flex(check('启用桌面提醒', 'reminders'), check('新成绩', 'newGrades'), check('新公告', 'newNews')),
      help('浏览器提醒需要保留页面。提前量以分钟计，填 0 可停用该项。开启托盘后台提醒后由托盘负责定时提醒。'),
      t,
      q,
      flex(
        field(
          '班车方向',
          'route',
          [
            ['off', '关闭'],
            ['both', '双向'],
            ['qsh-sh', '清水河 → 沙河'],
            ['sh-qsh', '沙河 → 清水河'],
          ],
          'off'
        ),
        label('公告关键词', words)
      ),
      help('关键词用逗号分隔，留空提醒所有新公告。开启后每 30 分钟检查成绩，每 15 分钟检查公告和余电。')
    );
    main.append(
      flex(
        field('动效', 'motion', [['normal','标准'],['soft','轻柔'],['off','关闭']], 'normal', layout),
        field('主题色', 'accent', palette, 'purple', layout),
        field('内容密度', 'density', [['regular','舒展'],['compact','紧凑']], 'regular', layout),
        field(
          '背景',
          'paper',
          [
            ['default', '默认'],
            ['sky', '浅蓝'],
            ['mint', '浅绿'],
            ['sun', '浅黄'],
            ['purple', '浅紫'],
          ],
          'default',
          layout
        ),
        field(
          '字体',
          'font',
          [
            ['small', '紧凑'],
            ['normal', '标准'],
            ['large', '放大'],
          ],
          'normal',
          layout
        ),
        btn(layout.private ? '退出隐私模式' : '开启隐私模式', () => {
          layout.private = !layout.private;
          saveAppearance();
          redraw();
        })
      ),
      flex(
        btn(prefs.focusWeekOn ? '退出考试周专注' : '进入考试周专注',()=>{
          prefs.focusWeekOn=!prefs.focusWeekOn;save();renderIntelligence();modal.close();navigate('today');
        }),
        field(
          '考试周首页',
          'examMode',
          [
            ['auto', '考前 14 天显示'],
            ['off', '关闭'],
          ],
          'auto'
        )
      ),
      ...(!state.mode ? [academicConnection()] : []),
      studioOptions(),
      uiOptions(),
      templateControls(),
      node('h3', '首页摘要卡片'),
      help('可直接拖动首页卡片，或使用下方按钮排序。'),
      layoutEditor(),
      deckEditor(),
      btn('研究生教务', () => open('grad')),
      btn('通知收藏与标签', () => open('collections')),
      ...($('phoneLogin') ? [mobileReminderControls(t, q)] : [node('h3', '桌面提醒与免打扰'), settings, trayControls()]),
      node('h3', '数据更新'),
      updateList(),
      btn('校园服务诊断', () => open('diagnostics')),
      node('h3','个人数据中心'),
      machineCenter(),
      ...(!state.mode && owner ? [archiveCenter()] : []),
      ...(!state.mode && owner ? [btn('跨设备同步', () => open('devices'))] : []),
      vaultControls(),
      calendarSettings(),
      dataSettings(),
      help($('phoneLogin')
        ? '日程、收藏和偏好保存在本机。卸载或清除应用数据前请先备份。隐私模式不会加密导出的文件。'
        : vault ? '本机偏好使用设备加密，隐私模式不会加密导出的文件。' : '日程、收藏和提醒设置按校园账号保存在当前浏览器，清除站点数据会一并删除。隐私模式用于遮挡屏幕，不会加密导出的文件。'
      )
    );
    groupSettings();
  };
  function layoutEditor() {
    const entries = box('');
    layout.order ??= [0, 1, 2, 3];
    layout.sizes ??= {};
    layout.hidden ??= [];
    layout.order.forEach((i, j) => {
      const toggle = btn(layout.hidden.includes(i) ? '显示' : '隐藏', () => {
        layout.hidden = layout.hidden.includes(i) ? layout.hidden.filter((x) => x !== i) : layout.hidden.concat(i);
        saveAppearance();
        redraw();
      });
      const move = btn('上移', () => {
        [layout.order[j - 1], layout.order[j]] = [i, layout.order[j - 1]];
        saveAppearance();
        redraw();
      });
      move.disabled = !j;
      const size = select(
        [
          ['normal', '常规'],
          ['wide', '双倍宽'],
          ['compact', '紧凑'],
        ],
        layout.sizes[i] || 'normal',
        '尺寸'
      );
      size.onchange = () => {
        layout.sizes[i] = size.value;
        saveAppearance();
      };
      entries.append(line(['宿舍剩余电量', '一卡通余额', '最近考试', '未读消息'][i], '', size, move, toggle));
    });
    return entries;
  }
  function updateList() {
    const list = box('');
    const c = state.brief.cacheStatus || {};
    for (const [k, name, t] of [
      ['schedule', '课表', c.scheduleSyncedAt],
      ['exams', '考试', c.examsSyncedAt],
      ['card', '一卡通'],
      ['power', '电量'],
      ['inbox', '收件箱'],
      ['news', '通知'],
      ['grade', '成绩'],
      ['room', '教室'],
      ['bill', '消费'],
    ]) {
      list.append(
        line(
          name,
          sourceLabel(k) + fmt(t || stamps[k]),
          btn(['grade', 'room', 'bill'].includes(k) ? '前往查询' : '刷新', async (e) => {
            if (['grade', 'room', 'bill'].includes(k)) return open(k);
            e.currentTarget.disabled = true;
            try {
              await partial(k);
              if (modal.open && view === 'settings') redraw();
            } catch (error) {
              notifyUI(error.message);
              if (modal.open) open('settings');
              notifyUI(error.message);
            }
          })
        )
      );
    }
    return list;
  }
  async function watchGrades() {
    if (
      !prefs.newGrades ||
      !prefs.reminders ||
      !owner ||
      state.health !== 'active' ||
      busy ||
      $('loginDialog').open
    )
      return;
    const current = owner;
    try {
      const r = await get('grades', { mode: 'all' });
      if (current === owner) {
        await checkGrades(r.items);
        if (current === owner) await recordMarks(r.items, true);
      }
    } catch {}
  }
  // A minimized window suspends the visible timetable's minute timer.
  setInterval(() => {
    if (!document.hidden || !prefs.reminders || !state.brief) return;
    const iso = bj(),
      date = iso.slice(0, 10);
    if (date !== state.brief.beijingDate) {
      nowDay = date;
      if (!busy && !pendingMessageReads.size && !$('loginDialog').open && !noticeDialog.open)
        void refresh('refresh');
    }
    nowTime = iso.slice(11, 16);
    const kind = busDayType(new Date(iso).getUTCDay());
    const routes = state.brief.nextBus?.departures || [];
    reminders(
      routes.map((r) => {
        const nextTime = shuttleTimes[r.direction]?.[kind]?.find((t) => t > nowTime);
        return { ...r, nextTime, minutesUntil: nextTime ? minute(nextTime) - minute(nowTime) : null };
      })
    );
  }, 60000);
  setInterval(watchGrades, 1800000);
  setInterval(async () => {
    if (!prefs.reminders || busy || $('loginDialog').open) return;
    if (prefs.newNews) await partial('news').catch(() => {});
    if (state.health === 'active' && prefs.lowPower !== 0) await partial('power').catch(() => {});
  }, 900000);
`;
