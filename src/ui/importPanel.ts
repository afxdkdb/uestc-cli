export const importPanel = String.raw`
  // Only accept an explicit paste, file selection or school reader action. Never render the supplied
  // markup, open its URLs or send the whole page to the local service.
  function tableFragment(source, schedule) {
    if (!source || source.length > 2 * 1024 * 1024)
      throw Error('请复制教务表格，或选择 2 MB 以内的 HTML 文件。');
    if (schedule) {
      const data = (source.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [])
        .filter((s) => /activity\s*=\s*new\s+TaskActivity\s*\(/.test(s))
        .map(
          (s) => s.slice(s.search(/activity\s*=\s*new\s+TaskActivity\s*\(/)).split(/table0\.marshalTable|<\/script>/i)[0]
        );
      if (data.length) return data.join('\n');
      const cells = (source.match(/<td\b[^>]*>/gi) || []).filter(
        (s) => /\bid=["']TD\d+_0["']/i.test(s) && /\btitle=/i.test(s)
      );
      if (cells.length) return cells.join('\n');
    } else {
      const rows = (source.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || []).filter(
        (s) => s.includes('课程名称') && s.includes('考试日期') && (s.includes('考试时间') || s.includes('考试安排'))
      );
      if (rows.length) return rows.join('\n').replace(/<(?!\/?(?:table|tr|td|th)\b)[^>]*>/gi, ' ');
    }
    throw Error(
      '没有识别到' +
        (schedule ? '课程节次' : '考试表头') +
        '。请在表格内全选复制，或另存对应表格所在的网页为 HTML。'
    );
  }

  function openAcademicImport(initial = 'schedule', vpn = false, launchReader = false) {
    if (state.mode || busy || !owner) return showToast('请先登录校园账号并等待刷新完成');
    if (layout.private) return notifyUI('请先退出隐私模式，以便核对导入预览。');
    if (modal.open) modal.close();
    const account = owner;
    const port = !vpn && schoolPort;
    const school = btn('在应用内打开教务系统', readSchool);
    let reading = false;
    const dialog = el('dialog', { id: 'academicImport', 'aria-labelledby': 'importTitle' });
    const choice = select(
      [
        ['schedule', '课表'],
        ['1', '期末考试'],
        ['2', '期中考试'],
        ['3', '补考'],
        ['4', '缓考'],
      ],
      initial,
      '导入内容'
    );
    const link = el('a', {
      href: vpn ? 'https://webvpn.uestc.edu.cn/' : 'https://eams.uestc.edu.cn/eams/login.action',
      target: '_blank',
      rel: 'noopener noreferrer',
      className: 'link',
      text: vpn ? '打开学校 WebVPN' : '打开本科教务系统',
    });
    const file = inp('file', '', { accept: '.html,.htm,text/html', 'aria-label': '选择教务表格 HTML 文件' });
    const paste = el('textarea', {
      rows: 2,
      placeholder: '在此粘贴完整表格（Ctrl + V）',
      'aria-label': '粘贴教务表格',
      autocomplete: 'off',
    });
    const hint = help(''),
      message = el('p', { role: 'status' }),
      preview = box('desk-sensitive');
    const close = btn('取消', () => dialog.close());
    let action,
      version = 0;
    const saveButton = btn(
      '确认导入',
      async () => {
        if (!action || owner !== account) return;
        school.disabled = saveButton.disabled = close.disabled = choice.disabled = file.disabled = paste.disabled = true;
        let saved = false;
        try {
          const key = action.kind === 'schedule' ? 'schedule' : 'exams';
          await partial(key, undefined, undefined, async () => {
            const result = await apiPost('/api/academic/import', action);
            if (!result.saved) throw Error('未能确认导入，请重新预览');
            saved = true;
          });
          dialog.close();
          showToast('已导入本机，' + (key === 'schedule' ? '课表' : '考表') + '已更新');
        } catch (e) {
          message.textContent = saved ? '已保存到本机，请刷新页面查看。' : e.message;
          saveButton.disabled = saved;
        } finally {
          school.disabled = close.disabled = choice.disabled = file.disabled = paste.disabled = false;
        }
      },
      'primary'
    );
    function reset() {
      version++;
      action = null;
      saveButton.disabled = true;
      message.textContent = '';
      preview.replaceChildren();
      file.value = '';
      hint.textContent =
        '在学校页面完成验证，进入「课程管理 → ' +
        (choice.value === 'schedule' ? '我的课表' : '我的考试') +
        '」，选择本学期' +
        (choice.value === 'schedule' ? '全部周次' : '对应考试类型') +
        (port ? '。点右上角读取后，在这里核对并保存。学校网页可能需要单独登录。' : '。复制完整表格，或选择另存的 HTML 文件。');
    }
    function readSchool() {
      if (!port || reading || account !== owner || schoolPort !== port) return;
      reset();
      const attempt = version;
      reading = school.disabled = choice.disabled = file.disabled = paste.disabled = true;
      function finish(source) {
        port.onmessage = null;
        reading = school.disabled = choice.disabled = file.disabled = paste.disabled = false;
        if (!dialog.open || attempt !== version || account !== owner || schoolPort !== port) return;
        if (typeof source === 'string' && source) void readTable(source);
        else message.textContent = '未读取表格，本地记录未变。';
      }
      port.onmessage = event => finish(event.data);
      try { port.postMessage(choice.value + ':' + account); }
      catch { finish(''); }
    }
    async function readTable(input) {
      reset();
      const attempt = version;
      message.textContent = '正在本机识别…';
      try {
        if (input.size > 2 * 1024 * 1024) throw Error('请选择 2 MB 以内的 HTML 文件。');
        const schedule = choice.value === 'schedule';
        const html = tableFragment(typeof input === 'string' ? input : await input.text(), schedule);
        if (attempt !== version) return;
        const request = { kind: choice.value, html, owner: account };
        const data = await apiPost('/api/academic/import', request);
        if (attempt !== version || account !== owner) return;
        preview.append(
          table(
            schedule ? ['课程', '周次', '节次', '地点'] : ['课程', '日期', '时间', '地点及座位'],
            data.rows
          )
        );
        message.textContent =
          data.semesterLabel +
          ' · ' +
          choice.selectedOptions[0].text +
          '，将用 ' +
          data.rows.length +
          ' 条替换原有 ' +
          data.previous +
          ' 条。' +
          (data.retained ? '另保留其他类型考试 ' + data.retained + ' 场。' : '') +
          '请核对本人账号、学期和条目是否完整。';
        action = { ...request, confirm: data.preview };
        saveButton.disabled = false;
      } catch (e) {
        if (attempt === version) message.textContent = e.message;
      }
    }
    choice.onchange = reset;
    file.onchange = () => {
      if (file.files[0]) readTable(file.files[0]);
    };
    paste.onbeforeinput = (event) => event.preventDefault();
    paste.onpaste = (event) => {
      event.preventDefault();
      readTable(event.clipboardData.getData('text/html'));
    };
    dialog.oncancel = (event) => {
      if (close.disabled) event.preventDefault();
    };
    dialog.onclose = () => {
      if (reading) port.onmessage = null;
      reset();
      dialog.remove();
    };
    dialog.append(
      node('h2', '从教务网页导入'),
      flex(choice, port ? school : link),
      hint,
      ...(port ? [el('details', {}, [
        el('summary', { text: '其他方式导入' }), link, paste, file
      ])] : [paste, file]),
      help('仅在本机处理，确认后写入当前账号的加密缓存。不会修改学校记录。'),
      message,
      preview,
      box('export-actions', close, saveButton)
    );
    dialog.firstChild.id = 'importTitle';
    document.body.append(dialog);
    reset();
    dialog.showModal();
    if (port && launchReader) readSchool();
    else (port ? school : paste).focus();
  }
  $('importSchedule').onclick = () => openAcademicImport();
  $('importExams').onclick = () => openAcademicImport(type.value === 'all' ? '1' : type.value);
`;
