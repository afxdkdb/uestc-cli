export const messageViews = `
  const noticeDialog = $('noticeDialog');
  const readingProgress = el('span',{className:'plus-progress','aria-hidden':'true'});
  $('noticeArticle').prepend(readingProgress);
  function updateReadingProgress() {
    const area=$('noticeArticle');
    const height=area.scrollHeight-area.clientHeight;
    readingProgress.hidden=height<=4;
    readingProgress.style.transform='scaleX('+Math.min(1,Math.max(0,area.scrollTop/Math.max(1,height)))+')';
  }
  $('noticeArticle').addEventListener('scroll',updateReadingProgress,{passive:true});
  new MutationObserver(updateReadingProgress).observe($('noticeBody'),{subtree:true,childList:true});
  window.addEventListener('resize',updateReadingProgress);
  let pendingNotice = null;

  let activeMessage = null;
  const pendingMessageReads = new Set();

  function focusMessage(index) {
    const rows = $('inboxMessagesList').querySelectorAll('button');
    const target = rows[Math.min(index, rows.length - 1)] || $('msgFilter').querySelector('[aria-pressed=true]');
    target?.focus({ preventScroll: true });
  }

  function closeNotice() {
    pendingNotice?.abort();
    pendingNotice = null;
    const embedded = noticeDialog.parentElement === $('feedReader');
    const readerFocused = noticeDialog.matches(':focus-within');
    noticeDialog.close();
    desk?.leaveFeed(readerFocused);
    if (activeMessage && !embedded && !$('campusInbox').hidden) focusMessage(activeMessage.index);
    activeMessage = null;
    desk?.closeMailReader();
    clear($('noticeBody'));
    $('messageOriginal').removeAttribute('href');
  }
  $('closeNotice').addEventListener('click', closeNotice);
  noticeDialog.addEventListener('cancel', closeNotice);

  function showReader(title, meta, inbox) {
    pendingNotice?.abort();
    noticeDialog.classList.toggle('message-reader', inbox);
    if (desk) $('noticeActions').replaceChildren();
    $('readerLabel').replaceChildren(icon(inbox ? 'mail' : 'speaker'), inbox ? '校园收件箱' : '校园通知');
    $('noticeTitle').textContent = title;
    $('noticeDate').textContent = meta;
    $('noticeBody').removeAttribute('aria-busy');
    $('messageOriginal').hidden = true;
    $('messageStatus').textContent = '';
    $('retryNotice').hidden = true;
    if (!noticeDialog.open && !desk?.showFeedReader()) noticeDialog.showModal();
    $('closeNotice').focus({ preventScroll: true });
    $('noticeArticle').scrollTop = 0;
  }

  function renderReaderBody(parts) {
    const content = document.createDocumentFragment();
    for (const part of parts) {
      content.append(isSafeCampusUrl(part.href)
        ? el('a', { href: part.href, target: '_blank', rel: 'noopener noreferrer', text: part.text })
        : document.createTextNode(part.text));
    }
    $('noticeBody').replaceChildren(content);
  }

  function noticeMeta(n, date = n.publishTime) {
    return [n.department || (n.source === '学工部' ? n.source : n.source && '教务处 · ' + n.source), date].filter(Boolean).join(' · ');
  }

  async function openNotice(n) {
    const body = $('noticeBody'), retry = $('retryNotice');
    body.textContent = '正在读取通知…';
    showReader(n.title, noticeMeta(n), false);
    desk?.noticeActions(n);
    desk?.noticeList(n);
    if (isSafeCampusUrl(n.originalUrl)) {
      $('messageOriginal').href = n.originalUrl;
      $('messageOriginal').hidden = false;
    }
    body.setAttribute('aria-busy', 'true');
    const request = new AbortController();
    pendingNotice = request;
    try {
      const detail = await apiGet('/api/notice/detail?id=' + encodeURIComponent(n.id), request.signal);
      if (request.signal.aborted || !noticeDialog.open) return;
      if (detail?.id !== n.id || !detail.parts?.length) throw Error('未能读取对应的通知正文');
      $('noticeTitle').textContent = detail.title || n.title;
      $('noticeDate').textContent = noticeMeta(n, detail.publishTime || n.publishTime);
      renderReaderBody(detail.parts);
      desk?.captureNotice(n, detail.parts, true);
      markNoticesRead([n], false);
    } catch (error) {
      if (request.signal.aborted || !noticeDialog.open) return;
      body.textContent = error instanceof TypeError ? '无法连接控制台，请检查本机服务后重试。' : '读取失败。' + error.message;
      retry.onclick = () => openNotice(n);
      retry.hidden = false;
    } finally {
      if (pendingNotice === request) {
        pendingNotice = null;
        body.removeAttribute('aria-busy');
      }
    }
  }

  function renderNotices(box, notices, brief) {
    clear(box);
    if (!notices.length) {
      const missing = state.brief.jwcUnavailable?.includes(noticeSource);
      return empty(box, 'speaker', missing ? '请稍后刷新数据重试' : '暂无' + (noticeSource || '校园通知'), '', 'green');
    }
    for (const n of notices) {
      const title = named('span', 'row-title', n.title);
      noticeRows.set(title, n.key);
      if (desk?.flagged(n, 'saved')) title.prepend(chip('收藏', 'ok'));
      if (n.isTop || desk?.flagged(n, 'pinned')) title.prepend(chip('置顶', 'accent'));
      if (n.source && !noticeSource) title.prepend(chip(n.source.replace(/公告$/, ''), n.source === '学生事务公告' ? 'ok' : 'accent'));
      const canOpen = !state.isStatic && /^(?:[1-9][0-9]{0,19}|xgb:[0-9a-f]{32}|jwc:[1-9][0-9]{3}:[1-9][0-9]{0,11})$/.test(n.id);
      const date = String(n.publishTime || '');
      const dt = brief ? date.match(/^\\d{4}[-/.](\\d{1,2}[-/.]\\d{1,2})/)?.[1] : null;
      box.append(
        el(canOpen ? 'button' : 'div', {
          className: 'row notice',
          ...(canOpen ? { type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': 'noticeDialog', onclick: () => openNotice(n) }
            : { title: state.isStatic ? '请在在线控制台查看正文' : '缺少有效的通知编号' }),
        }, [
          title,
          el('span', { className: 'meta', title: date }, [dt || date, canOpen ? icon('right') : null]),
        ])
      );
    }
  }

  function renderTodayView() {
    const b = state.brief;
    renderClassList($('todayClassesList'), b.todayClasses, '今天');
    renderClassList($('tomorrowClassesList'), b.tomorrowClasses, '明天');
    updateClassDay();
    renderExamsList($('todayExamsList'), b.upcomingExams);
    updateBusPanel();
    renderNoticePanels();
  }

  function renderNoticePanels() {
    const hasJwc = state.notices.some(n => n.source);
    const unavailable = state.brief.jwcUnavailable || [];
    if (!hasJwc && !progressive) noticeSource = '';
    for (const bar of document.querySelectorAll('.notice-filters')) {
      bar.hidden = !hasJwc;
      for (const button of bar.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.noticeSource === noticeSource));
      }
    }
    for (const warning of document.querySelectorAll('.notice-warning')) {
      warning.hidden = !unavailable.length;
      warning.textContent = unavailable.length ? '教务处' + unavailable.join('、') + '暂时无法加载' : '';
    }
    const notices = currentNotices();
    renderNotices($('todayNoticesList'), notices.slice(0, 5), true);
    renderNotices($('inboxNoticesList'), desk ? desk.newsPage(notices) : notices, false);
    updateNoticeStatus();
  }

  for (const button of document.querySelectorAll('[data-notice-source]')) {
    button.addEventListener('click', () => {
      desk?.clearSource();
      noticeSource = button.dataset.noticeSource;
      renderNoticePanels();
    });
  }

  async function openInboxMessage(message, index) {
    const { id, detail } = message;
    const inbox = state.brief.inbox;
    if (state.isStatic || !detail) return;
    activeMessage = { id, index };
    const hasOriginal = isSafeCampusUrl(detail.originalUrl);
    const hasBody = detail.parts.length > 0;
    showReader(detail.title || message.title, [message.sourceName, message.time].filter(Boolean).join(' · '), true);
    const all = inbox.messages || [];
    const rows = state.filter === 'unread' ? inbox.unreadPreview ?? all.filter(m => !m.hasRead) : all;
    desk?.readerList(rows, message, (item, i) => item.detail && openInboxMessage(item, i));
    if (hasBody) {
      renderReaderBody(detail.parts);
      desk?.messageDates(message.title, $('noticeBody').textContent, message.time);
    }
    else $('noticeBody').textContent = hasOriginal ? '请打开原文查看详情。' : '这条消息未附带正文。';
    if (hasOriginal) {
      const link = $('messageOriginal');
      link.href = detail.originalUrl;
      link.hidden = false;
    }
    if (message.hasRead || (!hasBody && !hasOriginal) || !/^[1-9][0-9]{0,19}$/.test(id)) return;
    const status = $('messageStatus');
    if (busy) {
      status.textContent = '数据更新中，已读状态未同步，请稍后重新打开。';
      return;
    }
    status.textContent = '正在同步已读状态…';
    if (pendingMessageReads.has(id)) return;
    pendingMessageReads.add(id);
    let confirmed = false;
    updateControls();
    try {
      const result = await apiPost('/api/inbox/read?id=' + encodeURIComponent(id));
      if (result?.marked !== true) throw Error('未确认已读状态');
      if (inbox !== state.brief.inbox) return;
      for (const item of inbox.messages) {
        if (item.id === id) item.hasRead = true;
      }
      message.hasRead = true;
      if (inbox.unreadPreview) inbox.unreadPreview = inbox.unreadPreview.filter(m => m.id !== id);
      confirmed = true;
      inbox.unreadMessages = Math.max(0, inbox.unreadMessages - 1);
      if (activeMessage?.id === id) status.textContent = '';
      renderInboxView();
      renderKpis();
    } catch {
      const warning = '已读状态未确认，请刷新后核对。';
      if (activeMessage?.id === id) status.textContent = warning;
      else if (!noticeDialog.open) showToast(warning);
    } finally {
      pendingMessageReads.delete(id);
      updateControls();
      if (confirmed && !pendingMessageReads.size) desk?.refillUnread();
    }
  }

  function renderInboxView() {
    desk?.paintFeed();
    const inbox = state.brief?.inbox,
      box = $('inboxMessagesList');
    const unread = state.filter === 'unread';
    const all = inbox?.messages || [];
    const rows = unread ? (inbox?.unreadPreview ?? all.filter(m => !m.hasRead)) : all;
    const messages = desk ? desk.messagePage(rows, unread) : rows;
    $('inboxScope').hidden = state.isStatic || !inbox?.unreadMessages;
    readInbox.title = state.isStatic ? '离线快照无法修改群发消息'
      : !inbox ? '暂未获取校园消息'
      : inbox.unreadMessages ? '在融合门户将全部群发消息标为已读，不影响邮件和待办' : '没有未读群发消息';
    $('inboxSummaryMeta').textContent = inbox
      ? '未读邮件 ' + inbox.unreadEmails + ' · 待办 ' + inbox.todoCount + ' · 群发 ' + inbox.messageTotal +
        '（未读 ' + inbox.unreadMessages + '）'
      : '';
    const focused = Array.from(box.querySelectorAll('button')).indexOf(document.activeElement);
    clear(box);
    if (!messages.length) {
      const older = unread && inbox?.unreadMessages > 0;
      const label = !inbox ? '暂未获取校园消息' : !unread ? '暂无群发消息'
        : older ? '还有 ' + inbox.unreadMessages + ' 条未读群发消息' : '没有未读群发消息';
      empty(box, 'mail', label, '', 'green');
      if (older && !state.isStatic) {
        box.append(el('button', { className: 'link', type: 'button', text: '刷新未读列表', onclick: () => refresh('refresh') }));
      }
    }
    messages.forEach((m, index) => {
      const canOpen = !state.isStatic && !!m.detail;
      box.append(
        el(canOpen ? 'button' : 'div', {
          className: 'row inbox-message',
          ...(canOpen ? { type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': 'noticeDialog',
            onclick: () => openInboxMessage(m, index) } : {}),
        }, [
          el('span', { className: 'message-info' }, [
            named('span', 'row-title', m.title),
            named('span', 'row-sub', [m.sourceName || '校园通知', m.time].filter(Boolean).join(' · ')),
          ]),
          chip(m.hasRead ? '已读' : '未读', m.hasRead ? '' : 'accent'),
          canOpen ? icon('right') : null,
        ])
      );
    });
    if (focused !== -1) focusMessage(focused);
  }

  // Measure the controls above the table in page coordinates, independent of scroll and animations.
`;
