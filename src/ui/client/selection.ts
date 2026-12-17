import { planCourses, type PlannerInput } from '../../modules/course-planner.js';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function initSelection(offline = false) {
  const open = document.getElementById('openSelection');
  if (!open) return;
  const dialog = el('dialog');
  dialog.id = 'selectionDialog';
  dialog.setAttribute('aria-label', '选课规划');
  const bar = el('header'),
    pane = el('div'),
    summary = el('div'),
    notice = el('p');
  const choices = el('div'),
    grid = el('div'),
    compare = el('div');
  pane.className = 'desk-sensitive';
  notice.setAttribute('role', 'status');
  const week = el('select');
  week.setAttribute('aria-label', '教学周');
  const input = el('input');
  input.type = 'file';
  input.accept = '.json';
  input.hidden = true;
  const action = (label: string, run: () => void) => {
    const button = el('button', label);
    button.type = 'button';
    button.className = 'desk-btn';
    button.onclick = run;
    return button;
  };
  const save = action('导出方案', () => {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
    a.download = 'plan.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
  const reset = action('还原', () => load(original));
  bar.append(
    el('h2', '选课规划'),
    action('导入 JSON', () => input.click()),
    reset,
    save,
    action('关闭', () => dialog.close()),
  );
  const when = el('h3', '每周课表　');
  when.append(week);
  pane.append(summary, choices, compare, when, grid);
  dialog.append(
    bar,
    input,
    notice,
    pane,
    el('small', '仅在本页试排，不提交教务系统。本机保存按登录账号隔离。关闭前请保存或导出。'),
  );
  document.body.append(dialog);

  let plan: PlannerInput, original: unknown;
  const showError = (err: unknown) => {
    notice.textContent = err instanceof Error ? err.message : '读取失败，请检查方案';
    persist.disabled = save.disabled = true;
  };
  function table(head: string[], rows: (string | HTMLElement)[][]) {
    const t = el('table'),
      h = t.createTHead().insertRow(),
      b = t.createTBody();
    for (const text of head) h.append(el('th', text));
    for (const row of rows) {
      const tr = b.insertRow();
      for (const v of row) tr.insertCell().append(v);
    }
    return t;
  }
  function calendar() {
    const cells = Array.from({ length: 12 }, (_, j) => [
      String(j + 1),
      ...Array.from({ length: 7 }, (_, i) => {
        const active = plan.courses.filter((c) =>
          c.slots.some(
            (s) =>
              s.day === i + 1 && s.weeks.includes(Number(week.value)) && s.start <= j + 1 && s.end >= j + 1,
          ),
        );
        const cell = el('span', active.map((c) => c.name).join(' / '));
        if (active.length) cell.className = active.length > 1 ? 'clash' : 'lesson';
        cell.title = active.map((c) => c.id + ' ' + c.teacher).join(' / ');
        return cell;
      }),
    ]);
    grid.replaceChildren(table(['节次', ...'一二三四五六日'], cells));
  }
  week.onchange = calendar;
  function update() {
    try {
      const p = planCourses(plan);
      persist.disabled = save.disabled = false;
      summary.replaceChildren(
        ...[
          p.credits + ' / ' + p.creditLimit + ' 学分',
          ...p.budgets.map((b) => b.platform + ' 平台 ' + b.used + '/100'),
          p.gapSections + ' 节空档',
        ].map((x) => el('strong', x)),
      );
      const names = (ids: string[]) =>
        ids.map((id) => p.selections.find((c) => c.id === id)?.name || id).join('、');
      notice.textContent = [
        p.overLimit ? '学分超限' : '',
        p.conflicts.length
          ? p.conflicts
              .map(
                (x) =>
                  x.kind + '冲突 · ' + names(x.ids) + (x.weeks ? ' 第 ' + x.weeks.join('、') + ' 周' : ''),
              )
              .join('；')
          : '已知时段无冲突',
        p.unknownSchedule.length ? '待排时间 · ' + names(p.unknownSchedule) : '',
        p.unknownExams.length ? p.unknownExams.length + ' 门考试时间待核' : '',
      ]
        .filter(Boolean)
        .join('　');
      const results = choices.querySelectorAll('output');
      p.selections.forEach((s, i) => {
        results[i]!.textContent = String(s.weight ?? '—');
      });
      compare.replaceChildren();
      if (p.alternatives.length) {
        compare.append(el('h3', '备选班 · 单独替换后的全学期统计'));
        for (const a of p.alternatives) {
          const candidate = a.candidate!;
          const line = el('p');
          line.append(
            action('试换 ' + candidate.id, () => {
              const alt = plan.alternatives!.find((x) => x.id === candidate.id)!;
              const cur = plan.courses.find((x) => x.id === a.replaces)!;
              const prior = {
                id: cur.id,
                teacher: cur.teacher,
                slots: cur.slots,
                ...(cur.exam ? { exam: cur.exam } : {}),
              };
              delete cur.exam;
              Object.assign(cur, {
                id: alt.id,
                teacher: alt.teacher,
                slots: alt.slots,
                ...(alt.exam ? { exam: alt.exam } : {}),
              });
              plan.alternatives![plan.alternatives!.indexOf(alt)] = prior;
              render();
            }),
            '　' +
              candidate.teacher +
              ' · ' +
              a.conflicts.length +
              ' 项冲突 · ' +
              a.occupiedDays +
              ' 天有课 · ' +
              a.gapSections +
              ' 节空档',
          );
          compare.append(line);
        }
      }
      calendar();
    } catch (err) {
      showError(err);
      summary.replaceChildren();
      compare.replaceChildren();
      choices.querySelectorAll('output').forEach((x) => (x.textContent = '—'));
    }
  }
  function render() {
    pane.hidden = false;
    reset.disabled = !original;
    const current = week.value;
    week.replaceChildren();
    const weeks = Math.max(
      16,
      ...plan.courses.map((c) => c.slots.reduce((m, s) => Math.max(m, ...s.weeks), 0)),
    );
    for (let w = 1; w <= weeks; w++) week.add(new Option('第 ' + w + ' 周', String(w)));
    if (current && Number(current) <= weeks) week.value = current;
    choices.replaceChildren(
      table(
        ['课程', '教师', '课序号', '平台', '锁定分', '分配', '历史最低分范围', ''],
        plan.courses.map((c) => {
          const edit = el('input');
          edit.type = 'number';
          edit.min = '0';
          edit.max = '100';
          edit.placeholder = '自动';
          edit.setAttribute('aria-label', c.name + '锁定权重');
          edit.value = c.weight === undefined ? '' : String(c.weight);
          edit.oninput = () => {
            if (edit.value === '' && !edit.validity.badInput) delete c.weight;
            else {
              delete c.priority;
              c.weight = edit.valueAsNumber;
            }
            update();
          };
          const records = (plan.history ?? []).filter(
            (h) => h.id.split('.')[0] === c.id.split('.')[0] && h.teacher === c.teacher,
          );
          const scores = records.map((h) => h.minimum);
          const info = el('details');
          info.append(el('summary', [...new Set([Math.min(...scores), Math.max(...scores)])].join('–')));
          for (const h of records) info.append(el('div', h.term + ' ' + h.id + ' · ' + h.minimum));
          return [
            c.name,
            c.teacher || '待核',
            c.id,
            c.platform === 'fixed' ? '预排' : c.platform,
            c.platform === 'fixed' ? '—' : edit,
            el('output'),
            scores.length ? info : '未知',
            action('移除', () => {
              plan.courses = plan.courses.filter((x) => x !== c);
              plan.alternatives = (plan.alternatives ?? []).filter(
                (x) => x.id.split('.')[0] !== c.id.split('.')[0],
              );
              if (plan.courses.length) render();
              else {
                pane.hidden = true;
                save.disabled = persist.disabled = true;
                notice.textContent = '草稿已空。';
              }
            }),
          ];
        }),
      ),
    );
    update();
  }
  function load(value: unknown) {
    planCourses(value);
    original = value;
    plan = structuredClone(value) as PlannerInput;
    render();
  }

  let owner = '',
    revision = 0;
  const source = el('div'),
    result = el('div'),
    status = el('p');
  source.className = 'desk-sensitive';
  const term = el('select'),
    keyword = el('input');
  term.setAttribute('aria-label', '教务学期');
  keyword.placeholder = '课程名称';
  const importButton = bar.querySelector('button')!;
  const persist = action('保存到本账号', async () => {
    const snapshot = structuredClone(plan);
    await run(async () => {
      await request('save', snapshot);
      original = snapshot;
      reset.disabled = false;
      status.textContent = '已加密保存到当前账号，未提交选课。';
    });
  });
  bar.insertBefore(persist, save);
  const remove = action('删除本账号草稿', async () => {
    if (!confirm('删除当前账号的本机草稿？不会退选教务系统中的课程。')) return;
    await run(async () => {
      await request('save', null);
      await start();
    });
  });
  dialog.insertBefore(source, notice);
  source.before(status);
  const gate = el('div'),
    localName = el('input'),
    password = el('input');
  let unlocked: { name: string; passphrase: string } | undefined;
  localName.placeholder = '本地档案名';
  password.placeholder = '独立口令（至少 8 位）';
  localName.autocomplete = password.autocomplete = 'off';
  password.type = 'password';
  const localAction = async (
    action: string,
    credentials: { name: string; passphrase: string },
    draft?: unknown,
  ) => {
    const ticket = revision;
    const response = await fetch('/api/local-planner', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'X-Uestc-Ui': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...credentials, draft }),
    });
    const v = await response.json();
    if (ticket !== revision) throw Error('已取消');
    if (!response.ok || !v.ok) throw Error(v.error?.message || '本地操作失败');
    return v.data.draft;
  };
  const localTools = el('div');
  const unlock = (mode: 'open' | 'create') =>
    run(async () => {
      const login = { name: localName.value.trim(), passphrase: password.value };
      password.value = '';
      const draft = await localAction(mode, login);
      if (draft) load(draft);
      unlocked = login;
      owner = 'local';
      gate.hidden = true;
      localTools.hidden = importButton.disabled = false;
      status.textContent = '本机离线档案 · ' + login.name;
      if (!draft) notice.textContent = '当前档案为空，可导入本人 JSON 或手动添加课程。';
    });
  password.onkeydown = (e) => {
    if (e.key === 'Enter') void unlock('open');
  };
  gate.append(
    el('p', '本机离线验证 · 首次使用请创建档案。请勿使用学校密码，遗失口令无法恢复。'),
    localName,
    password,
    action('解锁', () => void unlock('open')),
    action('创建本地档案', () => void unlock('create')),
  );
  const title = el('input'),
    id = el('input'),
    credits = el('input'),
    platform = el('select');
  title.placeholder = '课程名称';
  id.placeholder = '课序号';
  credits.type = 'number';
  credits.placeholder = '学分';
  credits.step = '0.5';
  for (const v of ['A', 'B', 'C', 'fixed']) platform.add(new Option(v === 'fixed' ? '预排' : v, v));
  localTools.append(
    title,
    id,
    credits,
    platform,
    action('加入草稿', () => {
      const next = {
        ...plan,
        courses: [
          ...plan.courses,
          {
            id: id.value.trim(),
            name: title.value.trim(),
            credits: credits.value === '' ? NaN : Number(credits.value),
            platform: platform.value,
            teacher: '',
            slots: [],
          },
        ],
      };
      try {
        planCourses(next);
        plan = next;
        render();
        title.value = id.value = credits.value = '';
      } catch {
        status.textContent = '请检查课程名称、课序号、学分和重复项';
      }
    }),
    action('锁定', () => void start()),
  );
  if (offline) {
    persist.textContent = '保存到本机';
    remove.textContent = '清空本地草稿';
    dialog.insertBefore(gate, source);
    dialog.insertBefore(localTools, source);
  }
  function clear() {
    unlocked = undefined;
    localName.value = password.value = title.value = id.value = credits.value = '';
    localTools.hidden = gate.hidden = true;
    revision++;
    owner = '';
    original = undefined;
    plan = { courses: [] };
    for (const node of [term, summary, choices, grid, compare, result, week]) node.replaceChildren();
    input.value = keyword.value = notice.textContent = status.textContent = '';
    pane.hidden =
      source.hidden =
      save.disabled =
      reset.disabled =
      persist.disabled =
      importButton.disabled =
        true;
  }
  async function request(op: string, body?: unknown) {
    const ticket = revision;
    if (offline) {
      if (!unlocked) throw Error('请先解锁本地档案');
      if (op === 'check') return { owner };
      if (op === 'save') {
        await localAction('save', unlocked, body);
        return { owner };
      }
      throw Error('离线模式不能查询学校服务');
    }
    const r = await fetch('/api/selection?op=' + op, {
      cache: 'no-store',
      headers: { 'X-Selection-Owner': owner, 'X-Uestc-Ui': '1', 'Content-Type': 'application/json' },
      ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const v = await r.json();
    if (ticket !== revision) throw Error('已取消');
    if (!r.ok || !v.ok) {
      const message = v.error?.message || '教务查询失败';
      if (r.status === 401 || v.error?.kind === 'unauthenticated' || op === 'check') {
        clear();
        status.textContent = '请先验证当前账号，再打开选课规划。';
      }
      throw Error(message);
    }
    return v.data;
  }
  async function run(fn: () => Promise<void>) {
    const ticket = revision;
    status.textContent = '正在读取…';
    try {
      await fn();
      if (ticket === revision && status.textContent === '正在读取…') status.textContent = '';
    } catch (err) {
      if (ticket === revision) status.textContent = err instanceof Error ? err.message : '读取失败';
    }
  }
  async function start() {
    clear();
    if (offline) {
      gate.hidden = false;
      localName.focus();
      return;
    }
    await run(async () => {
      const data = await request('open');
      if (!data?.owner) throw Error('请在正式控制台登录后使用');
      owner = data.owner;
      source.hidden = importButton.disabled = false;
      if (data.draft) load(data.draft);
      else notice.textContent = '本账号没有已保存的方案。可查课添加，或手动导入自己的 JSON。';
      const terms = await request('terms');
      term.replaceChildren(...terms.map((t: { id: string; label: string }) => new Option(t.label, t.id)));
      term.prepend(new Option('请选择学期', ''));
      term.value = '';
    });
  }
  function lookup(op: string) {
    if (op !== 'plan' && !term.value) {
      status.textContent = '请先选择学期';
      return;
    }
    if (op === 'courses' && !keyword.value.trim()) {
      status.textContent = '请输入课程名称';
      return;
    }
    result.replaceChildren();
    const selected = term.value;
    void run(async () => {
      const data = await request(
        op + '&term=' + encodeURIComponent(selected) + '&keyword=' + encodeURIComponent(keyword.value.trim()),
      );
      if (selected !== term.value) return;
      if (op === 'plan') {
        const s = data.summary;
        result.replaceChildren(
          el(
            'p',
            (s.major || '培养方案') +
              ' · 已获 ' +
              (s.earnedCredits ?? '待核') +
              ' / ' +
              (s.requiredCredits ?? '待核') +
              ' 学分',
          ),
          table(
            ['模块', '要求', '已获', '缺口'],
            data.groups.map((g: Record<string, string>) => [
              g.title,
              g.requiredCredits,
              g.earnedCredits,
              g.gapNote,
            ]),
          ),
        );
        return;
      }
      if (op === 'compare') {
        result.replaceChildren(
          el('p', '个人已排课表 · 不代表可选班级'),
          table(
            ['课程', '课序号', '教师', '时间'],
            data.courses.map(
              (c: {
                courseName: string;
                courseId: string;
                teacher: string;
                weeksText: string;
                slots: { dayOfWeek: number; startSection: number; endSection: number }[];
              }) => [
                c.courseName,
                c.courseId,
                c.teacher,
                c.weeksText +
                  ' ' +
                  c.slots
                    .map((x) => '周' + x.dayOfWeek + ' ' + x.startSection + '–' + x.endSection + '节')
                    .join('、'),
              ],
            ),
          ),
        );
        return;
      }
      result.replaceChildren(
        el('p', '全校开课记录 · 请核对限选资格和平台。新增班次未核实的时间不参与冲突检查。'),
        table(
          ['课程', '课序号', '教师', '时间', '平台', ''],
          data.items.map((c: Record<string, string>) => {
            const platform = el('select');
            for (const label of ['请选择', 'A', 'B', 'C', 'fixed'])
              platform.add(new Option(label === 'fixed' ? '预排' : label, label));
            return [
              c.courseName,
              c.courseNo,
              c.teacher,
              c.schedule,
              platform,
              action('加入草稿', () => {
                if (!owner || platform.selectedIndex < 1) {
                  status.textContent = '请选择平台';
                  return;
                }
                if (!c.credits?.trim() || !c.courseNo) {
                  status.textContent = '学分或课序号缺失';
                  return;
                }
                const item = {
                  id: c.courseNo,
                  name: c.courseName || '',
                  credits: Number(c.credits),
                  teacher: c.teacher || '',
                  platform: platform.value,
                  slots: [],
                };
                const next = { ...plan, courses: [...plan.courses, item] };
                try {
                  planCourses(next);
                  plan = next;
                  render();
                  status.textContent = '已加入试排，时间待核。';
                } catch {
                  status.textContent = '请检查是否重复、课号或学分是否完整';
                }
              }),
            ];
          }),
        ),
      );
    });
  }
  source.append(
    action('修读进度', () => lookup('plan')),
    term,
    action('个人课表', () => lookup('compare')),
    keyword,
    action('查全校开课', () => lookup('courses')),
    remove,
    result,
  );
  if (offline) localTools.append(remove);
  term.onchange = () => result.replaceChildren();
  open.onclick = () => {
    dialog.showModal();
    void start();
  };
  dialog.onclose = () => {
    if (!dialog.open) clear();
  };
  window.addEventListener('pagehide', clear);
  document.addEventListener('selection-reset', () => {
    if (offline) return;
    clear();
    if (dialog.open) dialog.close();
  });
  let checking = false;
  async function checkOwner() {
    if (offline || !owner || checking || !dialog.open) return;
    checking = true;
    const ticket = revision;
    try {
      await request('check');
    } catch {
      if (ticket === revision) {
        clear();
        status.textContent = '无法核实账号，请重新打开。';
      }
    } finally {
      checking = false;
    }
  }
  window.addEventListener('focus', () => void checkOwner());
  setInterval(() => void checkOwner(), 3000);
  input.onchange = async () => {
    const file = input.files?.[0],
      ticket = revision;
    if (!file || !owner) return;
    try {
      if (file.size > 1048576) throw Error();
      const value = JSON.parse(await file.text());
      await request('check');
      if (ticket === revision) load(value);
    } catch {
      if (ticket === revision) notice.textContent = '无法导入，请检查格式和权重。';
    }
    input.value = '';
  };
  clear();
}
