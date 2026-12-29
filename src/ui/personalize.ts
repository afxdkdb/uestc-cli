export const personalize = String.raw`
  const themeMedia = matchMedia('(prefers-color-scheme: dark)');
  const inWindow = (time, start, end) =>
    start < end ? time >= start && time < end : start > end && (time >= start || time < end);
  const validTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  function automaticTheme() {
    if (!['system', 'timed'].includes(layout.mode)) return;
    const night =
      layout.mode === 'system'
        ? themeMedia.matches
        : inWindow(bj().slice(11, 16), layout.night || '19:00', layout.light || '07:00');
    const next = night ? 'dark' : 'light';
    if (document.documentElement.dataset.theme !== next) setTheme(next);
  }
  themeMedia.addEventListener('change', automaticTheme);
  function manualTheme() {
    layout.mode = 'manual';
    store(shared, layout);
  }
  const shortcuts = [...document.querySelectorAll('.desk-bar [data-desk]')];
  const quickKeys = shortcuts.map((n) => n.dataset.desk);
  function applyQuick() {
    for (const k of shortcuts) k.hidden = k.dataset.desk !== 'settings' && layout.hide?.includes(k.dataset.desk);
    for (const key of layout.quick || quickKeys) {
      const item = shortcuts.find((n) => n.dataset.desk === key);
      if (item) item.parentNode.append(item);
    }
  }
  function appearanceOptions() {
    const theme = field('主题色', 'accent', palette, 'purple', layout);
    const choice = theme.querySelector('select');
    const shades = box('pref-shades');
    const clock = field('明暗模式','mode',[
      ['manual','手动'], ['system','跟随系统'], ['timed','按北京时间']
    ],'manual',layout);
    const mode = clock.querySelector('select');
    const times = box('pref-hours');
    for (const [k, name, d] of [
      ['night', '转深色', '19:00'],
      ['light', '转浅色', '07:00'],
    ]) {
      const t = inp('time', layout[k] || d);
      t.onchange = () => {
        if (validTime(t.value)) {
          layout[k] = t.value;
          saveAppearance();
        }
      };
      times.append(label(name,t));
    }
    const manual = box('pref-switch');
    const updateClock = () => {
      times.hidden = mode.value !== 'timed';
      manual.hidden = mode.value !== 'manual';
      for (const b of manual.children)
        b.setAttribute('aria-pressed',String(b.dataset.scheme===document.documentElement.dataset.theme));
    };
    for (const [key,name,symbol] of [['light','浅色','sun'],['dark','深色','moon']]) {
      const toggle = btn(name,()=>{
        if (document.documentElement.dataset.theme !== key) $('btnTheme').click();
        updateClock();
      });
      toggle.dataset.scheme = key;
      toggle.prepend(icon(symbol));
      manual.append(toggle);
    }
    mode.addEventListener('change', updateClock);
    for (const [key,name] of palette) {
      const swatch = el('button',{type:'button',title:name,'aria-label':name,'data-shade':key,
        onclick:() => {
          choice.value = key;
          choice.dispatchEvent(new Event('change',{bubbles:true}));
        }}, [icon('check')]);
      shades.append(swatch);
    }
    function reflectTheme() {
      for (const b of shades.children) b.setAttribute('aria-pressed',String(b.dataset.shade===choice.value));
      mode.value = layout.mode || 'manual';
      updateClock();
    }
    choice.addEventListener('change',reflectTheme);
    reflectTheme();
    const preview = box('pref-preview',theme,shades);
    const art = document.querySelector('.hero svg.campus');
    if (art) {
      art.id ||= 'pref-landscape';
      const svg = document.createElementNS(art.namespaceURI,'svg');
      const use = document.createElementNS(art.namespaceURI,'use');
      use.setAttribute('href','#'+art.id);
      svg.setAttribute('viewBox',art.getAttribute('viewBox'));
      svg.setAttribute('aria-hidden','true');
      svg.append(use);
      preview.append(svg);
    }
    const schedule = box('pref-schedule',clock,manual,times);
    clock.prepend(icon('moon'));
    return box('pref-appearance',preview,
      box('pref-fields',
        field('内容密度','density',[['regular','舒展'],['compact','紧凑']],'regular',layout),
        field('背景','paper',[['default','默认'],['sky','浅蓝'],['mint','浅绿'],['sun','浅黄'],['purple','浅紫']],'default',layout),
        field('字体','font',[['small','紧凑'],['normal','标准'],['large','放大']],'normal',layout),
        field('动效','motion',[['normal','标准'],['soft','轻柔'],['off','关闭']],'normal',layout)),
      schedule);
  }
  function quickOptions() {
    const bar = box('pref-quick');
    for (const key of layout.quick || quickKeys) {
      if (key === 'settings') continue;
      const toggle = inp('checkbox', '');
      toggle.checked = !layout.hide?.includes(key);
      toggle.onchange = () => {
        layout.hide = quickKeys.filter((k) => (k === key ? !toggle.checked : layout.hide?.includes(k)));
        saveAppearance();
      };
      const up = btn('置前', () => {
        layout.quick = [key, ...(layout.quick || quickKeys).filter((k) => k !== key)];
        saveAppearance();
        redraw();
      });
      up.setAttribute('aria-label', '置前' + titles[key]);
      bar.append(flex(label(titles[key], toggle), up));
    }
    return box('pref-shortcuts', node('strong', '首页快捷入口'), bar);
  }
  function calendarSettings() {
    const id = (t) => t.academicYear + '-' + (t.semester.match(/[12]/)?.[0] || '');
    const terms = state.calendar || [];
    const current = state.brief.term;
    const choose = select(
      [...terms.map((t) => [id(t), termTitle(id(t)) + (t.note === '本机校正' ? ' · 自定' : '')]), ['', '添加学期']],
      current && terms.some(t => id(t) === id(current)) ? id(current) : '',
      '选择校历'
    );
    const number = inp('text', '', { placeholder: '2027-2028-1', maxlength: 11 }),
      date = inp('date', ''),
      weeks = inp('number', '20', { min: 1, max: 30 });
    function fill() {
      const t = terms.find((t) => id(t) === choose.value);
      number.value = choose.value;
      number.readOnly = !!t;
      date.value = t?.startDate || '';
      weeks.value = t?.totalWeeks || 20;
      reset.disabled = t?.note !== '本机校正';
    }
    const send = async (reset) => {
      if (!owner || busy) return notifyUI('请登录并等待当前刷新结束');
      try {
        await apiPost('/api/calendar', {
          label: number.value.trim(),
          startDate: date.value,
          weeks: +weeks.value,
          reset,
        });
        modal.close();
        await refresh('refresh');
      } catch (e) {
        notifyUI(e.message);
      }
    };
    const reset = btn('撤销校正', () => send(true));
    choose.onchange = fill;
    fill();
    return box(
      'desk-box',
      node('strong', '校历维护'),
      help('按教务处最新校历填写第一周周一。新增学期编号如 2027-2028-1，仅影响本机。'),
      box('desk-flex pref-calendar',
        label('选择校历',choose),
        label('学期编号', number),
        label('开学周一', date),
        label('周数', weeks),
        btn('更新校历', () => send(false)),
        reset
      )
    );
  }
  function safeSettings(data) {
    if (data?.schema !== 1 || !data.appearance || !data.options) throw Error('无法识别备份格式');
    const a = data.appearance,
      p = data.options,
      appearance = {},
      options = {};
    const ensure = (ok) => {
      if (!ok) throw Error('备份内容不完整或格式有误');
    };
    for (const [k, choices] of Object.entries({
      mode: ['manual', 'system', 'timed'],
      accent: palette.map((x) => x[0]),
      homePhase: homePhases.map(x=>x[0]),
      scene: ['fixed','season'],
      chatDisplay: ['side','work','float'],
      paper: ['default', 'sky', 'mint', 'sun', 'purple'],
      font: ['normal', 'small', 'large'],
      density: ['regular','compact'],
    })) {
      if (k in a) {
        ensure(choices.includes(a[k]));
        appearance[k] = a[k];
      }
    }
    if ('phoneTabs' in a) {
      ensure(Array.isArray(a.phoneTabs)&&a.phoneTabs.length===3&&new Set(a.phoneTabs).size===3&&
        a.phoneTabs.every(k=>k!=='today'&&navButtons.some(b=>b.dataset.view===k)));
      appearance.phoneTabs=a.phoneTabs;
    }
    if (typeof a.foldHero === 'boolean') appearance.foldHero = a.foldHero;
    if ('hidden' in a) {
      ensure(Array.isArray(a.hidden) && a.hidden.length <= 4 && a.hidden.every((i) => [0, 1, 2, 3].includes(i)));
      appearance.hidden = a.hidden;
    }
    if ('sizes' in a) {
      ensure(a.sizes && typeof a.sizes === 'object');
      appearance.sizes = {};
      for (const k of [0, 1, 2, 3])
        if (['compact', 'wide', 'normal'].includes(a.sizes[k])) appearance.sizes[k] = a.sizes[k];
    }
    for (const k of ['night', 'light'])
      if (k in a) {
        ensure(validTime(a[k]));
        appearance[k] = a[k];
      }
    for (const k of ['order', 'quick', 'hide']) {
      if (!(k in a)) continue;
      const keys = k === 'order' ? [0, 1, 2, 3] : quickKeys;
      ensure(
        Array.isArray(a[k]) &&
          a[k].every((v) => keys.includes(v)) &&
          new Set(a[k]).size === a[k].length &&
          (k === 'hide' || a[k].length === keys.length)
      );
      appearance[k] = a[k];
    }
    for (const k of ['budget', 'requiredCredits', 'earnedCredits', 'lowPower', ...times.map((x) => x[0])]) {
      if (k in p) {
        ensure(Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= 1000000);
        options[k] = p[k];
      }
    }
    for (const k of ['quietStart', 'quietEnd'])
      if (k in p) {
        ensure(validTime(p[k]));
        options[k] = p[k];
      }
    if ('words' in p) {
      ensure(typeof p.words === 'string' && p.words.length <= 160);
      options.words = p.words;
    }
    if (['both', 'qsh-sh', 'sh-qsh', 'off'].includes(p.route)) options.route = p.route;
    if (['off', 'auto'].includes(p.examMode)) options.examMode = p.examMode;
    if (typeof p.autoCheck === 'boolean') options.autoCheck = p.autoCheck;
    return { schema: 1, appearance, options };
  }
  function dataSettings() {
    const file = inp('file', '', { accept: '.json,application/json', hidden: true });
    const apply = (a, p) => {
      const keep = layout.private;
      layout = { ...a, private: keep };
      prefs = p;
      startFocusClock();
      saveAppearance();
      save();
      lastMinute = '';
      applyLessons(original);
      makeIndex();
      renderAll();
      redraw();
    };
    const clear = async (area) => {
      if (busy || !owner) return notifyUI('请登录并等待刷新结束');
      const msg = {
        browser: '清空当前账号在此浏览器的任务、课表调整、收藏、偏好与提醒记录',
        academic: '清空当前账号本机课表、考表及校历校正',
        power: '清空本机所有宿舍用电历史（含其他账号的记录）',
      };
      const titlesMap = {
        browser: '清空浏览器本地数据？',
        academic: '清空本机教务缓存？',
        power: '清空本机用电历史？',
      };
      if (!(await askConfirm(titlesMap[area] || '确认清空？', msg[area] + '。此操作无法撤销。', '确认清空', true))) return;
      try {
        if (area === 'browser') {
          indexed.clear();
          bodies.clear();
          const target=owner;
          await helper.forgetHistory(target);
          if(window.indexedDB)await Promise.all(['sh','qsh'].map(k=>deviceConfigStore(target+'/atlas/'+k,{})));
          if(owner!==target)return;
          helper.reset();
          localStorage.removeItem(owner + '-sent');
          apply(layout, {});
        } else {
          await apiPost('/api/data/clear', { area, owner });
          modal.close();
          await refresh('refresh');
        }
      } catch (e) {
        notifyUI(e.message);
      }
    };
    file.onchange = async () => {
      const f = file.files[0],
        account = owner;
      if (!f) return;
      try {
        if (f.size > 32768) throw Error('备份文件过大');
        const backup = safeSettings(JSON.parse(await f.text()));
        if (
          owner &&
          account === owner &&
          file.isConnected &&
          (await askConfirm('导入外观与偏好设置？', '将覆盖外观与个人偏好，同时保留日程、收藏、提醒授权和本地课程。', '确认导入', false))
        )
          apply(backup.appearance, { ...prefs, ...backup.options });
      } catch (e) {
        notifyUI('导入失败 · ' + e.message);
      } finally {
        file.value = '';
      }
    };
    return box(
      'desk-box',
      node('strong', '个人数据与隐私'),
      help(
        '备份包含配色、排序、预算、学分目标和提醒偏好。账号、登录信息、成绩、日程和消息不写入文件。备份为明文，请妥善保管。'
      ),
      flex(
        btn('备份设置', () => {
          try {
            saveBlob(
              new Blob([JSON.stringify(safeSettings({ schema: 1, appearance: layout, options: prefs }), null, 2)], {
                type: 'application/json',
              }),
              '校园偏好-' + nowDay + '.json'
            );
          } catch (e) {
            notifyUI(e.message);
          }
        }),
        file,
        btn('导入设置', () => file.click()),
        btn('恢复默认', () => {
          if (!confirm('重置外观和偏好并停用提醒？保留日程、收藏与手动课程。')) return;
          const keep = [...backupKeys, 'lessons', 'saved', 'pinned', 'viewedScores', 'gradeIds', 'seen', 'myPlaces','lifeLog','campusSheets','merit','attendance','scheduleHistory','lessonRestore','shiftUndo',
            'growth','roomNotes','roomAlarm','roomHolds','house','pocket','spendTarget','courseTargets','pathChecks'];
          apply({}, Object.fromEntries(keep.filter((k) => k in prefs).map((k) => [k, prefs[k]])));
        })
      ),
      help('下方清理操作不会修改学校系统。清理用电历史会影响这台电脑当前配置下的所有房间。'),
      flex(
        ...(!state.mode&&deskInfo?.courseLibrary?[btn('清空本机课程知识库',async()=>{
          const account=owner;
          if(!account||!await askConfirm('清空本机课程知识库？','删除当前账号本机的导入资料、错题和复习记录。课程档案笔记和原文件会保留。','确认清空',true)||account!==owner)return;
          try{
            await apiPost('/api/desktop/vault',{op:'knowledge',action:'clear',owner:account,confirm:true});
            if(account===owner){modal.close();notifyUI('本机课程知识库已清空');}
          }catch{if(account===owner)notifyUI('未能清空课程知识库，请重试。');}
        })]:[]),
        btn('清空本账号浏览器数据', () => clear('browser')),
        btn('清空教务缓存', () => clear('academic')),
        btn('清空本机电量记录', () => clear('power'))
      )
    );
  }
  function heroStatus() {
    const term = state.brief.term,
      exam = state.brief.upcomingExams?.[0];
    const course = state.brief.todayClasses?.find((c) => c.startTime <= nowTime && c.endTime > nowTime);
    const today = nowDay || state.brief.beijingDate;
    const holiday =
      (state.calendar || []).some((t) => t.startDate <= today) &&
      (state.calendar || []).some((t) => t.startDate > today);
    const title =
      exam?.day === today
        ? '今日有考试'
        : course
          ? '正在上课'
          : !term
            ? holiday
              ? '假期 · 非教学周'
              : '请核对校历'
            : state.brief.todayClasses?.length
              ? '今日 ' + state.brief.todayClasses.length + ' 门课'
              : '今日无课';
    if ($('main').dataset.page === 'today') $('hdrMeta').append(node('span', title, 'week context'));
  }
  const lastValues = new Map();
  function tileDetail(tile, art, value) {
    if (layout.private || !owner || !Number.isFinite(Number(value))) return;
    const prev = lastValues.get(art);
    if (prev != null && prev !== value) tile.querySelector('.kpi-val').classList.add('changed');
    lastValues.set(art, value);
    let rows = [];
    if (art === 'power')
      rows = state.powerHistory
        .slice()
        .sort((a, b) => a.ts - b.ts)
        .slice(-15)
        .map((r) => r.remainingEnergy);
    if (art === 'card' || art === 'mail') {
      const key = art + 'Trend';
      const before = prefs[key] || [];
      if (before.at(-1)?.day !== nowDay || before.at(-1)?.value !== value) {
        prefs[key] = [...before, { day: nowDay, value }].slice(-14);
        if (owner) store(owner, prefs);
      }
      rows = prefs[key].map((x) => Number(x.value));
    }
    if (rows.length < 2 || !rows.every(Number.isFinite)) return;
    const chart = el('canvas', {
      className: 'mini-trend',
      width: 156,
      height: 44,
      title: '近 ' + rows.length + ' 次记录趋势',
    });
    const ctx = chart.getContext('2d');
    if (!ctx) return;
    const min = Math.min(...rows),
      span = Math.max(...rows) - min;
    ctx.strokeStyle = getComputedStyle(tile).getPropertyValue('--accent').trim();
    ctx.lineWidth = 4;
    rows.forEach((n, i) => ctx.lineTo(3 + (i * 150) / (rows.length - 1), span ? 39 - (34 * (n - min)) / span : 22));
    ctx.stroke();
    tile.append(chart);
  }
  let touch;
  const cancelSwipe = () => {
    touch = null;
  };
  const surface = $('main');
  surface.addEventListener('touchcancel', cancelSwipe, { passive: true });
  surface.addEventListener(
    'touchstart',
    (e) => {
      touch =
        e.touches.length === 1 &&
        !e.target.closest('a,button,select,input,textarea,dialog,.tt-wrap,table,.desk-bar,[role=tablist]')
          ? e.touches[0]
          : null;
    },
    { passive: true }
  );
  surface.addEventListener(
    'touchend',
    (e) => {
      if (!touch || e.changedTouches.length !== 1 || innerWidth > 760) return;
      const x = e.changedTouches[0].clientX - touch.clientX,
        y = e.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(x) < 85 || Math.abs(y) * 2 > Math.abs(x)) return;
      const visible = visibleTabs();
      const i = visible.findIndex((n) => n.dataset.view === surface.dataset.page);
      if (i >= 0) visible[i + (x < 0 ? 1 : -1)]?.click();
    },
    { passive: true }
  );
`;
