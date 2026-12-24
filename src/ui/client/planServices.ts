type RequestData = <T>(path: string) => Promise<T>;
type Course = {
  id?: string;
  name?: string;
  semester?: string;
  instructors?: string[];
  courseCode?: string;
  credit?: number | null;
  department?: string;
};
type Assignment = { title?: string; courseName?: string; endTime?: string; isLocked?: boolean };
type Flow = { title?: string; appName?: string; department?: string; nodeName?: string; updated?: string; statusCode?: number };
type Annotation = { date: string; shortDesc?: string; longDesc?: string; isHoliday?: boolean };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, ...children: (string | Node)[]) {
  const node = document.createElement(tag);
  node.className = cls;
  node.append(...children);
  return node;
}

function glyph(name: string) {
  return document.querySelector<HTMLTemplateElement>('#icon-' + name)!.content.cloneNode(true);
}

function action(label: string, fn: () => void, cls = 'btn') {
  const button = make('button', cls, label);
  button.type = 'button';
  button.addEventListener('click', fn);
  return button;
}

const empty = (message: string) => make('p', 'service-empty', glyph('info'), message);
const describe = (error: unknown) => error instanceof Error ? error.message : '请稍后重试';

// Keep the previous result visible if a manual refresh or page request fails.
function panel(id: string) {
  const root = document.getElementById('plan-' + id)!;
  const refresh = root.querySelector<HTMLButtonElement>('.service-cover button')!;
  const body = root.querySelector<HTMLElement>('.service-results')!;
  const status = root.querySelector<HTMLElement>('.service-status')!;
  refresh.disabled = false;
  async function load(label: string, work: () => Promise<void>) {
    if (refresh.disabled) return;
    refresh.disabled = true;
    refresh.setAttribute('aria-busy', 'true');
    status.classList.remove('has-error');
    status.textContent = label;
    try {
      await work();
      status.textContent = '';
    } catch (error) {
      status.classList.add('has-error');
      status.textContent = describe(error) + (body.childElementCount ? ' 仍显示上次结果。' : '');
    } finally {
      refresh.removeAttribute('aria-busy');
      refresh.disabled = false;
    }
  }
  return { body, refresh, load };
}

function courseTile(item: Course, index: number) {
  const teachers = Array.isArray(item.instructors) ? item.instructors.filter(Boolean).join('、') : '';
  const title = make('h3', '', item.name || '未命名课程');
  const info = make('div', 'mooc-info', title, make('p', '', glyph('person'), teachers || '教师未公布'));
  const tile = make('article', 'mooc-course c' + (index % 4 + 1),
    make('i', '', glyph(['book', 'cap', 'layers', 'bulb'][index % 4]!)), info);
  const foot = make('div', 'mooc-foot', make('span', '', item.semester || '学期未公布'));
  if (item.credit != null && Number.isFinite(item.credit)) foot.append(make('b', '', item.credit + ' 学分'));
  if (item.department || item.courseCode) {
    info.append(make('p', '', [item.department, item.courseCode].filter(Boolean).join(' · ')));
  }
  tile.append(foot);
  return tile;
}

function assignmentRow(item: Assignment) {
  const copy = make('div', '', make('h3', '', item.title || '未命名待办'), make('p', '', item.courseName || ''));
  if (item.isLocked) copy.append(make('span', 'service-chip', '已锁定'));
  return make('article', 'service-row', make('i', '', glyph('tasks')), copy,
    make('span', 'service-chip deadline', item.endTime ? '截止 ' + item.endTime : '未注明截止时间'));
}

function mountMooc(request: RequestData) {
  const { refresh, body, load } = panel('mooc');
  const limit = 20;
  const preview = 6;
  let page = 1;
  let more = false;
  let expanded = false;
  let courses: Course[] = [];
  let todos: Assignment[] = [];
  let courseError = '';
  let todoError = '';
  const query = make('input', '');
  query.type = 'search';
  query.placeholder = '搜索课程、教师或课程号';
  query.setAttribute('aria-label', '搜索已加载的课程、教师或课程号');
  const filter = make('label', 'mooc-query', glyph('search'), query);
  const results = make('div', 'mooc-results');
  const courseList = make('div', 'mooc-grid');
  const tasks = make('div', 'mooc-tasks');
  const listTab = action('我的课程', () => choose(false));
  const todoTab = action('课程待办', () => choose(true));
  const tabs = make('div', 'switch mooc-tabs', listTab, todoTab);
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', '成电学堂内容');
  const toolbar = make('div', 'mooc-toolbar', tabs, filter);
  const count = make('span', '');
  const pending = make('span', '');
  listTab.append(count);
  todoTab.append(pending);
  const alert = make('p', 'mooc-warning');
  alert.setAttribute('role', 'status');
  function choose(showTodos: boolean) {
    listTab.setAttribute('aria-pressed', String(!showTodos));
    todoTab.setAttribute('aria-pressed', String(showTodos));
    tasks.hidden = !showTodos;
    filter.hidden = results.hidden = showTodos;
  }
  function renderCourses() {
    const key = query.value.trim().toLowerCase();
    const rows = courses.filter(c => !key || [c.name, c.courseCode, ...(c.instructors ?? [])]
      .some(s => s?.toLowerCase().includes(key)));
    count.textContent = courseError ? '—' : String(courses.length);
    courseList.replaceChildren(...(expanded || key ? rows : rows.slice(0, preview)).map(courseTile));
    results.replaceChildren(courseList);
    if (!rows.length) results.append(empty(courseError || (key ? '已加载的课程中没有匹配项' : '暂无课程记录')));
    if (!key && courses.length > preview) {
      const toggle = action(expanded ? '收起课程' : `展开其余 ${courses.length - preview} 门课程`, () => {
        expanded = !expanded;
        renderCourses();
        if (!expanded) toolbar.scrollIntoView({ block: 'nearest' });
        results.querySelector<HTMLButtonElement>('.mooc-toggle')?.focus({ preventScroll: true });
      }, 'btn mooc-toggle');
      toggle.setAttribute('aria-expanded', String(expanded));
      results.append(toggle);
    }
    if (more && (expanded || key)) results.append(action('加载下一页课程', () => {
      void load('正在加载更多课程…', async () => {
        const next = await getPage(page + 1);
        const known = new Set(courses.map(c => c.id).filter(Boolean));
        const added = next.filter(c => !c.id || !known.has(c.id));
        courses.push(...added);
        page++;
        more = added.length > 0 && next.length === limit && page < 100;
        expanded = true;
        renderCourses();
      });
    }));
  }
  async function getPage(n: number) {
    const data = await request<{ courses: Course[] }>(`/api/campus/mooc-courses?limit=${limit}&page=${n}`);
    if (!Array.isArray(data.courses)) throw new Error('学堂暂未返回课程列表');
    return data.courses;
  }
  query.addEventListener('input', renderCourses);
  choose(false);
  refresh.onclick = () => load('正在同步课程与待办…', async () => {
    const [list, assignments] = await Promise.allSettled([
      getPage(1),
      request<{ todos: Assignment[] }>('/api/campus/mooc-todos').then(data => {
        if (!Array.isArray(data.todos)) throw new Error('学堂暂未返回待办列表');
        return data.todos;
      }),
    ]);
    if (list.status === 'rejected' && assignments.status === 'rejected') throw list.reason;
    courseError = list.status === 'rejected' ? '课程同步失败，' + describe(list.reason) : '';
    todoError = assignments.status === 'rejected' ? '待办同步失败，' + describe(assignments.reason) : '';
    courses = list.status === 'fulfilled' ? list.value : [];
    todos = assignments.status === 'fulfilled' ? assignments.value : [];
    page = 1;
    expanded = false;
    more = courses.length === limit;
    pending.textContent = todoError ? '—' : String(todos.length);
    tasks.replaceChildren(...todos.map(assignmentRow));
    if (!todos.length) tasks.append(empty(todoError || '暂时没有待办任务'));
    alert.textContent = courseError || todoError;
    if (alert.textContent) choose(!!courseError);
    body.replaceChildren(toolbar, alert, results, tasks);
    renderCourses();
  });
}

function mountFlows(request: RequestData) {
  const { refresh, body, load } = panel('flows');
  const limit = 10;
  function show(page: number) {
    return load('正在查询办事进度…', async () => {
      const data = await request<{ items: Flow[]; total: number }>(`/api/campus/flows?limit=${limit}&page=${page}`);
      if (!Array.isArray(data.items)) throw new Error('办事大厅暂未返回流程列表');
      if (!data.items.length) {
        if (page > 1) throw new Error('该页暂无记录，请重新查询。');
        body.replaceChildren(empty('暂无办事大厅流程记录'));
        return;
      }
      const total = data.total || data.items.length;
      const pages = Math.min(200, Math.ceil(total / limit));
      const bar = make('div', 'flow-bar', make('strong', '', `我的申请 · ${total} 项`));
      const rows = make('div', 'flow-list');
      for (const item of data.items) {
        const done = item.statusCode === 1;
        const row = make('article', 'service-row', make('i', '', glyph(done ? 'check' : 'history')),
          make('div', '', make('h3', '', item.title || item.appName || '办事申请'),
            make('p', '', [item.department, item.nodeName, item.updated].filter(Boolean).join(' · '))),
          make('span', 'service-chip', done ? '已完结' : '办理中'));
        row.classList.toggle('is-done', done);
        rows.append(row);
      }
      if (pages > 1) {
        const prev = action('上一页', () => show(page - 1));
        const next = action('下一页', () => show(page + 1));
        prev.disabled = page === 1;
        next.disabled = page === pages;
        bar.append(prev, make('span', '', `${page} / ${pages}`), next);
      }
      body.replaceChildren(bar, rows);
    });
  }
  refresh.onclick = () => show(1);
}

// Only coalesce consecutive days with the same portal text and the same flag.
// The absence of a holiday flag is not evidence of a make-up workday.
function groupDays(items: Annotation[]) {
  const groups: Array<{ start: string; end: string; label: string; detail: string; tone: string }> = [];
  for (const item of items) {
    const short = item.shortDesc?.trim();
    const long = item.longDesc?.trim();
    const label = short || long || (item.isHoliday ? '休息' : '校历未注明安排');
    const detail = long && long !== label ? long : '';
    const tone = (short || long ? 'named' : 'plain') + (item.isHoliday ? ' rest' : '');
    const last = groups.at(-1);
    if (last && last.label === label && last.detail === detail && last.tone === tone &&
        Date.parse(item.date) - Date.parse(last.end) === 86400000) {
      last.end = item.date;
    } else {
      groups.push({ start: item.date, end: item.date, label, detail, tone });
    }
  }
  return groups;
}

function mountCalendar(request: RequestData) {
  const { refresh, body, load } = panel('official');
  const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  let month = today().slice(0, 7);
  const heading = make('strong', '');
  heading.setAttribute('aria-live', 'polite');
  const step = (direction: number) => {
    const date = new Date(month + '-01T00:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + direction);
    return show(date.toISOString().slice(0, 7));
  };
  const prev = action('上月', () => step(-1));
  const next = action('下月', () => step(1));
  const reset = action('本月', () => show(today().slice(0, 7)));
  const nav = make('div', 'official-nav', heading, prev, next, reset);
  const grid = make('div', 'official-grid');
  const notes = make('div', 'official-notes');
  notes.setAttribute('aria-live', 'polite');
  const layout = make('div', 'official-month', make('div', '', nav, grid), notes);

  function show(target: string) {
    return load('正在查询官方校历…', async () => {
      const start = target + '-01';
      const from = new Date(start + 'T00:00:00Z');
      const end = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      const data = await request<{items: Annotation[]}>(`/api/campus/calendar-holidays?start=${start}&end=${end}`);
      if (!Array.isArray(data.items)) throw new Error('融合门户暂未返回校历');
      const items = data.items.filter(i => i?.date >= start && i.date <= end && /^\d{4}-\d\d-\d\d$/.test(i.date))
        .sort((a, b) => a.date.localeCompare(b.date));
      const groups = groupDays(items);
      month = target;
      heading.textContent = from.getUTCFullYear() + ' 年 ' + (from.getUTCMonth() + 1) + ' 月';
      reset.disabled = month === today().slice(0, 7);
      if (!layout.isConnected) body.replaceChildren(layout);
      const title = make('span', '');
      const all = action('查看全部', () => select(''), 'link');
      notes.replaceChildren(make('h3', '', title, all));
      const dates = new Set(items.map(i => i.date));
      const entries = make('div', 'official-list');
      notes.append(entries);
      if (!items.length) entries.append(empty('本月暂无校历标注'));
      for (const group of groups) {
        const first = Number(group.start.slice(-2));
        const last = Number(group.end.slice(-2));
        const when = (first === last ? first : first + '–' + last) + ' 日';
        const copy = make('div', '', make('strong', '', group.label));
        if (group.detail) copy.append(make('p', '', group.detail));
        entries.append(make('div', 'official-entry ' + group.tone, make('b', '', when), copy));
      }
      function select(date: string) {
        title.textContent = date ? Number(date.slice(5, 7)) + ' 月 ' + Number(date.slice(-2)) + ' 日' : '本月标注';
        all.hidden = !date;
        for (const button of grid.querySelectorAll('button')) {
          button.setAttribute('aria-pressed', String(date === button.dataset.date));
        }
        groups.forEach((group, i) => {
          const row = entries.children[i] as HTMLElement;
          row.hidden = !!date && (date < group.start || date > group.end);
        });
      }
      grid.replaceChildren(...Array.from('一二三四五六日', d => make('b', '', d)));
      for (let i = 0; i < (from.getUTCDay() + 6) % 7; i++) grid.append(make('span', ''));
      for (let day = 1; day <= Number(end.slice(-2)); day++) {
        const date = month + '-' + String(day).padStart(2, '0');
        const cell: HTMLElement = dates.has(date)
          ? action(String(day), () => select(cell.getAttribute('aria-pressed') === 'true' ? '' : date), 'marked')
          : make('span', '', String(day));
        if (cell instanceof HTMLButtonElement) {
          const matches = groups.filter(g => date >= g.start && date <= g.end);
          cell.dataset.date = date;
          cell.className = 'marked ' + matches[0]!.tone;
          cell.setAttribute('aria-label', date + ' ' + matches.map(g => g.label).join('、'));
        }
        if (date === today()) cell.setAttribute('aria-current', 'date');
        grid.append(cell);
      }
      select('');
    });
  }
  refresh.onclick = () => show(month);
}

export function mountPlanServices(request: RequestData) {
  mountMooc(request);
  mountFlows(request);
  mountCalendar(request);
}
