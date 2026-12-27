export const dataTools = String.raw`
  const backupKeys = [
    'tasks',
    'courseNotes',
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
  async function sealPlans(secret, account, source, devices) {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = Object.fromEntries(
      backupKeys.filter((k) => Object.hasOwn(source, k)).map((k) => [k, source[k]])
    );
    const raw = new TextEncoder().encode(JSON.stringify({ account, payload, devices }));
    if (raw.byteLength > 2800000) throw Error('size');
    const key = await archiveKey(secret, salt);
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw);
    return { version: 1, salt: binary64(salt), iv: binary64(iv), body: binary64(new Uint8Array(body)) };
  }
  async function recoverPlans(secret, account, file, includeDevices = false) {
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
      'courseNotes',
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
            t.to < t.from || (t.to === t.from && t.kind !== '作业')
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
    if (p.courseNotes && Object.values(p.courseNotes).some(n=>!record(n) || typeof n.notes!=='string' ||
        n.notes.length>5000 || typeof n.links!=='string' || n.links.length>2500)) throw Error('notes');
    return includeDevices ? {payload:p, devices:data.devices} : p;
  }
  // No credentials, school caches or messaging bodies are part of this projection.
  function mergePortable(current, incoming, mode) {
    const next = { ...current };
    for (const key of backupKeys) {
      if (mode === 'replace') {
        if (Object.hasOwn(incoming, key)) next[key] = incoming[key];
        else delete next[key];
        continue;
      }
      const src = incoming[key],
        dst = next[key];
      if (src == null) continue;
      if (dst == null) {
        next[key] = src;
        continue;
      }
      if (['tasks', 'payments'].includes(key) && Array.isArray(dst)) {
        const identify = (r) => r.id || JSON.stringify([r.date, r.cents, r.who, r.note]);
        const known = new Set(dst.map(identify));
        next[key] = dst.slice();
        for (const row of src) {
          const id = identify(row);
          if (!known.has(id)) {
            known.add(id);
            next[key].push(row);
          }
        }
      } else if (['rooms', 'feedStars', 'feedArchived'].includes(key)) {
        const set = [...new Set([...dst, ...src])];
        if (key !== 'rooms' && set.length > 500) throw Error('filters');
        next[key] = set;
      } else if (typeof src === 'object' && !Array.isArray(src)) {
        next[key] = { ...src, ...dst };
      }
    }
    return next;
  }
  function transferPreview(current, data, apply, cancel) {
    const list = box('transfer-preview');
    const mode = select(
      [
        ['merge', '合并，冲突保留本机'],
        ['replace', '用备份替换'],
      ],
      'merge',
      '恢复方式'
    );
    const totals = box('');
    const counts = [
      ['日程', 'tasks'],
      ['缴费记录', 'payments'],
      ['自习室', 'rooms'],
      ['消息星标', 'feedStars'],
      ['归档标记', 'feedArchived'],
    ];
    const confirmRestore = btn('确认恢复', () => apply(mode.value), 'primary');
    const update = () => {
      let next;
      try {
        next = mergePortable(current, data, mode.value);
        confirmRestore.disabled = false;
      } catch {
        confirmRestore.disabled = true;
        totals.replaceChildren(help('合并后的星标或归档超过 500 条。请先精简记录，或核对文件后选择替换。'));
        return;
      }
      totals.replaceChildren(
        table(
          ['记录', '本机', '文件', '恢复后'],
          counts.map(([name, k]) => [name, current[k]?.length || 0, data[k]?.length || 0, next[k]?.length || 0])
        )
      );
    };
    mode.onchange = update;
    update();
    list.append(
      node('strong', '跨设备恢复预览'),
      totals,
      mode,
      help(
        '合并时按编号去重，保留本机已有设置。替换会移除文件中缺少的可迁移记录。两种方式都不改登录、成绩、密钥和课表。'
      ),
      flex(confirmRestore, btn('取消', cancel))
    );
    return list;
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
    const preview = box('desk-sensitive');
    const cancel = () => {
      preview.replaceChildren();
      message.textContent = '已取消恢复，未更改本机记录。';
    };
    const guard = async (restore) => {
      preview.replaceChildren();
      if (layout.private) {
        password.value = '';
        message.textContent = '请先退出隐私模式。';
        return;
      }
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
          if (layout.private || !preview.isConnected) return;
          const signature = JSON.stringify(prefs);
          message.textContent = '已核对账号和口令。选择合并或替换后再确认。';
          const apply = async (mode) => {
            if (seq !== fetchId || account !== owner || layout.private || !preview.isConnected) return;
            if (signature !== JSON.stringify(prefs)) {
              preview.replaceChildren();
              message.textContent = '本机数据已更新，请重新预览。';
              return;
            }
            preview.replaceChildren();
            try {
              const next = mergePortable(prefs, data, mode);
              if (vault) {
                if (
                  !(await writeProtected(prefs, 'copy')) ||
                  account !== owner ||
                  signature !== JSON.stringify(prefs) ||
                  !(await writeProtected(next)) ||
                  account !== owner ||
                  signature !== JSON.stringify(prefs)
                )
                  throw Error('save');
              } else if (!store(owner, next)) throw Error('save');
              prefs = next;
              makeIndex();
              todayStrip();
              scheduleTray();
              redraw();
              notifyUI('本地记录已恢复');
            } catch {
              message.textContent = '未能写入记录，请核对本机存储并刷新。';
            }
          };
          preview.append(transferPreview(prefs, data, apply, cancel));
        } else {
          const sealed = await sealPlans(password.value, account, prefs);
          if (seq !== fetchId || account !== owner || layout.private || !message.isConnected) return;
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
      help('跨设备同步时，在来源设备加密导出，用系统文件工具传到另一台设备，再用同一校园账号选择文件恢复。'),
      flex(password, create, pick, file),
      preview,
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
            if (e.authScope === 'webvpn') {
              status.textContent = '校园 WebVPN 未连接，请核实 WebVPN 访问权限或验证要求';
              break;
            }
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
