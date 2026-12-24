export const assistantView = String.raw`
  function campusAssistant() {
    const root = box('campus-helper');
    const bubble = btn('校园问答', toggle, 'helper-bubble');
    bubble.prepend(icon('search'));
    bubble.setAttribute('aria-controls', 'campusAssistant');
    bubble.setAttribute('aria-expanded', 'false');
    const panel = el('section', {
      id: 'campusAssistant',
      className: 'helper-body',
      'aria-label': '校园问答',
      hidden: true,
    });
    const status = node('span', '本地问答', 'helper-mode');
    const grip = box('helper-title', node('strong', '校园问答'), status);
    const heading = box(
      'helper-line',
      grip,
      btn('设置', () => {
        settings.hidden = !settings.hidden;
        if (settings.hidden) key.value = '';
      }),
      btn('收起', toggle)
    );
    const key = inp('password', '', {
      autocomplete: 'off',
      spellcheck: 'false',
      autocapitalize: 'none',
      placeholder: 'DeepSeek API 密钥',
      'aria-label': 'DeepSeek API 密钥',
      maxlength: 240,
    });
    const use = inp('checkbox', '', {}),
      model = select(
        [
          ['deepseek-flash', 'DeepSeek Flash'],
          ['deepseek-v4-pro', 'DeepSeek V4 Pro'],
        ],
        'deepseek-flash',
        'DeepSeek 模型'
      );
    const analyze = inp('checkbox', '', {});
    analyze.checked = true;
    const scope = select(
      [
        ['auto', '自动匹配'],
        ['overview', '校园概览'],
        ['profile', '个人资料（仅本机）'],
        ['grades', '成绩与绩点'],
        ['courses', '我的课表'],
        ['exams', '考试'],
        ['tasks', '日程与待办'],
        ['plan', '培养方案'],
        ['inbox', '消息中心'],
        ['spending', '消费'],
        ['card', '一卡通'],
        ['power', '宿舍用电'],
        ['bus', '校车'],
        ['library', '图书馆'],
        ['online', '网络课程'],
        ['fees', '学费'],
        ['flows', '办事进度'],
        ['elect-log', '选课记录'],
        ['restudy', '重修申请'],
        ['eval', '评教'],
        ['textbooks', '教材'],
      ],
      'auto',
      '问答数据范围'
    );
    let reading;
    const note = help('请勿在问答中输入密钥或口令。');
    const checkBalance = btn('查询余额', queryBalance);
    const balanceInfo = el('div', { className: 'helper-balance', role: 'status', 'aria-live': 'polite' });
    const settings = box(
      'helper-config',
      note,
      key,
      flex(label('启用 DeepSeek', use), model),
      label('向 DeepSeek 发送与问题相关的校园摘要', analyze),
      flex(
        btn('保存设置', () => configure('set'), 'primary'),
        checkBalance,
        btn('清除密钥', () => configure('forget'))
      ),
      balanceInfo,
      flex(
        el('a', {
          href: 'https://platform.deepseek.com/api_keys',
          target: '_blank',
          rel: 'noopener noreferrer',
          text: '获取密钥',
        })
      )
    );
    settings.hidden = true;
    const messages = el('div', { className: 'helper-messages', role: 'log', 'aria-live': 'polite' });
    const question = el('textarea', {
      rows: 2,
      maxlength: 1200,
      placeholder: '输入问题，Enter 发送',
      'aria-label': '向校园助手提问',
    });
    const send = btn('发送', ask, 'primary');
    const quick = flex(
      ...['下一节课', '近期考试', '班车', '待办', '我的成绩'].map((q) =>
        btn(q, () => {
          question.value = q;
          ask(true);
        })
      )
    );
    const clear = btn('清空', () => reset(false));
    panel.append(
      heading,
      settings,
      messages,
      quick,
      box('helper-line', question, send),
      flex(
        scope,
        clear,
        btn('恢复位置', () => position(null))
      )
    );
    root.append(bubble, panel);
    const creditDialog = el('dialog', {
      id: 'assistantCredit',
      role: 'alertdialog',
      'aria-labelledby': 'assistantCreditTitle',
      'aria-describedby': 'assistantCreditNote',
    });
    function dismissCredit(showSettings) {
      creditDialog.close();
      if (panel.hidden) toggle();
      settings.hidden = !showSettings;
      if (showSettings) key.focus();
      else question.focus();
    }
    const resume = btn('继续本地问答', () => dismissCredit(false));
    const recharge = el('a', {
      className: 'desk-btn primary',
      href: 'https://platform.deepseek.com/top_up',
      target: '_blank',
      rel: 'noopener noreferrer',
      text: '前往充值',
    });
    const creditNote = el('p', { id: 'assistantCreditNote' });
    function showCredit(fromQuery) {
      if (creditDialog.open || layout.private) return;
      creditNote.textContent =
        (fromQuery ? '当前余额不足以调用 API。' : '本次已使用本地问答。') +
        'DeepSeek 已暂停。充值后，请在设置中重新启用。';
      creditDialog.showModal();
      resume.focus();
    }
    creditDialog.append(
      el('h2', { id: 'assistantCreditTitle', text: 'DeepSeek 余额不足' }),
      creditNote,
      flex(
        btn('打开设置', () => dismissCredit(true)),
        resume,
        recharge
      )
    );
    document.body.append(root, creditDialog);
    let remote = false,
      generation = 0,
      configSeq = 0,
      drag = null,
      moved = false;
    function position(point) {
      const small = innerWidth <= 860;
      const x = Math.min(innerWidth - root.offsetWidth - 10, Math.max(10, (point?.x ?? 1) * innerWidth));
      const y = Math.min(
        innerHeight - root.offsetHeight - (small ? 94 : 20),
        Math.max(10, (point?.y ?? 1) * innerHeight)
      );
      root.style.left = Math.max(8, x) + 'px';
      root.style.top = Math.max(8, y) + 'px';
      if (!point) store('campus-helper-pos', null);
    }
    const fit = () => position(read('campus-helper-pos', {}) || {});
    new ResizeObserver(fit).observe(root);
    window.addEventListener('resize', fit);
    for (const handle of [grip, bubble]) {
      handle.onpointerdown = (e) => {
        if (e.button !== 0) return;
        moved = false;
        drag = { x: e.clientX, y: e.clientY, left: root.offsetLeft, top: root.offsetTop };
        handle.setPointerCapture(e.pointerId);
      };
      handle.onpointermove = (e) => {
        if (!drag || !handle.hasPointerCapture(e.pointerId)) return;
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        position({ x: (drag.left + dx) / innerWidth, y: (drag.top + dy) / innerHeight });
      };
      handle.onpointercancel = () => {
        drag = null;
        moved = false;
      };
      handle.onpointerup = () => {
        if (drag && moved)
          store('campus-helper-pos', { x: root.offsetLeft / innerWidth, y: root.offsetTop / innerHeight });
        drag = null;
      };
    }
    const remoteAllowed = () => !!owner && !state.mode && !layout.private;
    function display(d) {
      remote = !!d.enabled;
      use.checked = remote;
      analyze.checked = d.analyze !== false;
      model.value = d.model || 'deepseek-flash';
      key.placeholder = d.configured ? '已配置，留空则保留' : 'DeepSeek API 密钥';
      status.textContent = remote ? 'DeepSeek' : '本地问答';
    }
    function clearBalance() {
      balanceInfo.replaceChildren();
      checkBalance.textContent = '查询余额';
      checkBalance.disabled = false;
    }
    key.addEventListener('input', () => balanceInfo.replaceChildren());
    async function queryBalance() {
      if (checkBalance.disabled) return;
      if (!remoteAllowed()) {
        balanceInfo.textContent = '请在已登录的在线控制台查询。';
        return;
      }
      if (key.value.trim()) {
        balanceInfo.textContent = '请先保存新密钥，再查询该账号的余额。';
        return;
      }
      const seq = configSeq;
      checkBalance.disabled = true;
      checkBalance.textContent = '查询中…';
      balanceInfo.replaceChildren();
      try {
        const d = await apiPost('/api/assistant', { op: 'balance', owner });
        if (seq !== configSeq || !remoteAllowed() || panel.hidden) return;
        if (!d.enabled && remote) display(d);
        if (key.value.trim()) return;
        if (d.balances?.length) {
          for (const b of d.balances) {
            balanceInfo.append(
              box(
                'helper-currency',
                node('strong', '可用余额  ' + b.total + ' ' + b.currency),
                node('span', '充值余额 ' + b.paid + '  ·  赠金 ' + b.granted)
              )
            );
          }
        } else balanceInfo.textContent = d.reason || (d.insufficientBalance ? '余额不足' : '请重新查询余额');
        if (d.insufficientBalance) showCredit(true);
      } catch {
        if (seq === configSeq) balanceInfo.textContent = '余额查询失败，请稍后重试。';
      } finally {
        if (seq === configSeq) {
          checkBalance.disabled = false;
          checkBalance.textContent = '查询余额';
        }
      }
    }
    async function sealCredential(value, account) {
      const data = new TextEncoder().encode(value);
      try {
        const { spki, label } = await apiPost('/api/assistant', { owner: account, op: 'prepare' });
        const publicKey = await crypto.subtle.importKey(
          'spki',
          Uint8Array.from(atob(spki), (c) => c.charCodeAt(0)),
          { name: 'RSA-OAEP', hash: 'SHA-256' },
          false,
          ['encrypt']
        );
        const ciphertext = await crypto.subtle.encrypt(
          { name: 'RSA-OAEP', label: new TextEncoder().encode(label) },
          publicKey,
          data
        );
        return btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
      } catch {
        throw Error('无法加密提交密钥，请重新打开控制台后再试');
      } finally {
        data.fill(0);
      }
    }
    async function configure(op) {
      clearBalance();
      const account = owner,
        seq = ++configSeq;
      key.disabled = use.disabled = analyze.disabled = model.disabled = !remoteAllowed();
      if (!remoteAllowed()) {
        key.value = '';
        display({});
        note.textContent = '当前仅可使用本地问答。请在已登录的在线控制台退出隐私模式后配置。';
        return;
      }
      const body = { owner, op };
      const entered = op === 'set' ? key.value.trim() : '';
      key.value = '';
      try {
        if (op === 'set') {
          Object.assign(body, { enabled: use.checked, model: model.value, analyze: analyze.checked });
          if (entered) {
            if (!/^sk-[A-Za-z0-9_-]{12,240}$/.test(entered)) throw Error('请检查 DeepSeek API 密钥格式');
            note.textContent = '正在加密保存…';
            body.sealed = await sealCredential(entered, account);
            if (account !== owner || seq !== configSeq || !remoteAllowed()) return;
          }
        }
        const d = await apiPost('/api/assistant', body);
        if (account !== owner || seq !== configSeq) return;
        display(d);
        note.textContent =
          (op === 'forget' ? '已清除密钥。' : op === 'set' ? '设置已保存。' : '') +
          (d.encrypted
            ? d.configured
              ? '密钥已在本机加密保存，更新后保留。'
              : '密钥将加密保存在本机。'
            : '当前仅在会话内保留密钥，最长两小时。') +
          '仅查余额或云端提问时向 DeepSeek 鉴权，提问可能产生费用。';
      } catch (e) {
        if (seq !== configSeq) return;
        display({});
        note.textContent = e.message + '，暂用本地问答。';
      }
    }
    function toggle(ev) {
      if (ev?.detail && moved && ev.currentTarget === bubble) {
        moved = false;
        return;
      }
      panel.hidden = !panel.hidden;
      bubble.hidden = !panel.hidden;
      bubble.setAttribute('aria-expanded', String(!panel.hidden));
      key.value = '';
      fit();
      if (!panel.hidden) {
        question.focus();
        configure('status');
      } else {
        clearBalance();
        bubble.focus();
      }
    }
    function say(who, text) {
      const row = box(who === '我' ? 'helper-me' : 'helper-answer', node('small', who), node('div', text));
      messages.append(row);
      while (messages.children.length > 24) messages.firstElementChild.remove();
      messages.scrollTop = messages.scrollHeight;
      // Keep the summary visible when a grade report is taller than the chat.
      if (row.offsetHeight > messages.clientHeight) {
        messages.scrollTop += row.getBoundingClientRect().top - messages.getBoundingClientRect().top;
      }
      return row;
    }
    function local(q) {
      const now = nowDay + nowTime;
      const format = (e) =>
        [e.date, (e.from || '') + (e.to ? '–' + e.to : ''), e.name, e.place].filter(Boolean).join(' ');
      const list = index.filter((e) => !e.done && e.date + (e.to || e.from || '23:59') >= now);
      if (/复习|备考|学习计划/.test(q)) {
        const next = list.find((e) => e.kind === '考试');
        return (
          (next ? '最近一场是 ' + format(next) + '。' : '') +
          '打开课表与考试里的复习计划，先填掌握程度和可用时间，再预览智能排期。先做一套限时题，按错因补知识点，隔天复做错题。'
        );
      }
      if (/同步|登录|验证|202/.test(q))
        return '在首页点「同步教务」。可在「偏好」查看登录、课表、考表和下次检查时间。遇到学校验证请使用官方入口，原记录会保留。';
      if (/导出|备份|迁移/.test(q))
        return '课表页可导出 Excel、CSV 或日历。在偏好里的「加密备份与恢复」可迁移日程和学习规划，另一台设备需使用相同校园账号。';
      if (/规划|选课/.test(q))
        return '进入选课规划，选择学期，搜索课程、选择平台后加入草稿。核对周次和冲突，再保存方案。正式选课仍需到教务系统完成。';
      if (/成绩|绩点|学分/.test(q))
        return '打开成绩页，输入课程名或课号筛选。展开学业分析可对比学期、检查学分缺口和模拟目标绩点。';
      if (/自习|空教室/.test(q))
        return '在「自习室」选择日期、节次、校区和楼栋。请留意临时借用提示，到场后再核对。';
      if (/(DeepSeek|API).*余额/i.test(q)) return '请点「设置」里的「查询余额」，查看 DeepSeek 账户余额。';
      const courses = list.filter((e) => e.name && (q.includes(e.name) || e.name.includes(q)));
      if (courses.length) return courses.slice(0, 4).map(format).join('\n');
      const news = state.notices?.filter((n) => n.title?.includes(q)).slice(0, 3);
      if (news?.length) return '相关通知\n' + news.map((n) => n.title).join('\n');
      if (/问答|助手|deepseek|密钥/i.test(q))
        return '在窗口上方点「设置」，可以只配置密钥，也可以同时勾选启用 DeepSeek。关闭或额度不足会继续用本地问答。';
      return '可以在下方选择「成绩与绩点」「我的课表」等查询范围，或输入「明天有什么课」「上学期绩点是多少」。';
    }
    async function ask(forceLocal) {
      const q = question.value.trim(),
        seq = generation,
        configAtSend = configSeq;
      if (!q || send.disabled || !state.brief) return;
      if (
        /(?:sk-[\w-]{6,}|(?:密码|口令|验证码|密钥|令牌|cookie|token|sessionid|castgc)\s*[是为：:=]|bearer\s+)/i.test(
          q
        )
      ) {
        question.value = '';
        return say('本地问答', '疑似包含口令或密钥，已清除。请在「设置」里单独配置 API 密钥。');
      }
      if (layout.private) return notifyUI('请先退出隐私模式再提问。');
      question.value = '';
      say('我', q);
      send.disabled = true;
      const pending = say('校园助手', '正在查询…');
      const controller = (reading = new AbortController());
      const account = owner;
      const active = () =>
        seq === generation && account === owner && !layout.private && !controller.signal.aborted;
      let reason = '',
        insufficientBalance = false;
      try {
        const parts = await campusFacts(q, forceLocal === true ? 'auto' : scope.value, controller.signal);
        if (!active()) return;
        const sources = parts.filter((p)=>p.share).map((p) => p.title).join('、');
        const facts = parts.map((p) => '【' + p.title + '】\n' + p.text).join('\n\n');
        const summary = assistantSummary(parts, q);
        const share = parts.length && analyze.checked ? summary : null;
        const general = !parts.length && summary.question && !/我的|我今天|我明天|余额|邮箱|授权码/.test(q);
        if (
          forceLocal !== true &&
          remote &&
          use.checked &&
          remoteAllowed() &&
          configAtSend === configSeq &&
          (general || (share?.context && share.question))
        ) {
          try {
            pending.lastElementChild.textContent = share ? '正在分析 · ' + sources : '正在询问 DeepSeek…';
            const res = await apiPost('/api/assistant', {
              op: 'ask',
              owner,
              ...(share || { question: summary.question }),
            });
            if (seq !== generation) return;
            if (configAtSend === configSeq) display(res);
            if (res.answer) {
              pending.remove();
              if (!active() || configAtSend !== configSeq) return;
              const answer = say(sources ? 'DeepSeek · ' + sources : 'DeepSeek', res.answer);
              if (facts)
                answer.append(
                  el('details', { className: 'helper-references' }, [
                    node('summary', '查看本机依据'),
                    node('div', facts),
                  ])
                );
              return;
            }
            reason = res.reason;
            insufficientBalance = res.insufficientBalance === true;
          } catch {
            reason = '服务暂时不可用';
          }
        }
        pending.remove();
        if (active()) say('本地问答', (reason ? reason + '，已切换到本地问答。\n' : '') + (facts || local(q)));
      } catch {
        if (active()) say('本地问答', '本次查询未完成，请检查登录状态或选择数据范围后重试。');
      } finally {
        if (seq === generation && insufficientBalance) {
          clearBalance();
          showCredit(false);
        }
        if (reading === controller) reading = null;
        pending.remove();
        if (seq === generation) send.disabled = false;
      }
    }
    question.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        ask();
      }
    };
    panel.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        toggle();
      }
    };
    function reset(close = true) {
      generation++;
      reading?.abort();
      scope.value = 'auto';
      if (creditDialog.open) creditDialog.close();
      messages.replaceChildren();
      question.value = key.value = '';
      send.disabled = false;
      if (close) {
        configSeq++;
        clearBalance();
        bubble.setAttribute('aria-expanded', 'false');
        panel.hidden = true;
        bubble.hidden = false;
        settings.hidden = true;
        display({});
      }
      say('校园助手', '可以问我上学期绩点、明天的课或本月消费。下方可选数据范围，快捷问题只在本机回答。');
    }
    reset();
    return { reset };
  }
  const helper = campusAssistant();
`;
