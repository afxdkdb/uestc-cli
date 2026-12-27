export const phoneSync = String.raw`
  const webInterval = 6 * 3600000;
  const webErrors = {
    verify:'教务系统需要重新验证，自动同步已暂停。',
    incomplete:'教务系统暂未返回完整数据（HTTP 202），已保留原课表和考表，请稍后再试。',
    denied:'学校未授权本次教务查询，请在学校页面核实权限。',
    identity:'无法核实教务学号，请检查学校登录账号。',
    format:'教务表格不完整，已保留上次安排。',
    term:'无法匹配本学期，请核对校历。',
    network:'暂时无法连接教务系统，稍后会再试。',
    unavailable:'教务网页服务暂不可用，请稍后重试。'
  };
  const phoneConnected = () => !!(syncPort && owner && state.academic?.schoolWeb && state.academic.autoSync);
  const schoolPause = () => read(owner + '-school-pause', null);
  function showSchoolIssue(message, renew) {
    const panel = $('problem');
    const actionLabel = renew && message !== webErrors.incomplete ? '重新验证并同步' : '重新同步';
    const button = btn(actionLabel, () => syncPhone(renew), 'primary');
    const settings = btn('同步设置', () => open('settings',{key:'academic'}));
    panel.replaceChildren(box('phone-academic-help', node('strong','教务同步未完成'), node('span', message),
      flex(button, settings, btn('手动导入', () => openAcademicImport()))));
    panel.hidden = false;
  }
  function dueSchoolSync() {
    if (!phoneConnected() || busy || document.hidden || pendingMessageReads.size || state.mode || archive ||
        document.querySelector('dialog[open]')) return;
    const pause = schoolPause();
    if (pause?.verify) {
      if ($('problem').hidden) showSchoolIssue(webErrors.verify, true);
      return;
    }
    if (Date.now() < Math.max((state.academic.completedAt || 0) + webInterval, pause?.until || 0)) return;
    void syncPhone(false);
  }
  function receiveSchool(port, command) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        port.onmessage = null;
        reject(Error('教务同步超时，已保留上次安排。'));
      }, command.startsWith('verify:') ? 600000 : 65000);
      port.onmessage = event => {
        clearTimeout(timeout);
        port.onmessage = null;
        resolve(event.data);
      };
      try { port.postMessage(command); }
      catch (error) {
        clearTimeout(timeout);
        port.onmessage = null;
        reject(error);
      }
    });
  }
  async function syncPhone(interactive) {
    if (!syncPort || !owner || state.mode || busy || pendingMessageReads.size ||
        $('loginDialog').open || $('academicImport')?.open) return showToast('请先登录并等待当前操作完成');
    if (modal.open) modal.close();
    const account = owner, port = syncPort, b = state.brief;
    const pauseKey = account + '-school-pause';
    const trigger = $('btnSync');
    let saved = false;
    setBusy(true);
    trigger.setAttribute('aria-busy','true');
    $('status').textContent = interactive ? '请在学校页面完成验证…' : '正在同步教务网页…';
    try {
      const job = await apiPost('/api/academic/school', {action:'begin', owner:account, interactive});
      if (owner !== account || port !== syncPort) return;
      const reply = await receiveSchool(port, (interactive ? 'verify:' : 'auto:') + account + ':' + job.label);
      if (owner !== account || port !== syncPort || reply === 'cancel') return;
      if (typeof reply !== 'string' || !reply.startsWith('{')) {
        const reason = Object.hasOwn(webErrors, reply) ? reply : 'format';
        throw Object.assign(Error(webErrors[reason]), {reason});
      }
      const data = await apiPost('/api/academic/school', {
        action:'complete', owner:account, id:job.id, result:JSON.parse(reply)
      });
      if (owner !== account || !data.saved) return;
      saved = true;
      store(pauseKey, null);
      const fresh = await get('local');
      if (account !== owner || b.principal !== fresh.brief.principal) return;
      $('problem').hidden = true;
      delete $('problem').dataset.module;
      $('syncReport').hidden = true;
      applyAcademicData(b, fresh, 'both');
      showToast('已同步 ' + data.courses + ' 条课程、' + data.exams + ' 场考试' +
        (data.retained ? '，空表类别保留了原记录' : ''));
    } catch (e) {
      if (account !== owner) return;
      const verify = ['verify','identity','denied'].includes(e.reason) || /学号/.test(e.message);
      if (phoneConnected()) store(pauseKey, {verify,until:Date.now() + (e.reason==='network' ? 900000 : webInterval)});
      showUpdates();
      showSchoolIssue(saved ? '已保存，请刷新页面查看。' : e.message, verify || !phoneConnected());
    } finally {
      trigger.removeAttribute('aria-busy');
      $('status').textContent = '';
      setBusy(false);
    }
  }
  document.addEventListener('visibilitychange', dueSchoolSync);
  setInterval(dueSchoolSync, 60000);
`;
