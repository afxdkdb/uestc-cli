export const dataTools = String.raw`
  const backupKeys = [
    'tasks',
    'studyWindows',
    'studyConfig',
    'focusLog',
    'subjects',
    'creditPlan',
    'kinds',
    'merchantRules',
    'payments',
    'rooms',
    'destinations',
    'tags',
    'requiredCredits',
    'earnedCredits',
    'budget',
    'travel',
    'awayFrom',
    'awayTo',
    'awayLimit',
    'fromCampus',
    'holiday',
    'transit',
    'powerDays',
    'feedStars',
    'feedArchived',
    'words',
  ];
  const binary64 = (bytes) => {
    let result = '';
    for (let i = 0; i < bytes.length; i += 0x4000) result += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
    return btoa(result);
  };
  const un64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  async function archiveKey(secret, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, [
      'deriveKey',
    ]);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function sealPlans(secret, account, source) {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = Object.fromEntries(
      backupKeys.filter((k) => Object.hasOwn(source, k)).map((k) => [k, source[k]])
    );
    const raw = new TextEncoder().encode(JSON.stringify({ account, payload }));
    if (raw.byteLength > 2800000) throw Error('size');
    const key = await archiveKey(secret, salt);
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw);
    return { version: 1, salt: binary64(salt), iv: binary64(iv), body: binary64(new Uint8Array(body)) };
  }
  async function recoverPlans(secret, account, file) {
    const salt = un64(file.salt),
      iv = un64(file.iv);
    if (file.version !== 1 || salt.length !== 16 || iv.length !== 12 || file.body.length > 3900000)
      throw Error('format');
    const key = await archiveKey(secret, salt);
    const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, un64(file.body));
    const data = JSON.parse(new TextDecoder().decode(raw), (k, v) => {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) throw Error('format');
      return v;
    });
    const p = data.payload;
    const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!account || data.account !== account || !record(p) || Object.keys(p).some((k) => !backupKeys.includes(k)))
      throw Error('account');
    for (const key of [
      'studyConfig',
      'focusLog',
      'subjects',
      'creditPlan',
      'kinds',
      'merchantRules',
      'destinations',
      'tags',
    ])
      if (key in p && !record(p[key])) throw Error('record');
    for (const key of ['feedStars','feedArchived'])
      if (key in p && (!Array.isArray(p[key])||p[key].length>500||p[key].some(v=>typeof v!=='string'||v.length>240))) throw Error('filters');
    if ('words' in p && (typeof p.words!=='string'||p.words.length>1000)) throw Error('keywords');
    if ('rooms' in p && (!Array.isArray(p.rooms) || p.rooms.some((r) => typeof r !== 'string')))
      throw Error('rooms');
    if (
      'payments' in p &&
      (!Array.isArray(p.payments) ||
        p.payments.some(
          (r) =>
            !record(r) ||
            !Number.isSafeInteger(r.cents) ||
            r.cents <= 0 ||
            typeof r.who !== 'string' ||
            !examDate(r.date)
        ))
    )
      throw Error('payments');
    if (
      'tasks' in p &&
      (!Array.isArray(p.tasks) ||
        p.tasks.some(
          (t) =>
            typeof t.id !== 'string' ||
            !t.id ||
            typeof t.name !== 'string' ||
            !examDate(t.date) ||
            !validTime(t.from) ||
            !validTime(t.to) ||
            t.to <= t.from
        ))
    )
      throw Error('schedule');
    if (
      'studyWindows' in p &&
      (!Array.isArray(p.studyWindows) ||
        p.studyWindows.length !== 6 ||
        p.studyWindows.some((t, i) => !validTime(t) || (i && t <= p.studyWindows[i - 1])))
    )
      throw Error('time');
    return p;
  }
  function vaultControls() {
    const password = inp('password', '', {
      placeholder: '独立备份口令，至少 10 位',
      autocomplete: 'new-password',
      maxlength: 256,
    });
    const file = inp('file', '', { accept: '.json', hidden: true });
    const message = help(
      '仅备份日程、学习规划、学分、商户分类、缴费簿、自习室和通知标签等本地记录。登录凭据、邮件和成绩明细不随备份导出。口令无法找回。'
    );
    const guard = async (restore) => {
      const seq = fetchId,
        account = owner;
      if (!account || password.value.length < 10) {
        message.textContent = '登录后请输入至少 10 位的独立备份口令。';
        return;
      }
      create.disabled = pick.disabled = true;
      try {
        if (restore) {
          const input = file.files[0];
          if (!input || input.size > 4000000) throw Error('invalid');
          const data = await recoverPlans(password.value, account, JSON.parse(await input.text()));
          if (seq !== fetchId || account !== owner) return;
          if (
            !confirm(
              '备份包含 ' + (data.tasks?.length || 0) + ' 项日程、' + (data.rooms?.length||0) + ' 间常用自习室、' +
              (data.payments?.length||0)+' 条缴费记录。将替换当前账号对应的记录，确认恢复？'
            )
          )
            return;
          const next = { ...prefs };
          for (const k of backupKeys) delete next[k];
          Object.assign(next, data);
          if (!store(owner, next)) return;
          prefs = next;
          makeIndex();
          todayStrip();
          scheduleTray();
          redraw();
          notifyUI('本地记录已恢复');
        } else {
          const sealed = await sealPlans(password.value, account, prefs);
          if (seq !== fetchId || account !== owner) return;
          saveBlob(
            new Blob([JSON.stringify(sealed)], { type: 'application/json' }),
            'campus-backup-' + nowDay + '.json'
          );
          message.textContent = '已生成加密备份，请妥善保管口令。';
        }
      } catch {
        message.textContent = restore
          ? '恢复失败，请核对账号、口令和备份文件。'
          : '备份失败，请检查本地记录大小和浏览器支持。';
      } finally {
        create.disabled = pick.disabled = false;
        password.value = '';
        file.value = '';
      }
    };
    const create = btn('加密导出', () => guard(false)),
      pick = btn('选择备份恢复', () => file.click());
    file.onchange = () => guard(true);
    return el('details', { className: 'desk-box' }, [
      node('summary', '加密备份与恢复'),
      message,
      flex(password, create, pick, file),
    ]);
  }
  panels.diagnostics = () => {
    const area = box('');
    const checks = [
      ['统一身份认证', '/api/session', 'health'],
      ['本地缓存', '/api/campus/local', 'brief'],
      ['校园卡', '/api/campus/card', 'balanceCny'],
      ['校园消息', '/api/campus/inbox', 'messages'],
      ['教务学期', '/api/campus/terms', 'items'],
      ['教务处公告', '/api/campus/jwc', 'notices'],
    ];
    const run = btn(
      '开始只读检查',
      async () => {
        run.disabled = true;
        area.replaceChildren();
        const seq = fetchId;
        for (const [label, path, key] of checks) {
          if (seq !== fetchId) break;
          const status = node('small', '检查中…');
          area.append(line(label, '', status));
          const start = performance.now();
          try {
            const d = await apiGet(path);
            const ok =
              key === 'health'
                ? d.health === 'active'
                : key === 'items'
                  ? Array.isArray(d) || Array.isArray(d?.items)
                  : d?.[key] != null;
            const hint = ok
              ? '正常'
              : key === 'health'
                ? ['expired', 'signed-out'].includes(d.health)
                  ? '请重新登录'
                  : '登录状态待确认'
                : '缺少预期字段，可能为空或接口有变化';
            status.textContent = hint + ' · ' + Math.round(performance.now() - start) + ' ms';
          } catch (e) {
            if (e.http202 === 'incomplete') {
              status.textContent = '暂未取得完整数据（HTTP 202），请稍后再试';
              break;
            }
            status.textContent =
              e.kind === 'captcha'
                ? '需在学校官方页面完成安全验证'
                : e.kind === 'unauthenticated'
                  ? '请重新登录'
                  : e.kind === 'schema_changed'
                    ? '接口格式已变化'
                    : e.kind === 'security'
                      ? '请核对服务权限或从快捷方式重新打开控制台'
                      : '请求失败，请检查网络、权限或服务状态';
          }
        }
        run.disabled = false;
      },
      'primary'
    );
    main.append(help('逐项读取当前账号的服务状态。页面只显示结论与耗时，不展示响应正文。'), run, area);
  };
`;
