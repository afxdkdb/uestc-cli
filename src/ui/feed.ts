export const feed = String.raw`
  const feed = $('campusFeed'), feedArea = box('feed-list'), feedPageBar = box('feed-pages');
  const feedFilter = select([['all','全部来源'],['unread','未读消息'],['notice','校园通知'],['broadcast','群发消息'],
    ['mail','学生邮箱'],['change','教务变更'],['later','稍后提醒'],['stars','星标'],['archive','已归档'],['keywords','关键词订阅']], 'all','消息来源');
  feedFilter.id = 'feedFilter';
  const feedSort = select([['time','最新优先'],['priority','重要优先'],['deadline','截止时间优先']], 'time','消息排序');
  feedSort.id = 'feedSort';
  const feedQuery = inp('search','',{placeholder:'搜索已加载的消息', 'aria-label':'搜索已加载的消息'});
  const feedCount = node('span','','feed-count');
  feedCount.setAttribute('role','status');
  const feedPane = box('feed-pane');
  const prompt = box('feed-digest');
  feedPane.append(prompt);

  // Keep each source mounted so switching channels preserves its filters and page.
  const channels = [
    ['campusFeed','消息汇总','layers'],['campusInbox','校园收件箱','mail'],['allNotices','校内通知','speaker'],
    ['feedGraduate','研究生院','cap'],['feedLectures','学术讲座','book'],['feedPopular','七日热文','bolt']
  ];
  const channelBar = el('nav',{className:'switch feed-channels','aria-label':'消息分区'});
  for (const [id,title,glyph] of channels) {
    const tab = btn(title,()=>showFeedChannel(id));
    tab.prepend(icon(glyph));
    tab.setAttribute('aria-controls',id);
    channelBar.append(tab);
    $(id).classList.add('feed-channel');
    $(id).setAttribute('aria-label',title);
  }
  const privateFeed = box('feed-private',icon('privacy'),node('strong','消息汇总已隐藏'),
    node('span','退出隐私模式后可继续阅读。'));
  feed.before(channelBar,privateFeed);
  function showFeedChannel(id) {
    const target = $(id)?.closest('.feed-channel');
    if (!target) return;
    if (target !== feed) closeEmbedded();
    privateFeed.hidden = target !== feed;
    for (const tab of channelBar.querySelectorAll('button')) {
      const panel = $(tab.getAttribute('aria-controls'));
      panel.hidden = panel !== target;
      tab.setAttribute('aria-pressed',String(panel === target));
    }
    requestAnimationFrame(syncAllLeafGroups);
  }
  showFeedChannel('campusFeed');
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
  function leaveFeed(restoreFocus) {
    const selected = feedSelection;
    if (noticeDialog.parentElement === feedPane) feedHome.after(noticeDialog);
    prompt.hidden = false;
    feedSelection = '';
    const current = selected && restoreFocus ? feedArea.querySelector('.feed-open[aria-current]') : null;
    const index = current ? [...feedArea.querySelectorAll('.feed-open')].indexOf(current) : 0;
    paintFeed();
    if (selected && restoreFocus) {
      const rows = feedArea.querySelectorAll('.feed-open');
      (rows[index] || rows[rows.length - 1] || feedQuery).focus({preventScroll:true});
    }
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
      showToast(prefs.background && state.hasTray?'一小时后由托盘提醒。':'将在一小时后提醒，需保留页面。');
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
  function filterFeed(kind, clearQuery = false) {
    if (clearQuery) feedQuery.value = '';
    feedFilter.value = kind;
    feedFilter.dispatchEvent(new Event('input'));
  }
  const quickFilters = [
    ['unread','未读','mail'],['stars','星标','star'],['later','稍后提醒','bell'],['archive','已归档','archive']
  ].map(([key,title,glyph]) => {
    const count = node('b','');
    const button = btn(title,()=>filterFeed(feedFilter.value === key ? 'all' : key),'feed-quick');
    button.prepend(icon(glyph));
    button.append(count);
    button.dataset.feedScope = key;
    return {key,button,count};
  });
  const feedSourceOf = row => [...row.sources].join(' / ');
  function feedBadge(row) {
    const tone = row.group === 'notice' ? (row.source === '学生事务公告' ? 'student' :
      row.source === '教师事务公告' ? 'teacher' : 'notice') : row.group;
    return node('span',feedSourceOf(row),'feed-badge is-' + tone);
  }
  // Use loaded titles only. Fetching the first message here would mark it read.
  function paintDigest(rows) {
    const unread = rows.filter(r => r.unread);
    const art = $('art-mail').content.firstElementChild.cloneNode(true);
    const title = node('h3','');
    if (unread.length) title.append(node('b',String(unread.length)),' 条未读消息');
    else title.textContent = '没有未读消息';
    const headline = box('feed-summary',box('',node('span','当前列表','feed-caption'),title,
      node('p','共 ' + rows.length + ' 条 · ' + rows.filter(r=>r.important).length + ' 条重要消息')),art);
    const highlights = [...rows].sort((a,b) => +!!b.important - +!!a.important ||
      +!!b.unread - +!!a.unread).slice(0,3);
    const top = box('feed-highlights');
    top.append(box('feed-subtitle',icon('sparkle'),node('h3','优先关注')));
    for (const row of highlights) {
      const read = btn('',()=>selectFeed(row),'feed-highlight');
      read.append(box('feed-meta',feedBadge(row),node('small',row.date || ''),row.unread ?
        el('i',{className:'notice-dot',role:'img','aria-label':'未读'}) : null),
        node('strong',row.title),icon('right'));
      top.append(read);
    }
    const tip = box('feed-tip',icon('info'),node('span',mobileNote.textContent));
    prompt.replaceChildren(headline,top,tip);
  }
  function paintFeed() {
    if (!state.brief || !feed.isConnected) return;
    const kind = feedFilter.value;
    const matches = feedRows().filter(r => match([r.title,r.detail,feedSourceOf(r)].join(' '),feedQuery.value));
    const marked = (field,r) => !!prefs[field]?.includes(r.key);
    const words = keywords().map(w => w.toLowerCase());
    const now = Date.now();
    function includesRow(r, filter) {
      if (filter === 'archive') return marked('feedArchived',r);
      if (filter === 'stars') return marked('feedStars',r);
      if (marked('feedArchived',r)) return false;
      if (filter === 'keywords') return words.some(word=>r.title.toLowerCase().includes(word));
      if (filter === 'later') return !!r.snooze;
      if (r.snooze?.until > now) return false;
      return filter === 'unread' ? !!r.unread : filter === 'all' || r.group === filter;
    }
    for (const {key,button,count} of quickFilters) {
      count.textContent = String(matches.filter(r=>includesRow(r,key)).length);
      button.setAttribute('aria-pressed',String(kind === key));
    }
    const rows = matches.filter(r => includesRow(r,kind));
    const due = a => a.due ? a.due.date + a.due.from : 'z';
    rows.sort((a,b) => (feedSort.value === 'priority' ? +!!b.important - +!!a.important :
      feedSort.value === 'deadline' ? due(a).localeCompare(due(b)) : 0) || b.time-a.time);
    const pages = Math.max(1,Math.ceil(rows.length/6));
    feedPage = Math.min(pages,feedPage);
    feedArea.replaceChildren();
    const picked=new Set();
    const update=(field,keys,remove=false)=>{
      const old = new Set(prefs[field] || []);
      for (const key of keys) if (remove) old.delete(key); else old.add(key);
      prefs[field]=[...old].slice(-500);
      save();paintFeed();
    };
    const pageItems = rows.slice((feedPage-1)*6,feedPage*6);
    const selectAll = inp('checkbox','',{'aria-label':'选择本页消息'});
    const starPage = btn('批量星标',()=>update('feedStars',picked));
    const archivePage = btn(kind==='archive'?'取消归档':'批量归档',()=>update('feedArchived',picked,kind==='archive'));
    const batch = box('feed-batch',starPage,archivePage);
    batch.hidden = true;
    function syncChecked() {
      selectAll.checked = picked.size === pageItems.length;
      selectAll.indeterminate = picked.size > 0 && !selectAll.checked;
      batch.hidden = !picked.size;
      feedCount.textContent = picked.size ? '已选 ' + picked.size + ' 条' : '共 ' + rows.length + ' 条';
    }
    if (pageItems.length) feedArea.append(box('feed-organize',el('label',{},[selectAll,'本页']),feedCount,batch));
    syncChecked();
    selectAll.onchange = () => {
      const checked = selectAll.checked;
      for (const c of feedArea.querySelectorAll('.feed-check')) {
        c.checked = checked;
        c.onchange();
      }
    };
    for (const row of pageItems) {
      const button = btn('', () => selectFeed(row), 'feed-open');
      button.title = row.title;
      button.setAttribute('aria-controls','noticeDialog');
      const meta = box('feed-meta', feedBadge(row),
        row.important ? node('span','重要','feed-flag') : null,
        row.count > 1 ? node('small','合并 ' + row.count + ' 条') : null);
      const title = node('strong',row.title);
      if (row.unread) title.prepend(el('i',{className:'notice-dot',role:'img','aria-label':'未读'}));
      const laterOn = row.snooze?.until > now;
      const stamps = [row.date, row.due ? '截止 ' + row.due.date + ' ' + row.due.from : '',
        laterOn ? fmt(row.snooze.until) + ' 提醒' : ''].filter(Boolean);
      button.append(meta,title,node('small',stamps.join(' · ')));
      const check = inp('checkbox','',{'aria-label':'选择 '+row.title,class:'feed-check'});
      check.onchange = () => {
        if (check.checked) picked.add(row.key);
        else picked.delete(row.key);
        syncChecked();
      };
      function action(glyph, name, active, click) {
        const control = btn('',() => {
          const keyboard = control.matches(':focus-visible');
          const index = pageItems.indexOf(row);
          click();
          const replacement = feedArea.querySelectorAll('.feed-' + glyph)[index];
          if (keyboard) (replacement || feedQuery).focus({preventScroll:true});
          if (glyph === 'star' && !active && !reducedMotion() && replacement?.getAttribute('aria-pressed') === 'true') {
            replacement.querySelector('.ic')?.animate?.(
              [{transform:'scale(.65)'},{transform:'scale(1.36) rotate(-12deg)'},{transform:'none'}],
              {duration:320,easing:'ease-out'});
          }
        },'feed-action feed-' + glyph);
        control.append(icon(glyph));
        control.title = name;
        control.setAttribute('aria-label',name + ' · ' + row.title);
        control.setAttribute('aria-pressed',String(active));
        return control;
      }
      const starred = marked('feedStars',row), archived = marked('feedArchived',row);
      const star = action('star', starred ? '取消星标' : '星标',starred,()=>update('feedStars',[row.key],starred));
      const hide = action('archive', archived ? '取消归档' : '归档',archived,()=>update('feedArchived',[row.key],archived));
      const later = action('bell', laterOn ? '取消提醒' : '一小时后提醒',laterOn,()=>snooze(row));
      later.classList.add('feed-later');
      const item = box('feed-row',check,button,box('feed-actions',star,later,hide));
      if (row.key === feedSelection) {
        button.setAttribute('aria-current','true');
        item.classList.add('is-reading');
      }
      feedArea.append(item);
    }
    if (!rows.length) {
      const connect = kind === 'mail' && !mailData;
      const empty = box('feed-nothing',icon(connect ? 'mail' : 'search'),
        node('strong',connect ? '连接学生邮箱后查看未读邮件' : '当前范围内没有消息'));
      if (connect) empty.append(btn('前往校园收件箱',()=>showFeedChannel('campusInbox')));
      else if (kind !== 'all' || feedQuery.value) empty.append(btn('查看全部消息',()=>filterFeed('all',true)));
      feedArea.append(empty);
    }
    const changePage = step => {
      closeEmbedded();
      feedPage += step;
      paintFeed();
      feedArea.scrollTop = 0;
      if (feedArea.getBoundingClientRect().top < 0) feed.scrollIntoView({block:'start'});
    };
    const prev = btn('上一页',()=>changePage(-1));
    const next = btn('下一页',()=>changePage(1));
    prev.prepend(icon('left'));
    next.append(icon('right'));
    prev.disabled = feedPage <= 1;
    next.disabled = feedPage >= pages;
    feedPageBar.replaceChildren(prev,node('small',feedPage+' / '+pages),next);
    feedPageBar.hidden = pages === 1;
    feed.classList.toggle('feed-empty',!rows.length && !prompt.hidden);
    feed.classList.toggle('feed-short',rows.length > 0 && rows.length <= 3 && !prompt.hidden);
    if (!prompt.hidden && rows.length) paintDigest(rows);
    else prompt.replaceChildren();
  }
  feedPane.id = 'feedReader';
  const feedWords = inp('text','',{placeholder:'例如 奖学金 竞赛',maxlength:160,'aria-label':'订阅关键词'});
  const subscription = box('feed-subscription',
    flex(feedWords,btn('保存订阅',()=>{
      prefs.words=feedWords.value.trim();
      save();
      toggleSubscription(false);
      filterFeed(prefs.words ? 'keywords' : 'all');
    },'primary')),help('多个关键词用空格分隔。订阅同时用于消息筛选和校园通知提醒。'));
  subscription.id = 'feedSubscriptions';
  const subscribe = btn('关键词订阅',()=>toggleSubscription(subscription.hidden));
  subscribe.prepend(icon('bell'));
  subscribe.setAttribute('aria-controls',subscription.id);
  function toggleSubscription(on) {
    subscription.hidden = !on;
    subscribe.setAttribute('aria-expanded',String(on));
    if (on) {
      feedWords.value = prefs.words || '';
      feedWords.focus();
    }
  }
  toggleSubscription(false);
  const changes = btn('变更时间线',()=>open('timeline'));
  changes.prepend(icon('history'));
  const search = box('feed-search',icon('search'),feedQuery);
  const head = box('feed-toolbar',search,feedFilter,feedSort,subscribe,changes);
  const feedShortcuts = box('feed-shortcuts',...quickFilters.map(f=>f.button));
  const mobileNote = node('p','打开群发消息或邮件会同步已读，校园通知仅在本机标记。','feed-mobile-note');
  feed.append(head,subscription,feedShortcuts,mobileNote,
    box('feed-columns',box('feed-left',feedArea,feedPageBar),feedPane));
  feed.classList.add('desk-sensitive');
  for (const input of [feedFilter,feedQuery,feedSort]) input.oninput = () => {
    closeEmbedded();
    feedPage = 1;
    feedArea.scrollTop = 0;
    saveWorkspace();
    paintFeed();
  };
  function resetFeed() {
    feedPage = 1;
    feedQuery.value = '';
    feedWords.value = '';
    toggleSubscription(false);
    feedSort.value = 'time';
    feedFilter.value = 'all';
    feedSelection = '';
    feedArea.replaceChildren();
    feedPageBar.replaceChildren();
    prompt.replaceChildren();
    showFeedChannel('campusFeed');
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
