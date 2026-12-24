export const desktopView = String.raw`
  let deskInfo,
    seenRevision = 0,
    desktopSeq = 0,
    desktopTimer,
    openingVault = false;
  let vault = null,
    vaultWrites = Promise.resolve();
  function writeProtected(value, op = 'save') {
    const target = vault,
      account = owner,
      snapshot = JSON.parse(JSON.stringify(value));
    if (!target || target.account !== owner) return Promise.resolve(false);
    const job = async () => {
      if (target !== vault || account !== owner || target.failed) return false;
      try {
        const d = await apiPost('/api/desktop/vault', { op, owner: account, rev: target.rev, prefs: snapshot });
        if (target !== vault || account !== owner) return false;
        target.rev = d.rev;
        target.at = d.at;
        target.history = d.history;
        return true;
      } catch (e) {
        if (target === vault) {
          target.failed = true;
          notifyUI('加密记录未保存。请先导出再刷新。' + e.message);
        }
        return false;
      }
    };
    return (vaultWrites = vaultWrites.then(job, job));
  }
  async function loadProtected(account) {
    vault = null;
    if (!state.hasTray || state.mode || !account) return;
    openingVault = true;
    try {
      const info = await apiGet('/api/desktop/about');
      if (owner !== account) return;
      deskInfo = info;
      if (!info.protected) throw Error('unavailable');
      const data = await apiPost('/api/desktop/vault', { op: 'load', owner: account });
      if (owner !== account) return;
      if (!data.rev) {
        if (read(account + '-protected', false)) throw Error('missing');
        return;
      }
      vault = { account, rev: data.rev, history: data.history.map((h) => h.at), at: data.saved.at };
      prefs = data.saved.prefs;
      store(account + '-protected', true);
    } catch {
      if (owner === account && read(account + '-protected', false)) {
        vault = { account, failed: true, history: [] };
        notifyUI('无法读取设备加密记录，请检查当前 Windows 用户。');
      }
    } finally {
      openingVault = false;
    }
  }
  async function desktopPoll() {
    clearTimeout(desktopTimer);
    if (!state.hasTray || state.mode) return;
    try {
      const info = await apiGet('/api/desktop/poll');
      const tag = ' [' + info.tag + ']';
      if (state.windowTag !== tag) {
        state.windowTag = tag;
        updateHero();
      }
      if (
        info.backgroundRevision > seenRevision &&
        !busy &&
        !modal.open &&
        !$('loginDialog').open &&
        !pendingMessageReads.size
      ) {
        const data = await apiGet('/api/campus/local');
        if (!busy && data.brief?.principal && data.brief.principal === state.brief?.principal) {
          const prev = previousAcademics();
          state.exams = data.exams || [];
          state.brief.cacheStatus = data.brief.cacheStatus;
          state.brief.upcomingExams = data.brief.upcomingExams;
          state.brief.term = data.brief.term;
          stamps.exams = data.brief.cacheStatus?.examsSyncedAt;
          stamps.schedule = data.brief.cacheStatus?.scheduleSyncedAt;
          state.academic = data.academic;
          resetExamCheck(data.examScope);
          applyLessons(data.courses || []);
          makeIndex();
          compareAcademics(prev);
          renderAll();
          showUpdates();
          scheduleTray();
          seenRevision = info.backgroundRevision;
        }
      }
      if (info.seq !== desktopSeq && info.action) {
        desktopSeq = info.seq;
        const act = info.action;
        if (['privacy', 'lock'].includes(act)) {
          layout.private = act === 'lock' || !layout.private;
          saveAppearance();
          if (layout.private && modal.open) modal.close();
          if (layout.private && noticeDialog.open) closeNotice();
        } else if (!document.querySelector('dialog[open]')) {
          if (act === 'find') open('find');
          else if (act === 'exams') navigate('schedule', 'termExams');
          else navigate(act);
        }
      }
    } catch (e) {
      if (e.kind === 'security') {
        state.windowTag = '';
        layout.private = true;
        appearance();
        document.title = '成电校园 · 请重新打开';
        showToast('请用桌面快捷方式或托盘「重新授权本机窗口」恢复访问。');
        return;
      }
    }
    desktopTimer = setTimeout(desktopPoll, document.hidden ? 4500 : 1400);
  }
  function templateControls() {
    const side = select(
      [
        ['top', '顶部导航'],
        ['auto', '侧栏自动展开'],
        ['icons', '图标侧栏'],
        ['full', '展开侧栏'],
      ],
      layout.side || 'top',
      '导航位置'
    );
    side.onchange = () => {
      layout.side = side.value;
      saveAppearance();
    };
    const preset = (kind) => {
      layout.sections = kind === 'exam' ? [1, 0, 3, 2] : kind === 'travel' ? [2, 0, 1, 3] : [0, 1, 2, 3];
      layout.full = kind === 'exam' ? [1] : [];
      layout.fold = [];
      layout.order = kind === 'exam' ? [2, 3, 0, 1] : [0, 1, 2, 3];
      layout.density = kind === 'compact' ? 'compact' : 'regular';
      layout.foldHero = kind === 'compact';
      layout.columns = kind === 'compact' ? 3 : 2;
      saveAppearance();
      redraw();
    };
    return box(
      'desk-box',
      node('strong', '工作区预设'),
      flex(
        btn('日常', () => preset('daily')),
        btn('考试周', () => preset('exam')),
        btn('通勤', () => preset('travel')),
        btn('三列紧凑', () => preset('compact')),
        label('宽屏导航', side)
      ),
      help('侧栏适用于宽屏，较窄的窗口自动使用原来的导航。')
    );
  }
  function renderSide() {
    document.documentElement.dataset.side = layout.side || 'top';
    deck.classList.toggle('desk-three', layout.columns === 3);
    if (layout.columns === 3) deck.classList.add('custom-deck');
    for (const tab of document.querySelectorAll('#mainNav [data-view]')) {
      const name = tab.querySelector('span')?.textContent;
      if (name) {
        tab.title = name;
        tab.setAttribute('aria-label', name);
      }
    }
  }
  function machineCenter() {
    const info = deskInfo || {};
    const area = el('details', { className: 'desk-box' }, [node('summary', '本机设备、版本与数据保护')]);
    const body = box('');
    const status = help('');
    const profile = info.profile ? ' · 账号配置 ' + info.profile : '';
    const dates = (x) => (x ? new Date(x).toLocaleString('zh-CN') : '暂无');
    const repaint = () => {
      body.replaceChildren(
        line(
          (info.channel || '校园控制台') + profile,
          [
            info.version && 'v' + info.version,
            info.build && '构建 ' + info.build,
            info.installed && '程序文件更新 ' + dates(info.installed),
          ]
            .filter(Boolean)
            .join(' · ')
        ),
        line(
          '当前登录',
          { active: '已确认', expired: '已过期', 'signed-out': '未登录' }[state.health] || '待确认'
        ),
        line('课表与考表', '课表 ' + fmt(stamps.schedule) + ' · 考表 ' + fmt(stamps.exams)),
        btn('导出脱敏诊断', () => {
          const report = {
            version: info.version,
            build: info.build,
            channel: info.channel,
            at: new Date().toISOString(),
            signedIn: state.health === 'active',
            autoSync: !!state.academic?.autoSync,
            http202: state.academic?.http202,
            attemptedAt: state.academic?.attemptedAt,
            nextAt: state.academic?.nextAt,
            modules: Object.fromEntries(
              ['schedule', 'exams', 'power', 'card', 'inbox', 'news'].map((k) => [
                k,
                { updated: stamps[k] || 0, failed: moduleErrors.has(k) },
              ])
            ),
          };
          saveBlob(
            new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
            'campus-diagnostic.json'
          );
        })
      );
      if (!info.protected || !owner) return;
      if (vault?.failed) {
        body.append(help('本机记录已锁定，请检查账号和设备。'));
        return;
      }
      if (!vault) {
        body.append(
          help(
            '启用后，此账号的日程、收藏与偏好移至 Windows 用户保护的加密文件。每天首次保存及手动备份时保留快照，最多七份。换机前请先加密导出。'
          ),
          btn('启用加密存储与自动备份', async (e) => {
            if (vault || openingVault) return;
            const account = owner;
            e.currentTarget.disabled = true;
            vault = { account, rev: '', history: [] };
            if ((await writeProtected(prefs, 'copy')) && owner === account) {
              store(account + '-protected', true);
              localStorage.removeItem(account);
              status.textContent = '已迁移，原浏览器偏好副本已移除。';
            }
            repaint();
          })
        );
      } else {
        body.append(
          line(
            '已启用 Windows 用户加密',
            '最近保存 ' + dates(vault.at),
            btn('立即备份', async () => {
              if (await writeProtected(prefs, 'copy')) repaint();
            })
          )
        );
        for (const at of vault.history)
          body.append(
            line(
              dates(at),
              '本机快照',
              btn('预览恢复', async () => {
                const account = owner;
                try {
                  const d = await apiPost('/api/desktop/vault', { op: 'load', owner: account });
                  if (account !== owner || d.rev !== vault?.rev) return notifyUI('记录已更新，请刷新。');
                  const item = d.history.find((x) => x.at === at)?.prefs;
                  if (
                    !item ||
                    !confirm(
                      '此备份含 ' +
                        (item.tasks?.length || 0) +
                        ' 项日程、' +
                        (item.saved?.length || 0) +
                        ' 条收藏。恢复将替换当前偏好和规划，并先备份当前版本。'
                    )
                  )
                    return;
                  if ((await writeProtected(prefs, 'copy')) && (await writeProtected(item))) {
                    location.reload();
                  }
                } catch {
                  notifyUI('快照暂不可用，请刷新。');
                }
              })
            )
          );
      }
    };
    repaint();
    area.append(body, status);
    return area;
  }
  function archiveCenter() {
    const area = el('details', { className: 'desk-box desk-sensitive' }, [
      node('summary', '按学期查看本机档案'),
    ]);
    const body = box('');
    area.append(body);
    area.ontoggle = async () => {
      if (!area.open) return;
      const account = owner;
      body.replaceChildren(help('正在读取本机档案…'));
      try {
        const record = state.mode
          ? { schedules: [], exams: [], grades: [] }
          : await apiPost('/api/archive', { owner });
        if (account !== owner) return;
        body.replaceChildren(help('只列出本账号已保存的学期。成绩需在成绩页主动归档，课表、考表随同步保存。'));
        for (const s of record.schedules)
          body.append(
            archiveList(
              (s.semesterLabel || s.semesterId) + ' · 课表',
              s.syncedAt,
              s.courses.map((c) =>
                line(
                  c.courseName,
                  [
                    c.teacher,
                    c.room,
                    c.weeksText,
                    ...c.slots.map(
                      (k) => '周' + k.dayOfWeek + ' ' + k.startSection + '–' + k.endSection + '节'
                    ),
                  ].join(' · ')
                )
              )
            )
          );
        for (const s of record.exams)
          body.append(
            archiveList(
              (record.schedules.find((a) => a.semesterId === s.semesterId)?.semesterLabel || s.semesterId) +
                ' · 考试 ' +
                s.examType,
              s.syncedAt,
              s.exams.map((c) => line(c.courseName, [c.date, c.timeRange, c.address].join(' · ')))
            )
          );
        for (const s of record.grades || [])
          body.append(
            archiveList(
              s.term + ' · 成绩',
              s.at,
              s.rows.map((c) => line(c[0], c[1] + ' 学分 · 成绩 ' + c[2] + ' · 绩点 ' + c[3]))
            )
          );
      } catch {
        body.replaceChildren(help('暂时无法读取，请检查登录状态。'));
      }
    };
    return area;
  }
  function archiveList(name, at, rows) {
    return el('details', { className: 'desk-box' }, [
      node('summary', name + ' · ' + rows.length + ' 条 · ' + fmt(at)),
      ...rows,
    ]);
  }
`;
