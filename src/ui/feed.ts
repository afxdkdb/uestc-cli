export const feed = String.raw`
  const feed = $('campusFeed'), feedArea = box('feed-list'), feedPageBar = flex();
  const feedFilter = select([['all','全部来源'],['notice','校园通知'],['broadcast','群发消息'],
    ['mail','学生邮箱'],['change','教务变更'],['later','稍后提醒']], 'all','消息来源');
  feedFilter.id = 'feedFilter';
  const feedSort = select([['time','最新优先'],['priority','重要优先'],['deadline','截止时间优先']], 'time','消息排序');
  feedSort.id = 'feedSort';
  const feedQuery = inp('search','',{placeholder:'搜索已加载的消息', 'aria-label':'搜索已加载的消息'});
  const feedCount = help('');
  const feedPane = box('feed-pane');
  const prompt = box('feed-empty', icon('mail'), node('strong','选择左侧消息阅读'),
    help('查看群发消息或邮件会同步已读。校园通知的已读状态仅保存在本机。'));
  feedPane.append(prompt);
  let feedPage = 1, feedSelection = '', feedOpening = false;
  const feedHome = document.createComment('reader');
  noticeDialog.before(feedHome);
  function showFeedReader() {
    if (!feedOpening || !matchMedia('(min-width: 920px)').matches) return false;
    prompt.hidden = true;
    feedPane.append(noticeDialog);
    noticeDialog.show();
    return true;
  }
  function leaveFeed() {
    if (noticeDialog.parentElement === feedPane) feedHome.after(noticeDialog);
    prompt.hidden = false;
    feedSelection = '';
    paintFeed();
  }
  function closeEmbedded() {
    if (noticeDialog.parentElement === feedPane) closeNotice();
  }
  function feedRows() {
    const rows = [], inbox = state.brief?.inbox;
    const seen = new Map();
    function add(item) {
      const alias = item.merge || item.key;
      const existing = seen.get(alias);
      if (existing) {
        existing.count++;
        existing.important ||= item.important;
        existing.sources.add(item.source);
        if (!existing.unread && item.unread) {
          existing.unread = true;
          existing.action = item.action;
        }
        return;
      }
      item.sources = new Set([item.source]);
      item.count = 1;
      item.snooze = prefs.snoozed?.find(s => s.key === item.key);
      item.important ||= /重要|紧急|务必|必读|截止|最后通知/.test(item.title);
      item.due = (item.dates || []).find(t => t.type === '截止' && t.date + t.from > nowDay + nowTime);
      item.time = Number.isFinite(item.stamp) ? item.stamp : Date.parse(String(item.date || '').replace(' ','T')) || 0;
      rows.push(item);
      seen.set(alias, item);
    }
    for (const n of state.notices) {
      const date = examDate(n.publishTime), title = n.title || '未命名通知';
      const merge = date && 'notice:' + date + ':' + title.replace(/\s+/g,'');
      add({key:'n:' + n.key, merge, source:n.source || '校内通知', group:'notice', title, date:n.publishTime,
        important:!!priority(n), unread:!readNotices.has(n.key), action: n.id ? () => openNotice(n) : null,
        detail: n.department || '', dates:indexed.get(n.key)?.dates || detectDates(title,n.publishTime)});
    }
    for (const [i,m] of [...(inbox?.messages || []), ...(inbox?.unreadPreview || [])].entries()) {
      const key = 'b:' + m.id;
      if (seen.has(key)) continue;
      const title = m.title || '群发消息';
      const dates = detectDates(title + ' ' + (m.detail?.parts || []).map(p=>p.text).join(' '),m.time);
      add({key, group:'broadcast', source:'群发消息', title, detail:m.sourceName, date:m.time, unread:!m.hasRead,
        dates, action:m.detail ? () => openInboxMessage(m,i) : null});
    }
    for (const item of mailData?.items || []) {
      add({key:'m:' + item.uid, group:'mail', source:'学生邮箱', title:item.subject || '无主题邮件', date:item.date,
        unread:true, detail:item.from, dates:detectDates(item.subject || '',item.date), action:() => readLetter(item)});
    }
    for (const item of prefs.activity || []) {
      add({key:'c:' + item.id, group:'change', source:item.kind, title:item.title, date:fmt(item.at),
        stamp:item.at, detail:item.note, important:true, action:() => {
          showReader(item.title, item.kind + ' · ' + fmt(item.at),false);
          $('readerLabel').textContent = '教务变更';
          $('readerList').hidden = true;
          $('noticeBody').textContent = item.note;
        }});
    }
    return rows;
  }
  function snooze(item) {
    const list = (prefs.snoozed || []).filter(x => x.key !== item.key && x.until > Date.now());
    if (item.snooze?.until > Date.now()) showToast('已取消稍后提醒');
    else {
      list.unshift({key:item.key,until:Date.now()+3600000,source:item.source});
      showToast('将在一小时后提醒，需保留页面。');
    }
    prefs.snoozed = list.slice(0,50);
    save();
    paintFeed();
  }
  function checkLater() {
    const due = (prefs.snoozed || []).filter(s=> !s.sent && s.until <= Date.now());
    if (!due.length) return;
    due.forEach(s => { s.sent = true; });
    const text = '有 ' + due.length + ' 条稍后提醒到期，请到消息中心查看。';
    showToast(text);
    if (prefs.reminders) alertOnce('later' + due[0].until, '消息提醒',text);
    save();
    paintFeed();
  }
  function selectFeed(item) {
    if (mailPending || (item.group === 'mail' && busy)) return showToast('正在更新，请稍后再打开');
    if (noticeDialog.open) closeNotice();
    feedSelection = item.key;
    feedOpening = true;
    try {
      if (item.action) item.action();
      else {
        showReader(item.title, item.date || '',false);
        $('readerList').hidden = true;
        $('noticeBody').textContent = item.detail || '该条目未提供正文。';
      }
    } finally { feedOpening = false; }
    paintFeed();
  }
  function paintFeed() {
    if (!state.brief || !feed.isConnected) return;
    const kind = feedFilter.value;
    const all = feedRows();
    const rows = all.filter(r => {
      if (!match([r.title,r.detail,r.source].join(' '),feedQuery.value)) return false;
      if (kind === 'later') return !!r.snooze;
      return (kind === 'all' || r.group === kind) && !(r.snooze?.until > Date.now());
    });
    const due = a => a.due ? a.due.date + a.due.from : 'z';
    rows.sort((a,b) => (feedSort.value === 'priority' ? +!!b.important - +!!a.important :
      feedSort.value === 'deadline' ? due(a).localeCompare(due(b)) : 0) || b.time-a.time);
    const pages = Math.max(1,Math.ceil(rows.length/6));
    feedPage = Math.min(pages,feedPage);
    feedArea.replaceChildren();
    for (const row of rows.slice((feedPage-1)*6,feedPage*6)) {
      const sub = [[...row.sources].join(' / '), row.date, row.count>1 ? '合并 ' + row.count + ' 条' : '',
        row.due ? '截止 ' + row.due.date + ' ' + row.due.from : '',
        row.snooze?.until > Date.now() ? fmt(row.snooze.until) + ' 提醒' : ''].filter(Boolean).join(' · ');
      const button = btn('', () => selectFeed(row), 'feed-open');
      if (row.key === feedSelection) button.setAttribute('aria-current','true');
      const label = node('strong',row.title);
      if (row.unread) label.prepend(el('i',{className:'notice-dot','aria-label':'未读'}));
      if (row.important) label.prepend(node('span','重要','feed-flag'));
      button.append(label,node('small',sub));
      const later = btn(row.snooze?.until > Date.now() ? '取消提醒' : '稍后提醒', () => snooze(row),'feed-later');
      later.title = '一小时后在本机提醒';
      feedArea.append(box('feed-row',button,later));
    }
    if (!rows.length) feedArea.append(help(kind === 'mail' && !mailData ? '连接下方的学生邮箱后显示未读邮件。' : '当前范围内没有消息。'));
    const prev = btn('上一页', () => { feedPage--; paintFeed(); });
    const next = btn('下一页', () => { feedPage++; paintFeed(); });
    prev.disabled = feedPage <= 1;
    next.disabled = feedPage >= pages;
    feedPageBar.replaceChildren(prev,node('small',feedPage+' / '+pages),next);
    feedPageBar.hidden = pages === 1;
    feedCount.textContent = '已加载 ' + rows.length + ' 条 · 每页 6 条。更多历史消息可在下方各来源中翻页。';
  }
  feedPane.id = 'feedReader';
  feed.append(flex(node('h2','消息中心'),feedQuery,feedFilter,feedSort,btn('变更时间线',()=>open('timeline'))),
    feedCount,box('feed-columns',box('feed-left',feedArea,feedPageBar),feedPane));
  feed.classList.add('desk-sensitive');
  for (const input of [feedFilter,feedQuery,feedSort]) input.oninput = () => {
    feedPage = 1;
    saveWorkspace();
    paintFeed();
  };
  function resetFeed() {
    feedPage = 1;
    feedQuery.value = '';
    feedSort.value = 'time';
    feedFilter.value = 'all';
    feedSelection = '';
    feedArea.replaceChildren();
  }
  function messageDates(title, body, date) {
    const bar = $('noticeActions');
    for (const t of detectDates(title + '\n' + body, date)) {
      bar.append(btn(t.type + ' ' + t.date + ' ' + t.from + (t.guess?' · 请核对':'') + ' 加入日程', () => {
        closeNotice();
        addNoticeTask({title}, t);
      }));
    }
  }
  window.addEventListener('keydown',e => { if (e.key === 'Escape') closeEmbedded(); });
  matchMedia('(min-width: 920px)').addEventListener('change',closeEmbedded);
`;
