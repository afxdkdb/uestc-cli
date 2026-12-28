export const deskCore = String.raw`
const desk = (() => {
  const modal = $('campusDesk'),
    main = $('deskContent');
  const node = (tag, value, cls) => el(tag, { text: value, className: cls || '' });
  const box = (cls, ...children) => el('div', { className: cls }, children);
  const flex = (...children) => box('desk-flex', ...children);
  const help = (v) => node('p', v, 'desk-help');
  const btn = (label, fn, extra = '') =>
    el('button', { type: 'button', className: 'desk-btn ' + extra, text: label, onclick: fn });
  const label = (title, field) => el('label', {}, [title, field]);
  const inp = (type, value, attrs = {}) => el('input', { type, value, ...attrs });
  const select = (options, value, title) => {
    const field = el('select', { 'aria-label': title });
    for (const [k, v] of options) field.append(el('option', { value: k, text: v }));
    field.value = value;
    return field;
  };
  const line = (title, meta, ...actions) =>
    box('desk-line', box('', node('strong', title), node('small', meta)), ...actions);
  function stats(pairs) {
    return box('desk-stats', ...pairs.map(([k, v]) => box('', node('span', k, 'meta'), node('b', v))));
  }
  function table(headers, rows) {
    const out = el('table', { className: 'desk-table' });
    const tr = (tag, row) =>
      el(
        'tr',
        {},
        row.map((v) => node(tag, String(v ?? '—') || '—'))
      );
    out.append(
      el('thead', {}, [tr('th', headers)]),
      el(
        'tbody',
        {},
        rows.map((r) => tr('td', r))
      )
    );
    return box('desk-scroll', out);
  }
  async function get(route, args = {}) {
    const path = '/api/campus/' + route + '?' + new URLSearchParams(args);
    const run = async signal => {
      const account = owner;
      try {
        return await apiGet(path, signal);
      } catch (e) {
        if (!(e instanceof TypeError || e.kind === 'service') || route === 'local' || route === 'rooms') throw e;
        await new Promise(resolve => setTimeout(resolve, 650));
        if (signal?.aborted || account !== owner) throw e;
        return apiGet(path, signal);
      }
    };
    const name = queryName(path);
    return name ? controlledRead(name, run) : run();
  }
  const two = (n) => String(n).padStart(2, '0');
  const bj = () => new Date(Date.now() + 28800000).toISOString();
  const dayOf = (d) => d.toISOString().slice(0, 10);
  const dayShift = (day, n) => dayOf(new Date(Date.parse(day + 'T00:00:00Z') + 86400000 * n));
  const weekDay = (day) => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const minute = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const clock = (m) => two(Math.floor(m / 60)) + ':' + two(m % 60);
  const fmt = (ts) =>
    ts ? new Date(Number(ts) + 28800000).toISOString().slice(5, 16).replace('T', ' ') : '未更新';
  const notifyUI = (msg) => {
    if (modal.open) $('deskLive').textContent = msg;
    else showToast(msg);
  };
  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  function store(k, v) {
    try {
      if(k && k===owner && (vault || read(owner+'-protected',false))){
        if(!vault || vault.failed) {notifyUI('设备记录已锁定，未保存。');return false;}
        void writeProtected(v);return true;
      }
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      notifyUI('浏览器无法保存，请允许本地存储');
      return false;
    }
  }
  const shared = 'uestc-appearance-v1';
  let layout = read(shared, {}),
    owner = '',
    prefs = {},
    stamps = {},
    view = '',
    lastMinute = '',
    nowDay = '',
    nowTime = '',
    index = [],
    termList = [];
  let bills = [],
    period = 'day',
    anchor = '',
    fetchId = 0;
  let inboxPage = 1,
    noticePage = 1,
    portalPage = 1,
    taskPage = 1,
    newsLimit = 5,
    messageLimit = 6,
    taskLimit = 6,
    newsError = '';
  const bodies = new Map();
  function save() {
    scheduleTray();
    scheduleDeviceChange();
    if (owner) return store(owner, prefs);
    notifyUI('当前没有可核验账号，设置只在本页有效');
    return false;
  }
  function appearance() {
    devicePrivacyChanged();
    if (layout.private) leaveStudyRoom();
    scheduleTray();
    sizeWorkspace();
    applyQuick();
    drawDeck();
    renderSide();
    if (layout.private) helper.reset();
    automaticTheme();
    const html = document.documentElement;
    html.dataset.motion = layout.motion || 'normal';
    html.dataset.accent = layout.accent || 'purple';
    html.dataset.scene = layout.scene || 'season';
    if (typeof applyScene==='function') applyScene();
    html.dataset.paper = layout.paper || 'default';
    html.dataset.font = layout.font || 'normal';
    const privacyChanged = html.classList.contains('private') !== !!layout.private;
    html.classList.toggle('private', !!layout.private);
    $('deskPrivate').setAttribute('aria-pressed', String(!!layout.private));
    $('deskPrivate').replaceChildren(icon('privacy'), layout.private ? '退出隐私' : '隐私模式');
    if (state.brief) {
      updateHero();
      if (privacyChanged && nowDay) todayStrip();
      if (privacyChanged && $('kpiStrip').childElementCount) renderKpis();
      else tiles();
      fitTimetable();
    }
  }
  function saveAppearance() {
    keepView();
    store(shared, layout);
    scheduleDeviceChange();
    appearance();
  }
  function tiles() {
    const items = [...$('kpiStrip').children],
      order = layout.order || [0, 1, 2, 3];
    $('kpiStrip').classList.add('edit-layout');
    items.forEach((n, i) => {
      n.style.order = order.indexOf(i);
      n.hidden = !!layout.hidden?.includes(i);
      n.classList.toggle('wide', layout.sizes?.[i] === 'wide');
      n.classList.toggle('compact', layout.sizes?.[i] === 'compact');
      if (layout.private && i < 2) n.setAttribute('aria-label', n.title);
      else n.removeAttribute('aria-label');
      n.draggable = true;
      n.ondragstart = (e) => e.dataTransfer.setData('application/x-uestc-tile', String(i));
      n.ondragover = (e) => e.preventDefault();
      n.ondrop = (e) => {
        e.preventDefault();
        const s = e.dataTransfer.getData('application/x-uestc-tile');
        if (!/^[0-3]$/.test(s)) return;
        const next = order.filter((x) => x !== Number(s));
        next.splice(order.indexOf(i), 0, Number(s));
        layout.order = next;
        saveAppearance();
      };
    });
  }
  const panels = {};
  function open(key, query) {
    if (!state.brief) return;
    if (activeTool) {
      if (key === activeTool && !query) {
        if (key === 'plan') selectPlanPart('plan-agenda');
        return toolPage(key);
      }
      modal.append(main);
      activeTool = '';
    }
    view = key;
    fetchId++;
    closeMenus();
    $('deskLive').textContent = '';
    main.replaceChildren(node('h2', titles[key]));
    for (const b of modal.querySelectorAll('[data-desk]')) {
      const selected = b.dataset.desk === (key === 'degree' ? 'grade' : key);
      b.classList.toggle('desk-selected', selected);
      b.setAttribute('aria-pressed', String(selected));
    }
    if (!modal.open) {
      modal.showModal();
      modal.querySelector('.desk-head .desk-selected')?.focus({ preventScroll: true });
    }
    requestAnimationFrame(syncAllLeafGroups);
    main.scrollTop = 0;
    panels[key](query);
  }
  const titles = {
    pathway: '毕业路径推演',
    knowledge: '课程知识库',
    services: '校园生活服务',
    atlas: '校园地图与通勤',
    dossier: '课程档案',
    availability: '共同空闲时间',
    recap: '校园年度报告',
    watch: '生活预测',
    impact: '变更影响分析',
    devices: '跨设备同步',
    timeline: '变更时间线',
    todos: '待办中心',
    diagnostics: '校园服务诊断',
    lessons: '管理课表',
    elections: '选课结果',
    attachments: '通知附件',
    plan: '我的日程',
    collections: '通知收藏与标签',
    grade: '成绩与绩点',
    degree: '学业规划中心',
    grad: '研究生教务',
    revision: '考试与复习计划',
    studyPlan: '智能复习排期',
    reviewTask: '编辑日程',
    room: '自习室查询',
    bill: '消费分析',
    find: '全局搜索',
    settings: '偏好与提醒',
  };
  for (const b of document.querySelectorAll('[data-desk]')) b.onclick = () => open(b.dataset.desk);
  $('deskClose').onclick = () => modal.close();
  modal.onclose = () => {
    if (modal.open || activeTool) return;
    view = '';
    fetchId++;
    toolPage($('main').dataset.page);
  };
  $('deskPrivate').onclick = () => {
    layout.private = !layout.private;
    saveAppearance();
  };
  window.addEventListener('keydown', (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 'k' &&
      !noticeDialog.open &&
      !$('loginDialog').open &&
      !$('exportDialog').open
    ) {
      e.preventDefault();
      open('find');
    }
  });
  function redraw() {
    if (activeTool) toolPage(activeTool);
    else if (modal.open && view) {
      const panel = view === 'settings' && main.querySelector('.plus-settings');
      open(view,panel ? {key:panel.dataset.current,query:panel.querySelector('.pref-search input').value,scroll:main.scrollTop} : undefined);
    }
  }
  function plot(points, kind = 'line') {
    if (!points.length) return help('暂无可用数据');
    const canvas = el('canvas', {
      className: 'desk-plot',
      width: 760,
      height: 300,
      role: 'img',
      'aria-label': points.map((p) => p.join(' ')).join('，'),
    });
    const ctx = canvas.getContext('2d'),
      colors = getComputedStyle(document.documentElement);
    const color = (k) => colors.getPropertyValue('--' + k).trim();
    const inks = [color('accent'), '#4d98dc', '#28ac89', '#ecae42', '#d27089', '#8797b7'];
    ctx.font = '21px system-ui';
    ctx.fillStyle = color('sub');
    if (kind === 'pie') {
      let a = -Math.PI / 2,
        total = points.reduce((s, p) => s + p[1], 0);
      for (const [i, [name, v]] of points.entries()) {
        const end = a + (Math.PI * 2 * v) / (total || 1);
        ctx.strokeStyle = inks[i % inks.length];
        ctx.lineWidth = 54;
        ctx.beginPath();
        ctx.arc(154, 150, 105, a, end);
        ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fillRect(340, 29 + i * 41, 18, 18);
        ctx.fillStyle = color('sub');
        ctx.fillText(name + '   ' + v.toFixed(2) + ' 元', 378, 46 + i * 41);
        a = end;
      }
      ctx.textAlign = 'center';
      ctx.fillText('支出占比', 154, 158);
    } else {
      const max = Math.max(...points.map((p) => p[1]), 1);
      const x = (i) => (points.length === 1 ? 380 : 48 + (i * 664) / (points.length - 1));
      const y = (v) => 244 - (v / max) * 198;
      ctx.lineWidth = 3;
      ctx.strokeStyle = color('border');
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(42, 46 + i * 49.5);
        ctx.lineTo(718, 46 + i * 49.5);
        ctx.stroke();
      }
      ctx.strokeStyle = color('accent');
      ctx.lineWidth = 5;
      ctx.beginPath();
      if (kind !== 'bar') points.forEach((p, i) => ctx.lineTo(x(i), y(p[1])));
      ctx.stroke();
      points.forEach(([name, value], i) => {
        ctx.fillStyle = color('accent');
        ctx.beginPath();
        if (kind === 'bar') ctx.roundRect(x(i) - 12, y(value), 24, 244 - y(value), 5);
        else ctx.arc(x(i), y(value), 6, 0, Math.PI * 2);
        ctx.fill();
        if (i % Math.ceil(points.length / 6) === 0 || i === points.length - 1) {
          ctx.fillStyle = color('sub');
          ctx.textAlign = 'center';
          ctx.fillText(name.slice(-7), x(i), 284, 90);
          ctx.fillText(String(+value.toFixed(2)), x(i), y(value) - 14, 88);
        }
      });
    }
    return canvas;
  }
`;
