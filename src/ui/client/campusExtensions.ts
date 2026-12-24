import { isSessionInactive, type SessionHealth } from './sessionGuard.js';

interface UiEnvelope<T = unknown> {
  ok?: boolean;
  data?: T;
  error?: { message?: string };
}

interface NoticeRow {
  id: string;
  source?: string;
  title: string;
  publishTime?: string;
  originalUrl?: string;
}

interface NoticeDetailPart {
  type?: string;
  text?: string;
  href?: string;
  url?: string;
  name?: string;
}

interface CampusHostBridge {
  api: (path: string, init?: RequestInit) => Promise<UiEnvelope<unknown>>;
  health?: SessionHealth | string;
  showNoticeModal?: (title: string, meta: string, parts: NoticeDetailPart[], url?: string) => void;
}

type BadgeTone = 'ok' | 'warn' | 'info';

interface SeatNode {
  id?: number;
  name?: string;
  totalCount?: number;
  remainCount?: number;
  occupiedCount?: number;
  occupancyPct?: number;
  children?: SeatNode[];
}

interface SeatsPayload {
  totalSeats?: number;
  remainSeats?: number;
  occupancyPct?: number;
  campuses?: SeatNode[];
}

interface RoomsPayload {
  count?: number;
  rooms?: Array<{ kindId?: number; kindName?: string; kindClass?: number; kindProp?: number }>;
}

interface ElectLogPayload {
  semesterId?: string;
  count?: number;
  items?: Array<{
    courseNo?: string;
    courseName?: string;
    round?: string;
    action?: string;
    mode?: string;
    studyType?: string;
    operatedAt?: string;
  }>;
}

interface RestudyPayload {
  semesterId?: string;
  count?: number;
  items?: Array<{
    semester?: string;
    courseCode?: string;
    courseName?: string;
    appliedAt?: string;
    status?: string;
  }>;
}

interface PaymentPayload {
  arrears?: string;
  aidAmount?: string;
  totalAmount?: string;
  hasArrears?: boolean;
}

interface CalendarPayload {
  startDate?: string;
  endDate?: string;
  count?: number;
  items?: Array<{ date?: string; shortDesc?: string; longDesc?: string; isHoliday?: boolean }>;
}

interface ResourcesPayload {
  page?: number;
  limit?: number;
  count?: number;
  items?: Array<{ id?: string; name?: string; url?: string }>;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clearNode(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function setStatusText(box: HTMLElement, text: string, isError = false): void {
  clearNode(box);
  const p = el('p', isError ? 'muted desk-error' : 'muted', text);
  box.appendChild(p);
}

function appendKvRow(parent: HTMLElement, label: string, value: string): void {
  const row = el('div', 'desk-row');
  const k = el('span', 'desk-key', label);
  const v = el('span', 'desk-val', value || '—');
  row.appendChild(k);
  row.appendChild(v);
  parent.appendChild(row);
}

function createExtCard(titleText: string, subtitleText: string, btnText: string): {
  card: HTMLElement;
  btn: HTMLButtonElement;
  body: HTMLElement;
} {
  const card = el('section', 'card desk-card');
  const head = el('div', 'card-head');
  const left = el('div');
  left.appendChild(el('h3', 'card-title', titleText));
  if (subtitleText) left.appendChild(el('p', 'card-sub', subtitleText));
  const btn = el('button', 'btn btn-ghost btn-sm', btnText);
  btn.type = 'button';
  head.appendChild(left);
  head.appendChild(btn);
  const body = el('div', 'desk-body');
  card.appendChild(head);
  card.appendChild(body);
  return { card, btn, body };
}

function getBridge(): CampusHostBridge | null {
  const w = window as unknown as {
    __uestcApi?: (path: string, init?: RequestInit) => Promise<UiEnvelope<unknown>>;
    __uestcState?: { health?: SessionHealth | string };
  };
  if (typeof w.__uestcApi !== 'function') return null;
  return {
    api: w.__uestcApi,
    health: w.__uestcState?.health,
  };
}

function renderListItems(
  body: HTMLElement,
  rows: Array<{ title: string; meta: string; badge?: string; onClick?: () => void }>,
  emptyText: string
): void {
  clearNode(body);
  if (!rows.length) {
    setStatusText(body, emptyText);
    return;
  }
  const list = el('div', 'desk-list');
  for (const row of rows) {
    const item = el('div', 'desk-item');
    const top = el('div', 'desk-item-top');
    const titleNode = row.onClick ? el('button', 'desk-link-btn', row.title) : el('span', 'desk-item-title', row.title);
    if (row.onClick && titleNode instanceof HTMLButtonElement) {
      titleNode.type = 'button';
      titleNode.addEventListener('click', row.onClick);
    }
    top.appendChild(titleNode);
    if (row.badge) top.appendChild(el('span', 'pill', row.badge));
    item.appendChild(top);
    if (row.meta) item.appendChild(el('div', 'muted', row.meta));
    list.appendChild(item);
  }
  body.appendChild(list);
}

function renderNoticeFeedCard(
  mount: HTMLElement,
  title: string,
  subtitle: string,
  endpoint: string,
  label: string,
  emptyText: string
): void {
  const { card, btn, body } = createExtCard(title, subtitle, '刷新');
  card.dataset.jumpLabel = label;
  setStatusText(body, '点击「刷新」加载最新校内公告');

  const load = async () => {
    const bridge = getBridge();
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在读取...');
    try {
      const res = await bridge.api(endpoint);
      const data = payloadOf<{ notices?: NoticeRow[]; unavailable?: string[] }>(res);
      const notices = Array.isArray(data?.notices) ? data.notices.slice(0, 12) : [];
      renderListItems(
        body,
        notices.map((n) => ({
          title: n.title,
          meta: [n.source, n.publishTime].filter(Boolean).join(' · '),
          onClick: () => {
            void openDetailPreview(body, n);
          },
        })),
        emptyText
      );
    } catch (err) {
      setStatusText(body, err instanceof Error ? err.message : '加载失败', true);
    } finally {
      btn.disabled = false;
    }
  };

  btn.addEventListener('click', () => {
    void load();
  });
  mount.appendChild(card);
}

async function openDetailPreview(container: HTMLElement, item: NoticeRow): Promise<void> {
  const bridge = getBridge();
  if (!bridge) return;
  const old = container.querySelector('.desk-detail-box');
  if (old) old.remove();
  const box = el('div', 'desk-detail-box');
  const back = el('button', 'desk-btn', '收起正文');
  const origin = document.activeElement;
  back.type = 'button';
  back.addEventListener('click', () => {
    box.remove();
    if (origin instanceof HTMLElement && origin.isConnected) origin.focus();
  });
  box.append(back, el('strong', '', item.title));
  const status = el('p', 'muted', '正在读取正文...');
  box.appendChild(status);
  container.prepend(box);
  back.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
  try {
    const res = await bridge.api(`/api/notice/detail?id=${encodeURIComponent(item.id)}`);
    status.remove();
    const detail = payloadOf<{ parts?: NoticeDetailPart[]; publishTime?: string }>(res);
    const parts = Array.isArray(detail?.parts) ? detail.parts : [];
    if (!parts.length) {
      box.appendChild(el('p', 'muted', '暂无可显示的正文'));
    } else {
      for (const p of parts.slice(0, 12)) {
        const partLink = safeHttpsUrl(p.href ?? p.url);
        if (partLink) {
          const a = el('a', 'desk-ext-link', p.name || p.text || partLink);
          a.href = partLink;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          box.appendChild(a);
        } else if (p.text) {
          box.appendChild(el('p', 'desk-detail-p', p.text));
        }
      }
    }
    const safeOrig = safeHttpsUrl(item.originalUrl);
    if (safeOrig) {
      const orig = el('a', 'desk-ext-link', '打开学校原文页面');
      orig.href = safeOrig;
      orig.target = '_blank';
      orig.rel = 'noopener noreferrer';
      box.appendChild(orig);
    }
  } catch (err) {
    status.textContent = err instanceof Error ? err.message : '读取正文失败';
    status.className = 'muted desk-error';
  }
}

function guardAuthAction(body: HTMLElement): CampusHostBridge | null {
  const bridge = getBridge();
  if (!bridge) return null;
  const w = window as unknown as { __uestcState?: { health?: string } };
  const rawHealth = w.__uestcState?.health ?? bridge.health ?? 'unknown';
  if (rawHealth === 'offline') {
    setStatusText(body, '当前为离线模式，不访问校园在线接口。', true);
    return null;
  }
  const health = rawHealth as SessionHealth;
  if (isSessionInactive(health) || health !== 'active') {
    setStatusText(body, '当前登录态未就绪或已失效，请先在右上角或终端重新登录后再查询。', true);
    return null;
  }
  return bridge;
}

function toCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

function clampPct(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function field(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : '—';
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : '加载失败';
}

/**
 * 兼容两种宿主桥接返回：完整信封 { ok, data } 与已解包的业务负载。
 */
function payloadOf<T>(res: unknown): T | null {
  if (!res || typeof res !== 'object') return null;
  const rec = res as { ok?: unknown; data?: unknown; error?: { message?: string } };
  if ('ok' in rec && typeof rec.ok === 'boolean') {
    if (!rec.ok) {
      throw new Error(rec.error?.message || '请求失败');
    }
    return ('data' in rec ? (rec.data ?? null) : null) as T | null;
  }
  return res as unknown as T;
}

function safeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

async function settle<T>(task: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await task };
  } catch (error) {
    return { ok: false, error };
  }
}

function createProgress(percent: number): HTMLProgressElement {
  const bar = el('progress', 'desk-progress');
  bar.setAttribute('aria-label', '座位占用率');
  bar.max = 100;
  bar.value = clampPct(percent);
  return bar;
}

function createBadge(text: string, tone: BadgeTone = 'info'): HTMLSpanElement {
  const cls =
    tone === 'ok' ? 'desk-badge desk-badge-ok' : tone === 'warn' ? 'desk-badge desk-badge-warn' : 'desk-badge';
  return el('span', cls, text);
}

function appendNote(parent: HTMLElement, text: string, isError = false): void {
  parent.appendChild(el('p', isError ? 'muted desk-error' : 'muted', text));
}

function appendKpiRow(
  parent: HTMLElement,
  items: Array<{ label: string; value: string; badge?: { text: string; tone: BadgeTone } }>
): void {
  if (!items.length) return;
  const row = el('div', 'desk-kpi-row');
  for (const item of items) {
    const cell = el('div', 'desk-kpi');
    cell.appendChild(el('span', 'desk-kpi-label', item.label));
    cell.appendChild(el('strong', 'desk-kpi-val', item.value));
    if (item.badge) cell.appendChild(createBadge(item.badge.text, item.badge.tone));
    row.appendChild(cell);
  }
  parent.appendChild(row);
}

function appendItemList(
  parent: HTMLElement,
  rows: Array<{ title: string; meta?: string; badge?: { text: string; tone: BadgeTone }; tag?: string }>,
  emptyText: string
): void {
  if (!rows.length) {
    appendNote(parent, emptyText);
    return;
  }
  const list = el('div', 'desk-list');
  for (const row of rows) {
    const item = el('div', 'desk-item');
    const top = el('div', 'desk-item-top');
    top.appendChild(el('span', 'desk-item-title', row.title));
    if (row.badge) top.appendChild(createBadge(row.badge.text, row.badge.tone));
    if (row.tag) top.appendChild(el('span', 'desk-tag', row.tag));
    item.appendChild(top);
    if (row.meta) item.appendChild(el('div', 'muted', row.meta));
    list.appendChild(item);
  }
  parent.appendChild(list);
}

function appendSeatNode(parent: HTMLElement, node: SeatNode, depth: number): void {
  if (!node || typeof node !== 'object') return;
  const name = field(node.name);
  const total = toCount(node.totalCount);
  const remain = toCount(node.remainCount);
  const occupancy = clampPct(node.occupancyPct ?? (total > 0 ? ((total - remain) / total) * 100 : 0));
  const meta = `剩余 ${remain} / 共 ${total}`;
  const children = Array.isArray(node.children) ? node.children : [];

  if (!children.length || depth >= 3) {
    const row = el('div', 'desk-row');
    row.appendChild(el('span', 'desk-key', name));
    row.appendChild(el('span', 'desk-val', `${meta} · 占用 ${occupancy}%`));
    parent.appendChild(row);
    return;
  }

  const details = el('details', 'desk-details');
  const summary = el('summary', 'desk-summary');
  summary.appendChild(el('span', 'desk-summary-title', name));
  summary.appendChild(el('span', 'desk-summary-meta', meta));
  summary.appendChild(createBadge(`占用 ${occupancy}%`, occupancy >= 85 ? 'warn' : 'ok'));
  details.appendChild(summary);
  details.appendChild(createProgress(occupancy));
  const inner = el('div', 'desk-sublist');
  for (const child of children.slice(0, 40)) appendSeatNode(inner, child, depth + 1);
  details.appendChild(inner);
  parent.appendChild(details);
}

function renderSeatSummary(body: HTMLElement, data: SeatsPayload | null): void {
  if (!data) {
    appendNote(body, '暂无图书馆座位数据');
    return;
  }
  const total = toCount(data.totalSeats);
  const remain = toCount(data.remainSeats);
  const used = Math.max(0, total - remain);
  const occupancy = clampPct(data.occupancyPct ?? (total > 0 ? (used / total) * 100 : 0));
  appendKpiRow(body, [
    { label: '全校剩余座位', value: String(remain) },
    { label: '总座位数', value: String(total) },
    { label: '已占用', value: String(used) },
  ]);
  body.appendChild(createProgress(occupancy));
  appendNote(body, `实时占用率 ${occupancy}%（剩余 ${remain} / 共 ${total}）`);

  const campuses = Array.isArray(data.campuses) ? data.campuses : [];
  if (!campuses.length) {
    appendNote(body, '暂无校区与楼层明细');
    return;
  }
  const tree = el('div', 'desk-tree');
  for (const node of campuses.slice(0, 12)) appendSeatNode(tree, node, 0);
  body.appendChild(tree);
}

function renderRoomKinds(body: HTMLElement, data: RoomsPayload | null): void {
  const rooms = data && Array.isArray(data.rooms) ? data.rooms : [];
  appendKvRow(body, '研修室类型', `${rooms.length} 类`);
  const names = rooms
    .map((room) => (typeof room?.kindName === 'string' ? room.kindName.trim() : ''))
    .filter((name) => !!name)
    .slice(0, 24);
  if (!names.length) {
    appendNote(body, '暂无研修室类型数据');
    return;
  }
  const tags = el('div', 'desk-tag-row');
  for (const name of names) tags.appendChild(el('span', 'desk-tag', name));
  body.appendChild(tags);
}

function renderPayment(body: HTMLElement, data: PaymentPayload | null): void {
  const hasArrears = data?.hasArrears === true;
  appendKpiRow(body, [
    {
      label: '欠费状态',
      value: hasArrears ? '存在欠费' : '无欠费',
      badge: { text: hasArrears ? '需缴费' : '已结清', tone: hasArrears ? 'warn' : 'ok' },
    },
    { label: '欠费金额', value: field(data?.arrears) },
    { label: '资助金额', value: field(data?.aidAmount) },
  ]);
}

function renderElectLogs(body: HTMLElement, data: ElectLogPayload | null): void {
  const items = data && Array.isArray(data.items) ? data.items : [];
  appendKvRow(body, '选课操作日志', `${items.length} 条`);
  appendItemList(
    body,
    items.slice(0, 20).map((item) => {
      const action = typeof item?.action === 'string' ? item.action : '';
      const courseNo = typeof item?.courseNo === 'string' ? item.courseNo : '';
      return {
        title: `${field(item?.courseName)}${courseNo ? `（${courseNo}）` : ''}`,
        meta: [
          item?.round ? `第 ${item.round} 轮` : '',
          field(item?.mode) === '—' ? '' : field(item?.mode),
          field(item?.studyType) === '—' ? '' : field(item?.studyType),
          field(item?.operatedAt) === '—' ? '' : field(item?.operatedAt),
        ]
          .filter(Boolean)
          .join(' · '),
        badge: action ? { text: action, tone: action.includes('退') ? ('warn' as const) : ('ok' as const) } : undefined,
      };
    }),
    '本学期暂无选课操作日志'
  );
}

function renderRestudy(body: HTMLElement, data: RestudyPayload | null): void {
  const items = data && Array.isArray(data.items) ? data.items : [];
  appendKvRow(body, '重修申请', `${items.length} 条`);
  appendItemList(
    body,
    items.slice(0, 20).map((item) => {
      const status = typeof item?.status === 'string' ? item.status : '';
      const approved = status.includes('通过') && !status.includes('未') && !status.includes('不');
      const code = typeof item?.courseCode === 'string' ? item.courseCode : '';
      return {
        title: `${field(item?.courseName)}${code ? `（${code}）` : ''}`,
        meta: [field(item?.semester) === '—' ? '' : field(item?.semester), item?.appliedAt ? `申请于 ${item.appliedAt}` : '']
          .filter(Boolean)
          .join(' · '),
        badge: status ? { text: status, tone: approved ? ('ok' as const) : ('warn' as const) } : undefined,
      };
    }),
    '本学期暂无重修申请'
  );
}

function resourcePanel(id: string) {
  const card = document.getElementById('learn-' + id)!;
  const btn = card.querySelector<HTMLButtonElement>('.btn-primary')!;
  const body = card.querySelector<HTMLElement>('.desk-body')!;
  return { card, btn, body };
}

type PublicCourse = Partial<Record<'courseName' | 'courseNo' | 'courseCode' | 'teacher' |
  'campus' | 'credits' | 'department' | 'schedule' | 'room', string>>;

function courseResult(course: PublicCourse): HTMLElement {
  const row = el('article', 'learn-course');
  const header = el('div', 'learn-course-title');
  header.append(el('h3', '', field(course.courseName)));
  if (course.campus) header.append(createBadge(course.campus));
  const meta = [course.teacher?.replace(/\s+简介(?=\s*([|,，、]|$))/g, ''), course.department,
    course.credits && `${course.credits} 学分`, course.courseNo || course.courseCode].filter(Boolean);
  row.append(header);
  if (meta.length) row.append(el('p', 'learn-byline', meta.join(' · ')));

  // EAMS uses independent line breaks in the time and room columns. Never infer a pairing.
  const parts = (value?: string) => (value || '').split('|').map(s => s.trim()).filter(Boolean);
  const times = parts(course.schedule);
  const rooms = [...new Set(parts(course.room))];
  const line = (label: string, value: string) => {
    const item = el('div', 'learn-fact');
    item.append(el('b', '', label), el('span', '', value || '待定'));
    return item;
  };
  row.append(line('时间', times[0] ?? ''), line('地点', rooms.join('、')));
  if (times.length > 1) {
    const more = el('details');
    more.append(el('summary', '', `另有 ${times.length - 1} 个时段`));
    for (const time of times.slice(1)) more.append(el('div', '', time));
    row.append(more);
  }
  return row;
}

function mountCourseSearch(): void {
  const { card, btn, body } = resourcePanel('classes');
  const form = card.querySelector('form')!;
  const pageSize = 15;
  const keyword = card.querySelector<HTMLInputElement>('#learnKeyword')!;
  const teacher = card.querySelector<HTMLInputElement>('#learnTeacher')!;
  let current: AbortController | undefined;
  function setRequest(request?: AbortController) {
    current = request;
    btn.textContent = request ? '取消检索' : '搜索课程';
    btn.classList.toggle('is-cancel', !!request);
    for (const example of card.querySelectorAll<HTMLButtonElement>('[data-example]')) example.disabled = !!request;
  }
  function cancel() {
    current?.abort();
    setRequest();
    setStatusText(body, '已取消检索，可修改条件后重新搜索。');
  }
  card.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !current) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (current) return cancel();
    const query = new URLSearchParams({ limit: String(pageSize) });
    if (keyword.value.trim()) query.set('keyword', keyword.value.trim());
    if (teacher.value.trim()) query.set('teacher', teacher.value.trim());
    void search(query, 1);
  });

  async function search(query: URLSearchParams, page: number) {
    const bridge = guardAuthAction(body);
    if (!bridge || current) return;
    const request = new AbortController();
    setRequest(request);
    setStatusText(body, '正在检索全校开课表…');
    try {
      const qs = new URLSearchParams(query);
      qs.set('page', String(page));
      const res = await bridge.api(`/api/campus/courses?${qs}`, { signal: request.signal });
      if (current !== request) return;
      const data = payloadOf<{ items?: PublicCourse[]; total?: number; pageSize?: number }>(res);
      const items = Array.isArray(data?.items) ? data.items : [];
      if (!items.length) return setStatusText(body, '未检索到匹配的开课记录，请换个关键词试试。');
      const list = el('div', 'learn-course-list');
      for (const item of items) list.append(courseResult(item));
      const total = Math.max(toCount(data?.total), items.length);
      const pages = Math.ceil(total / (toCount(data?.pageSize) || pageSize));
      const bar = el('div', 'learn-pages');
      bar.append(el('strong', '', `共 ${total} 条开课记录`));
      body.replaceChildren(bar, list);
      if (pages > 1) {
        const jump = (label: string, target: number) => {
          const button = el('button', 'btn', label);
          button.type = 'button';
          button.disabled = target < 1 || target > pages;
          button.addEventListener('click', () => {
            btn.focus({ preventScroll: true });
            card.scrollIntoView({ block: 'start' });
            void search(query, target);
          });
          return button;
        };
        const pager = () => {
          const controls = el('div', 'learn-pager');
          controls.append(jump('上一页', page - 1), el('span', '', `${page} / ${pages}`), jump('下一页', page + 1));
          return controls;
        };
        bar.append(pager());
        if (items.length > 2) body.append(pager());
      }
    } catch (err) {
      if (current === request) setStatusText(body, errorText(err), true);
    } finally {
      if (current === request) setRequest();
    }
  }
}

function mountLearning(view: HTMLElement) {
  const tabs = view.querySelectorAll<HTMLButtonElement>('.learn-nav button');
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      for (const other of tabs) {
        // Keep results, disclosures and in-flight requests intact between sections.
        document.getElementById(other.getAttribute('aria-controls')!)!.hidden = other !== tab;
        other.setAttribute('aria-pressed', String(other === tab));
      }
    });
  }
  for (const button of view.querySelectorAll<HTMLButtonElement>('[data-book-topic], [data-example]')) {
    const panel = button.closest('.learn-panel')!;
    const form = panel.querySelector('form')!;
    const submit = form.querySelector('button')!;
    button.addEventListener('click', () => {
      if (submit.disabled) return;
      form.querySelector('input')!.value = button.dataset.bookTopic || button.dataset.example || '';
      submit.focus({ preventScroll: true });
      if (button.dataset.bookTopic) panel.scrollIntoView({ block: 'start' });
      submit.click();
    });
  }
  mountCourseSearch();
  mountPortalSearch();
  mountLibraryCard();
  mountResourcesCard();
}

function mountPortalSearch(): void {
  const { card, btn, body } = resourcePanel('portal');
  const input = card.querySelector('input')!;
  card.querySelector('form')!.addEventListener('submit', async event => {
    event.preventDefault();
    if (btn.disabled) return;
    const bridge = guardAuthAction(body);
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在检索融合门户应用…');
    try {
      const res = await bridge.api(`/api/campus/apps?q=${encodeURIComponent(input.value.trim())}&limit=15`);
      const data = payloadOf<{ items?: PortalEntry[] }>(res);
      const items = Array.isArray(data?.items) ? data.items : [];
      if (!items.length) return setStatusText(body, '未找到匹配的校园应用');
      const list = el('div', 'desk-list');
      for (const app of items) list.appendChild(portalRow(app));
      body.replaceChildren(list);
    } catch (err) {
      setStatusText(body, errorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
}

function mountLibraryCard(): void {
  const { btn, body } = resourcePanel('seats');
  btn.addEventListener('click', async () => {
    const bridge = guardAuthAction(body);
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在读取图书馆座位与研修室...');
    try {
      const [seatsRes, roomsRes] = await Promise.all([
        settle(bridge.api('/api/campus/lib-seats')),
        settle(bridge.api('/api/campus/lib-rooms')),
      ]);
      clearNode(body);
      if (seatsRes.ok) {
        renderSeatSummary(body, payloadOf<SeatsPayload>(seatsRes.value));
      } else {
        appendNote(body, `座位数据读取失败：${errorText(seatsRes.error)}`, true);
      }
      if (roomsRes.ok) {
        renderRoomKinds(body, payloadOf<RoomsPayload>(roomsRes.value));
      } else {
        appendNote(body, `研修室数据读取失败：${errorText(roomsRes.error)}`, true);
      }
    } catch (err) {
      setStatusText(body, errorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
}

interface PortalEntry {
  name: string;
  pcUrl?: string;
  mobileUrl?: string;
  clicks?: number;
  tip?: string;
}

function portalLink(name: string, url: string): HTMLAnchorElement {
  const link = el('a', 'desk-ext-link desk-item-title', name);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function portalRow(entry: PortalEntry): HTMLElement {
  const row = el('div', 'desk-item');
  const top = el('div', 'desk-item-top');
  const pc = safeHttpsUrl(entry.pcUrl);
  const mobile = safeHttpsUrl(entry.mobileUrl);
  const url = pc ?? mobile;
  const glyph = document.querySelector<HTMLTemplateElement>(url ? '#icon-chain' : '#icon-info');
  if (glyph) row.append(glyph.content.cloneNode(true));
  if (url) {
    row.classList.add('learn-linked');
    top.appendChild(portalLink(entry.name, url));
    if (!pc && !entry.name.includes('移动端')) top.appendChild(createBadge('移动端'));
    if (mobile && mobile !== url) top.appendChild(portalLink('移动端', mobile));
    if (new URL(url).hostname === 'eams.uestc.edu.cn') {
      top.appendChild(portalLink('学校 WebVPN', 'https://webvpn.uestc.edu.cn/'));
    }
  } else {
    top.append(el('span', 'desk-item-title', entry.name), createBadge('暂无 HTTPS 入口', 'warn'));
  }
  if (entry.clicks !== undefined) top.appendChild(el('span', 'muted learn-heat', `热度 ${toCount(entry.clicks)}`));
  row.appendChild(top);
  if (entry.tip) row.appendChild(el('div', 'muted', entry.tip));
  return row;
}

function mountResourcesCard(): void {
  const { btn, body } = resourcePanel('software');
  btn.addEventListener('click', async () => {
    const bridge = guardAuthAction(body);
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在读取校内资源列表...');
    try {
      const res = await bridge.api('/api/campus/resources?limit=20');
      const data = payloadOf<ResourcesPayload>(res);
      const items = data && Array.isArray(data.items) ? data.items : [];
      clearNode(body);
      if (!items.length) {
        appendNote(body, '暂无校内资源条目');
        return;
      }
      appendNote(body, `共 ${items.length} 条资源`);
      const list = el('div', 'desk-list');
      for (const item of items.slice(0, 20)) {
        list.appendChild(portalRow({ name: field(item?.name), pcUrl: item?.url }));
      }
      body.appendChild(list);
    } catch (err) {
      setStatusText(body, errorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
}

function mountAcademicStatusCard(mount: HTMLElement): void {
  const { card, btn, body } = createExtCard(
    '选课日志 / 重修与欠费状态',
    'EAMS 选课操作日志、重修申请与欠费核查（不展示操作 IP）',
    '查询状态'
  );
  card.dataset.jumpLabel = '选课与重修';
  setStatusText(body, '点击「查询状态」读取选课日志、重修申请与欠费情况');

  btn.addEventListener('click', async () => {
    const bridge = guardAuthAction(body);
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在读取选课日志与欠费状态...');
    try {
      const [logRes, restudyRes, payRes] = await Promise.all([
        settle(bridge.api('/api/campus/elect-log')),
        settle(bridge.api('/api/campus/restudy')),
        settle(bridge.api('/api/campus/payment')),
      ]);
      clearNode(body);
      if (payRes.ok) {
        renderPayment(body, payloadOf<PaymentPayload>(payRes.value));
      } else {
        appendNote(body, `欠费状态读取失败：${errorText(payRes.error)}`, true);
      }
      if (logRes.ok) {
        renderElectLogs(body, payloadOf<ElectLogPayload>(logRes.value));
      } else {
        appendNote(body, `选课日志读取失败：${errorText(logRes.error)}`, true);
      }
      if (restudyRes.ok) {
        renderRestudy(body, payloadOf<RestudyPayload>(restudyRes.value));
      } else {
        appendNote(body, `重修申请读取失败：${errorText(restudyRes.error)}`, true);
      }
    } catch (err) {
      setStatusText(body, errorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
  mount.appendChild(card);
}

function mountCalendarCard(mount: HTMLElement): void {
  const { card, btn, body } = createExtCard(
    '官方校历节假日标注',
    '融合门户校历标注：近期假期与调休 / 休息说明',
    '查询校历'
  );
  card.dataset.jumpLabel = '校历';
  setStatusText(body, '点击「查询校历」读取近期官方校历节假日与调休说明');

  btn.addEventListener('click', async () => {
    const bridge = guardAuthAction(body);
    if (!bridge) return;
    btn.disabled = true;
    setStatusText(body, '正在读取官方校历标注...');
    try {
      const res = await bridge.api('/api/campus/calendar-holidays');
      const data = payloadOf<CalendarPayload>(res);
      const items = data && Array.isArray(data.items) ? data.items : [];
      clearNode(body);
      const range = data && data.startDate && data.endDate ? `${data.startDate} 至 ${data.endDate}` : '';
      if (range) appendNote(body, `统计区间 ${range}`);
      appendItemList(
        body,
        items.slice(0, 40).map((item) => {
          const holiday = item?.isHoliday === true;
          return {
            title: field(item?.date),
            tag: typeof item?.shortDesc === 'string' && item.shortDesc ? item.shortDesc : undefined,
            badge: { text: holiday ? '休息' : '调休 / 上班', tone: holiday ? ('ok' as const) : ('warn' as const) },
            meta: typeof item?.longDesc === 'string' && item.longDesc ? item.longDesc : undefined,
          };
        }),
        '近期暂无校历节假日标注'
      );
    } catch (err) {
      setStatusText(body, errorText(err), true);
    } finally {
      btn.disabled = false;
    }
  });
  mount.appendChild(card);
}

// Build the page guide once, after optional cards have mounted. Jumping does not fetch data.
function mountGuide(view: HTMLElement): void {
  const guide = el('nav', 'page-guide');
  guide.setAttribute('aria-label', '本页直达');
  for (const section of view.querySelectorAll<HTMLElement>('[data-jump-label]')) {
    const button = el('button', '', section.dataset.jumpLabel);
    button.type = 'button';
    button.addEventListener('click', () => {
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ block: 'start', behavior: reduce ? 'instant' : 'smooth' });
      if (!reduce) section.animate?.([{ transform: 'translateY(4px)' }, { transform: 'none' }], { duration: 240 });
    });
    guide.appendChild(button);
  }
  if (guide.childElementCount) view.prepend(guide);
}

export function initCampusExtensions(): void {
  const planView = document.getElementById('view-plan');
  const gradeView = document.getElementById('view-grade');
  const searchView = document.getElementById('view-search');
  const inboxView = document.getElementById('view-inbox');

  if (planView && !planView.dataset.extMounted) {
    planView.dataset.extMounted = '1';

    const moocCard = createExtCard('成电学堂 (MOOC)', '在线课程与待办 DDL（mooc2.uestc.edu.cn）', '同步 MOOC');
    setStatusText(moocCard.body, '点击「同步 MOOC」拉取本学期在修课程与待办作业');
    moocCard.btn.addEventListener('click', async () => {
      const bridge = guardAuthAction(moocCard.body);
      if (!bridge) return;
      moocCard.btn.disabled = true;
      setStatusText(moocCard.body, '正在连接成电学堂...');
      try {
        const [coursesRes, todosRes] = await Promise.all([
          bridge.api('/api/campus/mooc-courses?limit=20'),
          bridge.api('/api/campus/mooc-todos'),
        ]);
        const coursesData = payloadOf<{ courses?: Array<{ id: string; name: string; semester: string; instructors: string[] }> }>(coursesRes);
        const todosData = payloadOf<{ todos?: Array<{ title: string; courseName: string; endTime: string }> }>(todosRes);
        const courses = Array.isArray(coursesData?.courses) ? coursesData.courses : [];
        const todos = Array.isArray(todosData?.todos) ? todosData.todos : [];
        clearNode(moocCard.body);
        appendKvRow(moocCard.body, '待办任务', todos.length ? `${todos.length} 项` : '暂无待办 DDL');
        if (todos.length) {
          for (const t of todos.slice(0, 6)) {
            appendKvRow(moocCard.body, t.courseName || '待办', `${t.title}${t.endTime ? ' · 截止 ' + t.endTime : ''}`);
          }
        }
        appendKvRow(moocCard.body, '在修课程', `${courses.length} 门`);
        for (const c of courses.slice(0, 10)) {
          appendKvRow(moocCard.body, c.name, [c.semester, c.instructors.join('/')].filter(Boolean).join(' · '));
        }
      } catch (err) {
        setStatusText(moocCard.body, err instanceof Error ? err.message : '读取 MOOC 失败', true);
      } finally {
        moocCard.btn.disabled = false;
      }
    });
    moocCard.card.dataset.jumpLabel = '成电学堂';
    planView.appendChild(moocCard.card);

    const flowCard = createExtCard('办事大厅我的流程', '融合门户已发起事项实时审批进度', '查询流程');
    setStatusText(flowCard.body, '点击「查询流程」查看办事大厅最近审批单');
    flowCard.btn.addEventListener('click', async () => {
      const bridge = guardAuthAction(flowCard.body);
      if (!bridge) return;
      flowCard.btn.disabled = true;
      setStatusText(flowCard.body, '正在查询办事流程...');
      try {
        const res = await bridge.api('/api/campus/flows?limit=10');
        const data = payloadOf<{
          items?: Array<{ title: string; department: string; nodeName: string; updated: string; statusCode: number }>;
        }>(res);
        const items = Array.isArray(data?.items) ? data.items : [];
        renderListItems(
          flowCard.body,
          items.map((item) => ({
            title: item.title,
            meta: [item.department, item.nodeName, item.updated].filter(Boolean).join(' · '),
            badge: item.statusCode === 1 ? '已完结' : '办理中',
          })),
          '暂无办事大厅流程记录'
        );
      } catch (err) {
        setStatusText(flowCard.body, err instanceof Error ? err.message : '读取流程失败', true);
      } finally {
        flowCard.btn.disabled = false;
      }
    });
    flowCard.card.dataset.jumpLabel = '办事进度';
    planView.appendChild(flowCard.card);

    mountCalendarCard(planView);
    mountGuide(planView);
  }

  if (gradeView && !gradeView.dataset.extMounted) {
    gradeView.dataset.extMounted = '1';
    const services = el('div', 'marks-services');
    services.id = 'gradeServices';
    gradeView.appendChild(services);

    const planCard = createExtCard('培养方案完成度审计', '自动读取 EAMS 毕业要求学分与缺失模块（校外自动走 WebVPN）', '拉取审计');
    setStatusText(planCard.body, '点击「拉取审计」自动获取培养方案学分完成情况');
    planCard.btn.addEventListener('click', async () => {
      const bridge = guardAuthAction(planCard.body);
      if (!bridge) return;
      planCard.btn.disabled = true;
      setStatusText(planCard.body, '正在读取 EAMS 培养方案...');
      try {
        const res = await bridge.api('/api/campus/plan');
        const data = payloadOf<{
          summary?: {
            major?: string;
            requiredCredits?: number | null;
            earnedCredits?: number | null;
            auditResult?: string;
            aestheticResult?: string;
          };
          groups?: Array<{ title: string; requiredCredits: string; earnedCredits: string; gapNote: string }>;
        }>(res);
        const s = data?.summary;
        const groups = Array.isArray(data?.groups) ? data.groups : [];
        clearNode(planCard.body);
        if (s) {
          appendKvRow(planCard.body, '专业方向', s.major || '—');
          appendKvRow(
            planCard.body,
            '总学分进度',
            `${s.earnedCredits ?? 0} / ${s.requiredCredits ?? '—'}（审核：${s.auditResult || '—'}）`
          );
          if (s.aestheticResult) appendKvRow(planCard.body, '美育审核', s.aestheticResult);
        }
        for (const g of groups.slice(0, 12)) {
          appendKvRow(planCard.body, g.title, `${g.earnedCredits}/${g.requiredCredits} ${g.gapNote}`.trim());
        }
      } catch (err) {
        setStatusText(planCard.body, err instanceof Error ? err.message : '读取培养方案失败', true);
      } finally {
        planCard.btn.disabled = false;
      }
    });
    planCard.card.dataset.jumpLabel = '培养方案';
    services.appendChild(planCard.card);

    const evalCard = createExtCard('评教与教材状态', '检测是否遗漏学期教学评教及教材订购清单', '检测状态');
    setStatusText(evalCard.body, '点击「检测状态」核查当前评教开放情况与教材列表');
    evalCard.btn.addEventListener('click', async () => {
      const bridge = guardAuthAction(evalCard.body);
      if (!bridge) return;
      evalCard.btn.disabled = true;
      setStatusText(evalCard.body, '正在核查评教与教材...');
      try {
        const [evRes, tbRes] = await Promise.all([
          bridge.api('/api/campus/eval'),
          bridge.api('/api/campus/textbooks'),
        ]);
        const evData = payloadOf<{ message?: string; pendingCount?: number }>(evRes);
        const tbData = payloadOf<{ message?: string; items?: Array<{ courseName: string; title: string; ordered: string }> }>(tbRes);
        clearNode(evalCard.body);
        appendKvRow(evalCard.body, '评教状态', evData?.message || '未知');
        appendKvRow(evalCard.body, '教材选购', tbData?.message || '未知');
        for (const item of (tbData?.items ?? []).slice(0, 8)) {
          appendKvRow(evalCard.body, item.courseName || '课程', `${item.title} (${item.ordered || '—'})`);
        }
      } catch (err) {
        setStatusText(evalCard.body, err instanceof Error ? err.message : '检测失败', true);
      } finally {
        evalCard.btn.disabled = false;
      }
    });
    evalCard.card.dataset.jumpLabel = '评教与教材';
    services.appendChild(evalCard.card);

    mountAcademicStatusCard(services);
    const options = el('nav', 'marks-options');
    options.setAttribute('aria-label', '教务服务项目');
    const cards = Array.from(services.querySelectorAll<HTMLElement>('[data-jump-label]'));
    cards.forEach((card, i) => {
      const button = el('button', '', card.dataset.jumpLabel);
      button.type = 'button';
      card.hidden = i !== 0;
      card.id = 'gradeService-' + i;
      button.setAttribute('aria-controls', card.id);
      button.setAttribute('aria-pressed', String(!card.hidden));
      button.addEventListener('click', () => {
        cards.forEach((item, index) => {
          item.hidden = index !== i;
          options.children[index]?.setAttribute('aria-pressed', String(!item.hidden));
        });
      });
      options.appendChild(button);
    });
    services.prepend(options);
  }

  if (searchView && !searchView.dataset.extMounted) {
    searchView.dataset.extMounted = '1';

    mountLearning(searchView);
  }

  if (inboxView && !inboxView.dataset.extMounted) {
    inboxView.dataset.extMounted = '1';
    renderNoticeFeedCard(
      document.getElementById('feedGraduate')!,
      '研究生院官网公告',
      'gr.uestc.edu.cn 免认证公开同步（重要公告 / 教学管理 / 招生）',
      '/api/campus/grad-notices',
      '研究生院',
      '暂无研究生院公告'
    );
    renderNoticeFeedCard(
      document.getElementById('feedLectures')!,
      '成电学术讲座与信息公告',
      'news.uestc.edu.cn 科研学术讲座与全校信息公告',
      '/api/campus/lectures',
      '学术讲座',
      '暂无讲座与公告'
    );

    const hotCard = createExtCard('校园七日热文', '融合门户近 7 天校内公众号热门推送', '加载热文');
    setStatusText(hotCard.body, '点击「加载热文」查看近期校园热门推送');
    hotCard.btn.addEventListener('click', async () => {
      const bridge = guardAuthAction(hotCard.body);
      if (!bridge) return;
      hotCard.btn.disabled = true;
      setStatusText(hotCard.body, '正在加载热文...');
      try {
        const res = await bridge.api('/api/campus/hot?limit=10');
        const data = payloadOf<{
          items?: Array<{ source: string; title: string; url: string; readCount: number }>;
        }>(res);
        const items = Array.isArray(data?.items) ? data.items : [];
        renderListItems(
          hotCard.body,
          items.map((item) => {
            const safeUrl = safeHttpsUrl(item.url);
            return {
              title: item.title,
              meta: `${item.source} · 阅读 ${item.readCount}`,
              onClick: safeUrl
                ? () => {
                    window.open(safeUrl, '_blank', 'noopener,noreferrer');
                  }
                : undefined,
            };
          }),
          '暂无七日热文'
        );
      } catch (err) {
        setStatusText(hotCard.body, err instanceof Error ? err.message : '加载热文失败', true);
      } finally {
        hotCard.btn.disabled = false;
      }
    });
    hotCard.card.dataset.jumpLabel = '七日热文';
    document.getElementById('feedPopular')!.appendChild(hotCard.card);
  }
}
