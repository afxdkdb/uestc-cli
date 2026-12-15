export const inboxTools = String.raw`
  const filters = $('deskNoticeFilters');
  const term = inp('search', '', { placeholder: '标题、部门或正文', 'aria-label': '搜索公告' });
  const since = inp('date', '', { 'aria-label': '通知起始日期' }),
    until = inp('date', '', { 'aria-label': '通知截止日期' });
  const origin = select(
    [
      ['all', '全部来源'],
      ['学工部', '学工部'],
      ['大创', '大创'],
      ['学科竞赛', '学科竞赛'],
      ['saved', '我的收藏'],
      ['pinned', '我的置顶'],
    ],
    'all',
    '公告来源和标记'
  );
  const department = inp('search', '', { placeholder: '发布部门', 'aria-label': '发布部门' });
  const indexTip = help('');
  let scanning = false,
    stopScan = false;
  const searchAll = btn('检索正文', async () => {
    if (scanning) {
      stopScan = true;
      return;
    }
    const list = state.notices.filter((n) => n.id && !bodies.has(n.key));
    scanning = true;
    stopScan = false;
    searchAll.textContent = '停止检索';
    let skipped = 0;
    try {
      for (const [i, n] of list.entries()) {
        if (stopScan || !state.notices.includes(n)) break;
        indexTip.textContent = '检索已载入的公告 · ' + (i + 1) + ' / ' + list.length;
        try {
          const result = await apiGet('/api/notice/detail?id=' + encodeURIComponent(n.id));
          if (result.id === n.id) bodies.set(n.key, result.parts.map((p) => p.text).join(' '));
          renderNoticePanels();
        } catch {
          skipped++;
        }
        if (i + 1 < list.length) await new Promise((resolve) => setTimeout(resolve, 800));
      }
    } finally {
      indexTip.textContent =
        '本页已索引 ' + bodies.size + ' 条正文' + (skipped ? ' · ' + skipped + ' 条暂时无法读取' : '');
      scanning = false;
      searchAll.textContent = '检索正文';
    }
  });
  filters.append(
    term,
    origin,
    department,
    label('从', since),
    label('到', until),
    searchAll,
    btn('清空', () => {
      term.value = department.value = since.value = until.value = '';
      origin.value = 'all';
      noticeSource = '';
      renderNoticePanels();
    }),
    indexTip
  );
  filters.oninput = () => {
    if (origin.value !== 'all') noticeSource = '';
    renderNoticePanels();
  };
  const sourceOf = (n) => n.department || (!n.source ? '校内通知' : n.source === '学工部' ? n.source : '教务处');
  const match = (v, q) =>
    String(v || '')
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  const flagged = (n, type) => !!prefs[type]?.some((item) => item.key === n.key);
  function filterNews(list) {
    const v = origin.value;
    if (v === 'saved' || v === 'pinned') {
      const map = new Map(list.map((n) => [n.key, n]));
      list = (prefs[v] || []).map((n) => map.get(n.key) || n);
    } else if (v === '大创')
      list = list.filter((n) => n.source === v || /大创|创新创业训练|创新训练|创新计划/.test(n.title));
    else if (v === '学科竞赛') list = list.filter((n) => n.source === v || /竞赛|大赛/.test(n.title));
    else if (v !== 'all') list = list.filter((n) => n.source === v);
    return list
      .filter(
        (n) =>
          match([n.title, sourceOf(n), bodies.get(n.key)].join(' '), term.value) &&
          match(sourceOf(n), department.value) &&
          (!since.value || n.publishTime?.slice(0, 10) >= since.value) &&
          (!until.value || n.publishTime?.slice(0, 10) <= until.value)
      )
      .sort((a, b) => Number(flagged(b, 'pinned')) - Number(flagged(a, 'pinned')));
  }
  function noticeActions(n) {
    const bar = $('noticeActions');
    bar.replaceChildren();
    for (const [k, title] of [
      ['saved', '收藏'],
      ['pinned', '置顶'],
    ]) {
      const marked = flagged(n, k);
      const button = btn(
        (marked ? '取消' : '') + title,
        () => {
          const list = prefs[k] || [];
          prefs[k] = marked ? list.filter((i) => i.key !== n.key) : [n, ...list].slice(0, 256);
          save();
          noticeActions(n);
          renderNoticePanels();
        },
        marked ? 'selected' : ''
      );
      bar.append(button);
    }
  }
  async function joinNews(rows) {
    const current = state.brief;
    const more = await Promise.all(rows.map(async (n) => ({ ...n, key: await noticeKey(n, current.principal) })));
    if (current !== state.brief) return;
    state.notices = [...new Map([...more, ...state.notices].map((n) => [n.key, n])).values()].sort(
      (a, b) => Number(b.isTop) - Number(a.isTop) || String(b.publishTime).localeCompare(a.publishTime)
    );
    renderNoticePanels();
  }
  async function publicNews() {
    try {
      const before = state.brief;
      const data = await get('news');
      if (before !== state.brief) return;
      await joinNews(data.notices);
      newsError = data.unavailable?.length ? data.unavailable.join('、') + ' 暂时无法加载' : '';
      stamps.news = Date.now();
      showUpdates();
    } catch {
      newsError = '扩展公告暂时无法读取';
    }
    $('newsError').textContent = newsError;
    checkNews();
  }
  $('moreNotices').onclick = async function () {
    this.disabled = true;
    try {
      const before = state.brief;
      const data = await get('notices', { page: noticePage + 1 });
      if (before !== state.brief) return;
      await joinNews(data.notices);
      noticePage++;
      if (data.notices.length < 5 || noticePage * 5 >= data.total) this.hidden = true;
    } catch (e) {
      showToast(e.message);
    } finally {
      this.disabled = false;
    }
  };
  function inboxTools() {
    const inbox = state.brief.inbox,
      area = $('portalTasks');
    area.replaceChildren();
    $('moreInbox').hidden = !inbox || inboxPage * 6 >= Math.max(inbox.messageTotal || 0, inbox.todoCount || 0);
    if (!inbox?.todoCount) return;
    area.append(node('h3', '云中成电待办 · ' + inbox.todoCount));
    for (const task of inbox.todos || []) {
      const info = el('details', { className: 'desk-box' }, [
        node('summary', task.title || '校园待办'),
        help([task.status, task.time].filter(Boolean).join(' · ') || '暂无状态信息'),
        el('a', {
          href: 'https://eportal.uestc.edu.cn/new/index.html?browser=no',
          target: '_blank',
          rel: 'noopener noreferrer',
          text: '前往云中成电办理',
          className: 'link',
        }),
      ]);
      area.append(info);
    }
  }
  $('moreInbox').onclick = async function () {
    this.disabled = true;
    const b = state.brief?.inbox;
    try {
      const r = await get('inbox', { page: inboxPage + 1 });
      if (b !== state.brief.inbox) return;
      const merge = (a = [], v = []) => [...new Map([...a, ...v].map((x) => [x.id || x.title, x])).values()];
      b.messages = merge(b.messages, r.messages);
      b.todos = merge(b.todos, r.todos);
      if (r.unreadPreview) b.unreadPreview = merge(b.unreadPreview, r.unreadPreview);
      inboxPage++;
      renderInboxView();
      inboxTools();
    } catch (e) {
      showToast(e.message);
    } finally {
      this.disabled = false;
    }
  };
  panels.find = () => {
    const q = inp('search', '', {
      placeholder: '搜索课程、教师、考试、通知、个人日程或功能',
      'aria-label': '全局搜索',
    });
    const out = box('');
    main.append(flex(q), out);
    q.focus();
    function paint() {
      out.replaceChildren();
      const add = (title, note, go) => {
        const row = el('button', { type: 'button', className: 'desk-line', onclick: go }, [
          box('', node('strong', title), node('small', note)),
          icon('right'),
        ]);
        out.append(row);
      };
      for (const [k, v] of Object.entries(titles))
        if (k !== 'find' && match(v, q.value)) add(v, '功能', () => open(k));
      for (const b of navButtons) {
        const label = b.querySelector('span').textContent;
        if (match(label, q.value))
          add(label, '页面', () => {
            modal.close();
            navigate(b.dataset.view);
          });
      }
      if (q.value.trim()) {
        for (const e of index.filter((e) => match([e.name, e.place, e.teacher, e.date].join(' '), q.value))) {
          add(e.name, [e.kind, e.date, e.from, e.place].filter(Boolean).join(' · '), () => {
            anchor = e.date;
            period = 'day';
            open('plan');
          });
        }
        for (const n of state.notices.filter((n) => match(n.title + ' ' + (bodies.get(n.key) || ''), q.value))) {
          add(n.title, sourceOf(n), () => {
            modal.close();
            openNotice(n);
          });
        }
        for (const c of state.courses.filter((c) =>
          match(c.courseName + ' ' + c.teacher + ' ' + c.room, q.value)
        )) {
          add(c.courseName, [c.teacher, c.room, c.weeksText].filter(Boolean).join(' · '), () => {
            modal.close();
            navigate('schedule');
            switchWeek(c.weeks?.[0] || state.selectedWeek);
          });
        }
      }
      if (!out.childElementCount) out.append(help('没有匹配结果。可在消息页检索公告正文。'));
    }
    q.oninput = paint;
    q.onkeydown = (e) => {
      if (e.key === 'Enter') out.querySelector('button')?.click();
    };
    paint();
  };
`;
