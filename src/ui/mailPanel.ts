export const mailPanel = String.raw`
  const mailArea = $('mailPanel');
  let mailOwner = '',
    mailView = '',
    mailData = null,
    mailLimit = 6,
    mailPending = false,
    mailReader = '',
    mailExpiry;
  function clearMailbox() {
    clearTimeout(mailExpiry);
    mailData = null;
    mailView = '';
    mailReader = '';
  }
  function resetMailbox(key) {
    if (key !== mailOwner || state.health === 'expired' || state.health === 'signed-out') {
      if (mailView) mailRequest('disconnect').catch(() => {});
      clearMailbox();
      mailOwner = key;
    }
    if (mailData && state.brief.inbox) state.brief.inbox.unreadEmails = mailData.total;
    renderMail();
  }
  function closeMailReader() {
    mailReader = '';
  }
  function expireMailbox() {
    if (
      mailView ||
      mailArea.querySelector('input[type=password]')?.value ||
      ['expired', 'signed-out'].includes(state.health)
    ) {
      resetMailbox(mailOwner);
    }
  }
  async function refreshMailbox() {
    if (mailData && !mailPending && !mailReader) await listLetters(mailData.page, mailLimit);
  }
  async function mailRequest(action, payload = {}) {
    const view = mailView;
    const data = await apiPost('/api/mail/' + action, { view, ...payload });
    if (view !== mailView) throw Error('邮箱会话已切换');
    if (action !== 'disconnect') {
      clearTimeout(mailExpiry);
      mailExpiry = setTimeout(() => {
        if (view !== mailView) return;
        if (mailReader && noticeDialog.open) closeNotice();
        clearMailbox();
        renderMail('邮箱连接已超时，请重新连接。');
      }, 900000);
    }
    return data;
  }
  function showMailCount(total) {
    const b = state.brief;
    if (b.inbox) {
      b.inbox.unreadEmails = total;
      const a = b.alerts?.find((i) => i.category === 'inbox');
      if (a) a.detail = '未读邮件 ' + total + ' 封，大厅待办 ' + b.inbox.todoCount + ' 项';
      if (!total && !b.inbox.todoCount) b.alerts = (b.alerts || []).filter((i) => i.category !== 'inbox');
      renderHeaderAndAlerts();
      renderInboxView();
      renderKpis();
    }
  }
  async function listLetters(page, limit, connection) {
    if (mailPending) return;
    mailPending = true;
    const view = mailView;
    try {
      const data = await mailRequest(connection ? 'connect' : 'list', { page, limit, ...connection });
      mailData = data;
      mailLimit = limit;
      showMailCount(data.total);
      renderMail();
    } catch (e) {
      if (view === mailView) {
        clearMailbox();
        renderMail(e.message, true);
      }
    } finally {
      mailPending = false;
    }
  }
  function renderMail(message = '', expanded = false) {
    paintFeed();
    const total = mailData?.total ?? state.brief.inbox?.unreadEmails;
    const head = flex(node('h3', '未读邮件'), chip(total == null ? '学生邮箱' : total + ' 封', 'accent'));
    mailArea.replaceChildren(head);
    const tip = help(message);
    if (message) tip.setAttribute('role', 'status');
    const webmail = el('a', {
      href: 'https://edu.icoremail.net/',
      target: '_blank',
      rel: 'noopener noreferrer',
      text: '网页邮箱',
      className: 'link',
    });
    if (!mailData) {
      const form = box('mail-connect');
      const account = inp('text', '', { placeholder: '邮箱前缀', autocomplete: 'off', maxlength: 64 });
      if (/^[a-zA-Z0-9_.-]{1,64}$/.test(state.brief.principal || '')) account.value = state.brief.principal;
      const passwordField = inp('password', '', { placeholder: '客户端专用密码', autocomplete: 'off', maxlength: 256 });
      const submit = btn(
        '连接并查看',
        async () => {
          if (mailPending) return;
          if (!account.value.trim() || !passwordField.value) {
            tip.textContent = '请填写邮箱前缀和客户端专用密码。';
            return;
          }
          mailView = crypto.randomUUID();
          const { value: secret } = passwordField;
          const connection = { account: account.value.trim(), secret };
          passwordField.value = '';
          submit.disabled = true;
          tip.textContent = '正在连接学生邮箱…';
          await listLetters(1, mailLimit, connection);
        },
        'primary'
      );
      passwordField.onkeydown = (e) => {
        if (e.key === 'Enter') submit.click();
      };
      const toggle = btn(expanded ? '收起' : '连接学生邮箱', () => {
        form.hidden = !form.hidden;
        toggle.textContent = form.hidden ? '连接学生邮箱' : '收起';
        toggle.setAttribute('aria-expanded', String(!form.hidden));
        if (form.hidden) passwordField.value = '';
        else (account.value ? passwordField : account).focus();
      });
      form.hidden = !expanded;
      toggle.disabled = !mailOwner || ['expired', 'signed-out'].includes(state.health);
      toggle.setAttribute('aria-expanded', String(expanded));
      head.append(toggle, webmail);
      if (toggle.disabled) tip.textContent = '请先登录校园账号。';
      form.append(
        help('在网页邮箱中启用 IMAP 并生成客户端专用密码。仅本次连接使用，闲置 15 分钟后断开。'),
        flex(
          label('学生邮箱', flex(account, node('span', '@std.uestc.edu.cn'))),
          label('客户端专用密码', passwordField),
          submit
        )
      );
      mailArea.append(tip, form);
      return;
    }
    head.append(
      btn('刷新', () => listLetters(1, mailLimit)),
      btn('断开', () => {
        if (mailPending) return;
        mailRequest('disconnect').catch(() => {});
        clearMailbox();
        renderMail('已断开学生邮箱');
      }),
      webmail
    );
    mailArea.append(help('打开并显示正文后，会在学校邮箱同步已读。'));
    if (message) mailArea.append(tip);
    if (!mailData.items.length) mailArea.append(help('暂无未读邮件'));
    for (const item of mailData.items) {
      const button = el(
        'button',
        {
          type: 'button',
          className: 'row inbox-message email-row',
          'aria-haspopup': 'dialog',
          onclick: () => readLetter(item),
        },
        [
          el('span', { className: 'message-info' }, [
            node('span', item.subject, 'row-title'),
            node('span', [item.from, item.date].filter(Boolean).join(' · '), 'row-sub'),
          ]),
          icon('right'),
        ]
      );
      mailArea.append(button);
    }
    const nav = box('');
    mailArea.append(nav);
    pager(nav, '邮件', mailData.page, mailLimit, mailData.total, listLetters);
  }
  async function readLetter(item) {
    if (mailPending || busy) return;
    const id = item.uid,
      view = mailView;
    mailPending = true;
    mailReader = id;
    activeMessage = null;
    showReader(item.subject, [item.from, item.date].filter(Boolean).join(' · '), true);
    readerList(mailData.items,item,readLetter);
    const status = $('messageStatus');
    $('noticeBody').textContent = '正在读取正文…';
    const reading = () => view === mailView && mailReader === id && noticeDialog.open;
    let displayed = false;
    try {
      const data = await mailRequest('preview', { uid: id });
      if (!reading()) return;
      if (!data.text?.trim()) throw Error('邮件正文为空，未标为已读');
      $('noticeBody').textContent = data.text;
      messageDates(item.subject, data.text, item.date);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!reading()) return;
      if (document.hidden) {
        status.textContent = '页面不可见，未同步已读。请重新打开邮件。';
        return;
      }
      displayed = true;
      status.textContent = '正在同步学校邮箱已读状态…';
      const result = await mailRequest('seen', { uid: id });
      if (!result.marked) throw Error('邮箱未确认已读，请刷新核对');
      if (view !== mailView) return;
      if (reading()) status.textContent = '已同步至学校邮箱';
      mailData.items = mailData.items.filter((r) => r.uid !== id);
      mailData.total = Math.max(0, mailData.total - 1);
      showMailCount(mailData.total);
      renderMail();
      try {
        const refreshed = await mailRequest('list', { page: mailData.page, limit: mailLimit });
        mailData = refreshed;
        showMailCount(refreshed.total);
        renderMail();
      } catch {
        if (view === mailView) renderMail('已读已同步，列表刷新失败，请手动刷新。');
      }
    } catch (e) {
      if (!reading()) return;
      if (!displayed) $('noticeBody').textContent = e.message;
      status.textContent = displayed ? '未能确认学校邮箱已读状态，请刷新核对。' : '未同步已读';
    } finally {
      mailPending = false;
    }
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && state.brief) renderMail();
  });
  window.addEventListener('pagehide', () => {
    if (mailView)
      fetch('/api/mail/disconnect', {
        method: 'POST',
        headers: { 'X-Uestc-Ui': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ view: mailView }),
        keepalive: true,
      }).catch(() => {});
    clearMailbox();
  });
`;
