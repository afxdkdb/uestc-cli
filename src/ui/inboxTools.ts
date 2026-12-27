import { globalSearch } from './globalSearch.js';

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
      ['subscribed', '关键词订阅'],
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
          if (result.id === n.id && state.notices.includes(n)) captureNotice(n, result.parts);
          renderNoticePanels();
        } catch {
          skipped++;
        }
        if (i + 1 < list.length) await new Promise((resolve) => setTimeout(resolve, 800));
      }
    } finally {
      indexTip.textContent =
        '已索引 ' + bodies.size + ' 条正文' + (skipped ? ' · ' + skipped + ' 条暂时无法读取' : '');
      scanning = false;
      searchAll.textContent = '检索正文';
    }
  });
  const noticeMore = box('feed-advanced', department, label('从', since), label('到', until));
  noticeMore.id = 'noticeMore';
  noticeMore.hidden = true;
  const moreLabel = node('span','更多筛选');
  const toggleMore = btn('', () => {
    noticeMore.hidden = !noticeMore.hidden;
    toggleMore.setAttribute('aria-expanded', String(!noticeMore.hidden));
  });
  toggleMore.append(icon('sliders'),moreLabel);
  toggleMore.setAttribute('aria-controls',noticeMore.id);
  toggleMore.setAttribute('aria-expanded','false');
  const noticeTools = box('feed-notice-tools',
    moreButton,
    searchAll,
    btn('附件中心', () => open('attachments')),
    btn('订阅关键词', () => {
      open('settings',{key:'reminders'});
      main.querySelector('input[placeholder*="奖学金"]')?.focus();
    }),
    btn('清空', () => {
      term.value = department.value = since.value = until.value = '';
      origin.value = 'all';
      orderNews.value = 'time';
      noticeSource = '';
      noticePage = 1;
      renderNoticePanels();
    })
  );
  filters.append(term, origin, orderNews, toggleMore, noticeMore, noticeTools, indexTip);
  filters.oninput = () => {
    noticePage = 1;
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
    const active = [department.value, since.value, until.value].filter(Boolean).length;
    moreLabel.textContent = active ? '更多筛选 (' + active + ')' : '更多筛选';
    const v = origin.value;
    if (v === 'saved' || v === 'pinned') {
      const map = new Map(list.map((n) => [n.key, n]));
      list = (prefs[v] || []).map((n) => map.get(n.key) || n);
    } else if (v === 'subscribed') list = list.filter(subscribed);
    else if (v === '大创')
      list = list.filter((n) => n.source === v || /大创|创新创业训练|创新训练|创新计划/.test(n.title));
    else if (v === '学科竞赛') list = list.filter((n) => n.source === v || /竞赛|大赛/.test(n.title));
    else if (v !== 'all') list = list.filter((n) => n.source === v);
    return list
      .filter(
        (n) =>
          match([n.title, sourceOf(n), bodies.get(n.key), prefs.tags?.[n.key]].join(' '), term.value) &&
          match(sourceOf(n), department.value) &&
          (!since.value || n.publishTime?.slice(0, 10) >= since.value) &&
          (!until.value || n.publishTime?.slice(0, 10) <= until.value)
      )
      .sort(byNews);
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
    eventsFor(n, bar);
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
  function pager(area, name, page, limit, total, load, extra = false) {
    area.replaceChildren();
    area.hidden = !total && !extra;
    if (area.hidden) return;
    const pages = Math.max(1, Math.ceil(total / limit));
    const prev = btn('上一页', () => go(page - 1, limit));
    const next = btn('下一页', () => go(page + 1, limit));
    const size = select(
      [5, ...(name === '通知' ? [] : [6]), 10, 20].map((n) => [n, n + ' 条 / 页']),
      String(limit),
      name + '每页条数'
    );
    const status = node(
      'span',
      '第 ' + page + ' / ' + pages + ' 页 · ' + total + ' 条' + (extra ? '（已加载）' : ''),
      'page-count'
    );
    status.setAttribute('aria-live', 'polite');
    prev.disabled = page <= 1;
    next.disabled = page >= pages && !extra;
    area.className = 'campus-pager';
    area.setAttribute('role', 'group');
    area.setAttribute('aria-label', name + '分页');
    area.append(size, status, prev, next);
    size.onchange = () => go(1, +size.value);
    async function go(p, n) {
      const before =
        name === '邮件'
          ? $('mailPanel')
          : name === '群发消息'
            ? document.querySelector('.broadcast-head')
            : name === '待办'
              ? $('portalTasks')
              : area.closest('article');
      const move = before?.getBoundingClientRect().top < -90;
      size.disabled = prev.disabled = next.disabled = true;
      status.textContent = '读取中…';
      try {
        await load(p, n);
        if (move && before) before.scrollIntoView({ block: 'start' });
      } catch (e) {
        showToast(e.message);
      } finally {
        if (area.contains(status)) {
          status.textContent = '第 ' + page + ' / ' + pages + ' 页 · ' + total + ' 条';
          size.value = String(limit);
          size.disabled = false;
          prev.disabled = page <= 1;
          next.disabled = page >= pages && !extra;
        }
      }
    }
  }
  let pagingNews = false;
  function newsPage(rows) {
    const includesPortal =
      (!noticeSource || noticeSource === '校内通知') && ['all', 'subscribed'].includes(origin.value);
    const unsearched = includesPortal && !term.value && !department.value && !since.value && !until.value;
    const remoteTotal = state.brief.portalNoticeTotal || 0;
    const left = includesPortal ? Math.max(0, remoteTotal - portalPage * 5) : 0;
    const count = rows.length + (unsearched ? left : 0);
    noticePage = Math.min(noticePage, Math.ceil(rows.length / newsLimit) || 1);
    pager(
      $('newsPager'),
      '通知',
      noticePage,
      newsLimit,
      count,
      async (target, n) => {
        if (busy || pagingNews) throw Error('请等待当前操作完成');
        const b = state.brief;
        pagingNews = true;
        try {
          const filter = [noticeSource, origin.value, term.value, department.value, since.value, until.value].join(
            '|'
          );
          let batches = 0;
          while (includesPortal && portalPage * 5 < b.portalNoticeTotal && batches < 4) {
            const visible = currentNotices();
            const last = state.notices.filter((x) => !x.source && !x.isTop).at(-1);
            if (
              visible.length >= target * n &&
              (!last || String(last.publishTime) <= String(visible[target * n - 1].publishTime))
            )
              break;
            const r = await get('notices', { page: portalPage + 1 });
            if (b !== state.brief) return;
            b.portalNoticeTotal = r.notices.length ? r.total : portalPage * 5;
            ++portalPage;
            ++batches;
            await joinNews(r.notices);
            if (
              filter !==
              [noticeSource, origin.value, term.value, department.value, since.value, until.value].join('|')
            )
              return;
          }
          newsLimit = n;
          noticePage = target;
          renderNoticePanels();
          if (noticePage < target) showToast('本批未找到更多匹配通知');
        } finally {
          pagingNews = false;
        }
      },
      !unsearched && left > 0
    );
    return rows.slice((noticePage - 1) * newsLimit, noticePage * newsLimit);
  }
  let inboxGeneration = 0,
    taskGeneration = 0;
  function resetInbox(fresh = false) {
    if (fresh) {
      ++inboxGeneration;
      ++taskGeneration;
      inboxPage = taskPage = 1;
      messageLimit = taskLimit = 6;
    } else if (inboxPage !== 1) {
      loadInboxPage(1, messageLimit).catch((e) => showToast(e.message));
    }
  }
  async function loadInboxPage(page, limit) {
    if (busy || pendingMessageReads.size) throw Error('请等待当前操作完成');
    const stamp = ++inboxGeneration,
      b = state.brief.inbox;
    const data = await get('inbox', { page, limit });
    if (stamp !== inboxGeneration || b !== state.brief.inbox || pendingMessageReads.size) return;
    const last = Math.max(
      1,
      Math.ceil((state.filter === 'unread' ? data.unreadMessages : data.messageTotal) / limit)
    );
    if (page > last) return loadInboxPage(last, limit);
    Object.assign(b, {
      messages: data.messages,
      unreadPreview: data.unreadPreview,
      messageTotal: data.messageTotal,
      unreadMessages: data.unreadMessages,
    });
    inboxPage = page;
    messageLimit = limit;
    renderInboxView();
    renderKpis();
  }
  function refillUnread() {
    ++inboxGeneration;
    const b = state.brief.inbox;
    if (state.filter === 'unread' && b && ((b.unreadPreview?.length ?? 0) < b.unreadMessages || inboxPage > 1)) {
      const target = Math.min(inboxPage, Math.ceil(b.unreadMessages / messageLimit) || 1);
      loadInboxPage(target, messageLimit).catch(() => showToast('请刷新以更新未读分页'));
    }
  }
  function messagePage(rows, unread) {
    const b = state.brief.inbox;
    const count = (unread ? b?.unreadMessages : b?.messageTotal) ?? rows.length;
    if (!count && inboxPage > 1) inboxPage = 1;
    pager($('messagePager'), '群发消息', inboxPage, messageLimit, count, loadInboxPage);
    return rows.slice(0, messageLimit);
  }
  function inboxTools() {
    const inbox = state.brief.inbox,
      area = $('portalTasks');
    area.replaceChildren();
    pager($('taskPager'), '待办', taskPage, taskLimit, inbox?.todoCount || 0, async (page, limit) => {
      const stamp = ++taskGeneration;
      const r = await get('inbox', { page, limit });
      if (stamp !== taskGeneration || inbox !== state.brief.inbox) return;
      taskPage = page;
      taskLimit = limit;
      inbox.todos = r.todos;
      inbox.todoCount = r.todoCount;
      inboxTools();
      renderInboxView();
    });
    if (!inbox?.todoCount) return;
    area.append(node('h3', '云中成电待办 · ' + inbox.todoCount));
    for (const task of (inbox.todos || []).slice(0, taskLimit)) {
      area.append(
        el('details', { className: 'desk-box' }, [
          node('summary', task.title || '校园待办'),
          help([task.status, task.time].filter(Boolean).join(' · ') || '暂无状态信息'),
          el('a', {
            href: 'https://eportal.uestc.edu.cn/new/index.html?browser=no',
            target: '_blank',
            rel: 'noopener noreferrer',
            text: '前往云中成电办理',
            className: 'link',
          }),
        ])
      );
    }
  }
  ${globalSearch}
`;
