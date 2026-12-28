import type { UestcAuth } from '../auth/idas.js';
import { assertNotAntiBotChallenge, looksUnauthenticated, SUBSYSTEM_REGISTRY, type SubsystemManager, type SubsystemName } from '../auth/subsystem.js';
import { CookieJar } from '../core/cookies.js';
import { AppError } from '../core/errors.js';
import { decodeHtmlEntities, extractHtmlTables, stripHtmlTags } from '../core/html.js';
import { addDaysUtc, formatUtcYmd, parseIsoDate, writeCalendarFile, type IcsEvent } from '../core/ics.js';
import { redactUrl, sanitizeExternalText } from '../core/redact.js';
import { toWebVpnUrl } from '../core/webvpn.js';
import { inboxContent, inboxTitle, noticeParts, type NoticePart } from './notice.js';
import { ONLINE_SITE_BASE } from './power.js';

function cardLoginPage(html: string): boolean {
  return /(?:\blogin_wrap\b|\byktLogin_WAR_ecardportlet\b|class=["']login_table["'])/i.test(html);
}

// Some installations return a login form with HTTP 200, or only a recent ledger on the personal page.
export function parseEcardLedger(html: string, start?: string, end?: string) {
  if (cardLoginPage(html)) return undefined;
  const target = extractHtmlTables(html.replace(/<!--[\s\S]*?-->/g, '')).find((table) =>
    table.headers.some((h) => /日期|时间/.test(h)) &&
    table.headers.some((h) => /金额|支出/.test(h))
  );
  if (!target) return undefined;
  const dateColumn = target.headers.findIndex((h) => h.includes('日期'));
  const column = dateColumn >= 0 ? dateColumn : target.headers.findIndex((h) => h.includes('时间'));
  const expenseView = /<select\b[^>]*\bname=["']selType["'][^>]*>([\s\S]*?)<\/select>/i.exec(html)?.[1] ?? '';
  const debit = /<option\b[^>]*\bselected\b[^>]*>\s*消费\s*<\/option>/i.test(expenseView);
  const bills: Record<string, string>[] = [];
  for (const row of target.rows) {
    const m = /^(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})/.exec(row[column] ?? '');
    if (!m || row.length < 2) continue;
    const day = [m[1], m[2], m[3]].join('-');
    if ((start && day < start) || (end && day > end)) continue;
    const record = Object.fromEntries(row.map((value, i) => [target.headers[i] || 'col_' + (i + 1), value]));
    record[target.headers[column]!] = day + row[column]!.slice(m[0].length);
    if (debit && !target.headers.some(h => /交易类型|收支|交易类别|业务类型/.test(h))) record['交易类型'] = '消费';
    bills.push(record);
  }
  return bills;
}

export const ECARD_BASE = 'https://ecard.uestc.edu.cn';
export const LIB_BASE = 'https://lib.uestc.edu.cn';
export const OPAC_BASE = 'https://opac.uestc.edu.cn';
const OPAC_DEFAULT_GROUP_CODE = '800310';
const OPAC_MAPPING_PATH = 'uestc';

export interface LibraryBookItem {
  recordId: string;
  title: string;
  author: string;
  publisher: string;
  publishYear: string;
  isbn: string;
  callClassNo: string;
  physicalCount: number;
  abstract?: string;
}

export interface PortalNoticeItem {
  department?: string;
  id: string;
  title: string;
  publishTime: string;
  isTop: boolean;
}

function portalNotice(rec: Record<string, unknown>): PortalNoticeItem {
  return {
    id: sanitizeExternalText(String(rec.id ?? ''), 48),
    title: sanitizeExternalText(String(rec.title ?? ''), 200),
    publishTime: sanitizeExternalText(String(rec.publish_time ?? rec.create_time ?? ''), 40),
    ...(rec.department_name || rec.dept_name || rec.source_name || rec.publish_dept
      ? { department: sanitizeExternalText(String(rec.department_name || rec.dept_name || rec.source_name || rec.publish_dept), 80) } : {}),
    isTop: rec.is_top === 1 || rec.is_top === true,
  };
}

export interface PortalMessageItem {
  id: string;
  time: string;
  hasRead: boolean;
  sourceName: string;
  title: string;
  detail?: { title: string; parts: NoticePart[]; originalUrl?: string };
}

function portalMessages(items: unknown, limit: number, includeDetails: boolean): PortalMessageItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, limit)
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((rec) => {
      const { title, preview } = inboxTitle(rec.title, rec.content);
      return {
        id: sanitizeExternalText(String(rec.log_id ?? rec.id ?? ''), 40),
        time: sanitizeExternalText(String(rec.time ?? ''), 40),
        hasRead: rec.has_read === true || rec.has_read === 1 || rec.has_read === '1',
        sourceName: sanitizeExternalText(String(rec.source_name ?? ''), 64),
        title: includeDetails ? preview : title,
        ...(includeDetails ? { detail: { title, ...inboxContent(rec.content, rec.url) } } : {}),
      };
    });
}

export interface PortalTodoItem {
  id: string;
  title: string;
  status: string;
  time: string;
}

export interface PortalInboxReport {
  unreadEmails: number;
  todoCount: number;
  todos: PortalTodoItem[];
  messageTotal: number;
  unreadMessages: number;
  messages: PortalMessageItem[];
  unreadPreview?: PortalMessageItem[];
}

export interface LibraryHoldingItem {
  callNo: string;
  barcode: string;
  campus: string;
  location: string;
  status: string;
  available: boolean;
}

export interface LibraryBookDetail {
  recordId: string;
  title: string;
  fields: Array<{ label: string; value: string }>;
  totalHoldings: number;
  availableHoldings: number;
  holdings: LibraryHoldingItem[];
}

export interface TeacherProfileItem {
  name: string;
  account: string;
  homepageUrl: string;
}

export interface NextBusDeparture {
  direction: 'qsh-sh' | 'sh-qsh';
  routeName: string;
  boardingPoint: string;
  nextTime: string | null;
  minutesUntil: number | null;
  upcoming: string[];
  dayType: 'weekday' | 'weekend';
  nextDayFirst?: string;
  nextDayType?: 'weekday' | 'weekend';
}

function isPortalAuthError(json: Record<string, unknown>): boolean {
  const code = json.e;
  const msg = typeof json.m === 'string' ? json.m : '';
  return (
    code === 10001 ||
    code === 401 ||
    code === 403 ||
    code === -1 ||
    /未登录|会话已?失效|登录已?过期|token\s*(?:失效|过期)/i.test(msg)
  );
}

function sanitizeExternalHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.username || u.password) return undefined;
    // 剥离一次性签名/令牌查询串，保留干净路径
    return `${u.origin}${u.pathname}`;
  } catch {
    return undefined;
  }
}

// Only replace verified legacy destinations. The mail alias has no matching TLS certificate.
function portalEntryUrl(raw: unknown): string | undefined {
  const url = sanitizeExternalHttpUrl(raw);
  switch (url) {
    case 'http://mail.std.uestc.edu.cn/':
    case 'https://mail.std.uestc.edu.cn/':
      return 'https://edu.icoremail.net/';
    case 'http://www.photo.uestc.edu.cn/home':
    case 'http://www.photo.uestc.edu.cn/':
      return url.replace('http:', 'https:');
    default:
      return url;
  }
}

export const SHUTTLE_DEPARTURES: Record<'qsh-sh' | 'sh-qsh', { weekday: string[]; weekend: string[] }> = {
  'qsh-sh': {
    weekday: ['07:10', '07:20', '07:30', '07:45', '08:00', '08:30', '10:20', '12:15', '13:30', '16:40', '17:40', '18:30', '20:30', '21:30'],
    weekend: ['08:00', '09:30', '12:30', '16:30', '18:30', '21:00'],
  },
  'sh-qsh': {
    weekday: ['07:10', '07:20', '07:30', '07:45', '09:30', '12:30', '13:30', '15:30', '17:30', '18:30', '20:00', '21:00'],
    weekend: ['08:00', '10:00', '13:00', '17:00', '19:00', '21:00'],
  },
};

export interface CampusCalendarTerm {
  academicYear: string;
  semester: string;
  startDate: string; // YYYY-MM-DD (第 1 周周一)
  totalWeeks: number;
  note: string;
}

/**
 * 电子科技大学标准校历参考（免认证可用；以教务处当学期正式校历通知为准）。
 */
export const UESTC_CALENDAR_REFERENCE: readonly CampusCalendarTerm[] = [
  // First teaching Mondays from the university calendars in the graduate
  // course booklets (2023–24, 2024–25, 2025–26). Local overrides take priority.
  { academicYear: '2023-2024', semester: '第1学期（秋）', startDate: '2023-08-28', totalWeeks: 21, note: '学校校历' },
  { academicYear: '2023-2024', semester: '第2学期（春）', startDate: '2024-02-26', totalWeeks: 20, note: '学校校历' },
  { academicYear: '2024-2025', semester: '第1学期（秋）', startDate: '2024-09-02', totalWeeks: 20, note: '学校校历' },
  { academicYear: '2024-2025', semester: '第2学期（春）', startDate: '2025-02-24', totalWeeks: 20, note: '学校校历' },
  { academicYear: '2025-2026', semester: '第1学期（秋）', startDate: '2025-09-01', totalWeeks: 20, note: '学校校历' },
  {
    academicYear: '2025-2026',
    semester: '第2学期（春）',
    startDate: '2026-03-02',
    totalWeeks: 20,
    note: '参考校历（请以教务处官网正式校历为准）',
  },
  {
    academicYear: '2026-2027',
    semester: '第1学期（秋）',
    startDate: '2026-08-31',
    totalWeeks: 20,
    note: '参考校历（请以教务处官网正式校历为准）',
  },
  {
    academicYear: '2026-2027',
    semester: '第2学期（春）',
    startDate: '2027-03-01',
    totalWeeks: 20,
    note: '参考校历（请以教务处官网正式校历为准）',
  },
];

export interface BusRouteInfo {
  id: string;
  name: string;
  direction: 'qsh-sh' | 'sh-qsh' | 'campus';
  boardingPoint: string;
  scheduleSummary: string[];
  officialNote: string;
}

export const UESTC_BUS_REFERENCE: readonly BusRouteInfo[] = [
  {
    id: 'shuttle-qsh-sh',
    name: '校际通勤交通车（清水河 → 沙河）',
    direction: 'qsh-sh',
    boardingPoint: '清水河校区主楼西侧 / 学子餐厅附近交通车乘车点',
    scheduleSummary: [
      '工作日早高峰 07:10–08:30 密集发车，午间及晚间 12:15 / 16:40 / 17:40 / 18:30 / 21:30 常规班次',
      '周末与节假日班次缩减，请以成电在线企业微信「校车预约」实时班次为准',
    ],
    officialNote: '发车时刻随寒暑假与学期调整，乘车前请在企业微信「成电在线」核对实时班次与预约',
  },
  {
    id: 'shuttle-sh-qsh',
    name: '校际通勤交通车（沙河 → 清水河）',
    direction: 'sh-qsh',
    boardingPoint: '沙河校区主楼前 / 阳光餐厅乘车点',
    scheduleSummary: [
      '工作日早高峰 07:10–07:45 密集发车，日间 09:30 / 12:30 / 13:30 / 17:30 / 21:00 常规班次',
      '周末与节假日班次缩减，请以成电在线企业微信「校车预约」实时班次为准',
    ],
    officialNote: '发车时刻随寒暑假与学期调整，乘车前请在企业微信「成电在线」核对实时班次与预约',
  },
  {
    id: 'campus-396',
    name: '396 路校园环线（清水河校内）',
    direction: 'campus',
    boardingPoint: '清水河校区内各组团/品学楼/立人楼/图书馆/主楼站点',
    scheduleSummary: [
      '教学日课间高峰循环发车，刷校园一卡通或电子校园卡乘车',
    ],
    officialNote: '具体首末班时间以校园公交站牌及后勤保障部通知为准',
  },
];

export interface DoctorCheckResult {
  name: string;
  url: string;
  reachable: boolean;
  status?: number;
  latencyMs: number;
  error?: string;
}

export interface PortalWorkflowItem {
  id: string;
  appName: string;
  title: string;
  department: string;
  statusCode: number;
  nodeName: string;
  percent: number | null;
  created: string;
  updated: string;
  finished: string;
  viewUrl?: string;
}

export interface PortalNewsItem {
  id: string;
  title: string;
  publishTime: string;
  updatedAt: string;
  summary: string;
  type: number;
}

export interface CampusHotArticleItem {
  id: string;
  source: string;
  title: string;
  url: string;
  readCount: number;
}

export interface PortalAppItem {
  id: string;
  name: string;
  pcUrl?: string;
  mobileUrl?: string;
  clicks: number;
  tip: string;
}

export interface CalendarAnnotationItem {
  date: string;
  shortDesc: string;
  longDesc: string;
  isHoliday: boolean;
  color: string;
}

export interface CampusResourceItem {
  id: string;
  name: string;
  url?: string;
}

export class CampusLifeService {
  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    private readonly siteBase = ONLINE_SITE_BASE,
    private readonly ecardBase = ECARD_BASE
  ) {}

  async getPortalUserInfo(): Promise<Record<string, unknown>> {
    const { payload, principal } = await this.readPortalUserInfo();
    if (principal) this.auth.setPrincipal(principal);
    return payload;
  }

  // A greeting must never switch the signed-in account or invalidate its local caches.
  async getPortalDisplayName(onIdentity?: (number: string, name: string) => void): Promise<string | undefined> {
    if (!this.auth.cookies.hasCookie('CASTGC')) return;
    const current = this.auth.getPrincipal();
    const { payload, principal } = await this.readPortalUserInfo();
    if (!principal || (current && current !== principal) || this.auth.getPrincipal() !== current) return;
    if (typeof payload.user_name !== 'string') return;
    const name = sanitizeExternalText(payload.user_name, 64);
    if (!name || name === principal || /^\d+$/.test(name)) return;
    if (current === principal && onIdentity) {
      const number = typeof payload.user_number === 'string' && payload.user_number.trim()
        ? payload.user_number : principal;
      onIdentity(number, name);
    }
    return name;
  }

  private async readPortalUserInfo() {
    return this.subsystems.withReadRetry('online', async () => {
      const resp = await this.auth.http.get(`${this.siteBase}/user_info`, {
        channel: 'campus',
        headers: { Accept: 'application/json, text/plain, */*' },
      });
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(resp.body) as Record<string, unknown>;
      } catch {
        throw new AppError('schema_changed', '融合门户 user_info 返回非 JSON');
      }
      if (json.e !== 0) {
        throw new AppError('unauthenticated', '融合门户 user_info 返回未认证状态');
      }
      const payload = (json.d && typeof json.d === 'object'
        ? json.d
        : json) as Record<string, unknown>;
      const principal =
        (typeof payload.account === 'string' && payload.account.trim()) ||
        (typeof payload.user_number === 'string' && payload.user_number.trim()) ||
        '';
      return { payload, principal };
    });
  }

  private async readSchoolNotice(path: string): Promise<Record<string, unknown>> {
    return this.subsystems.withReadRetry('online', async () => {
      const resp = await this.auth.http.get(`${this.siteBase}/school_notice/${path}`, {
        channel: 'campus',
        headers: {
          Referer: 'https://online.uestc.edu.cn/page/',
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(resp.body) as Record<string, unknown>;
      } catch {
        throw new AppError('schema_changed', '校内通知接口返回非 JSON');
      }
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        throw new AppError('schema_changed', '校内通知接口返回数据异常');
      }
      if (json.e !== 0) {
        if (isPortalAuthError(json)) {
          throw new AppError('unauthenticated', '融合门户通知接口返回未认证状态');
        }
        throw new AppError('service', `校内通知接口返回异常：${sanitizeExternalText(String(json.m ?? json.e), 80)}`);
      }
      return (json.d && typeof json.d === 'object' ? json.d : {}) as Record<string, unknown>;
    });
  }

  async getPortalNotices(limit = 10, page = 1): Promise<{
    total: number;
    count: number;
    notices: PortalNoticeItem[];
  }> {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const d = await this.readSchoolNotice(`lists?page=${page}&limit=${safeLimit}`);
    const rawList = Array.isArray(d.list) ? d.list.slice(0, safeLimit) : [];
    const notices: PortalNoticeItem[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      notices.push(portalNotice(item));
    }
    return {
      total: typeof d.total === 'number' ? d.total : notices.length,
      count: notices.length,
      notices,
    };
  }

  async getPortalNoticeDetail(id: string): Promise<PortalNoticeItem & { parts: NoticePart[] }> {
    if (!/^[1-9]\d{0,19}$/.test(id)) throw new AppError('input', '无效的通知编号');
    const data = await this.readSchoolNotice('detail?id=' + id);
    if (String(data.id) !== id || data.is_del === 1 || data.is_del === true) {
      throw new AppError('service', '通知不存在或已下架，请刷新列表');
    }
    const parts = noticeParts(typeof data.content === 'string' ? data.content : '', data.files);
    if (!parts.length) throw new AppError('service', '这条通知暂无可展示的正文，请在融合门户查看');
    return { ...portalNotice(data), parts };
  }

  async getPortalInbox(limit = 10, includeDetails = false, page = 1): Promise<PortalInboxReport> {
    const safeLimit = Math.max(1, Math.min(30, Math.floor(limit)));
    return this.subsystems.withReadRetry('online', async () => {
      const headers = {
        Referer: 'https://online.uestc.edu.cn/page/',
        Accept: 'application/json, text/plain, */*',
      };
      const [emailResp, todoResp, msgResp] = await Promise.all([
        this.auth.http.get(`${this.siteBase}/get_num_email`, { channel: 'campus', headers }),
        this.auth.http.get(`${this.siteBase}/get_my_daiban_list?page=${page}&limit=${safeLimit}`, { channel: 'campus', headers }),
        this.auth.http.get(`${this.siteBase}/get_msg_list?page=${page}&limit=${safeLimit}`, { channel: 'campus', headers }),
      ]);
      if (looksUnauthenticated(emailResp) || looksUnauthenticated(todoResp) || looksUnauthenticated(msgResp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }

      const parsePortalJson = (body: string, label: string): Record<string, unknown> => {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(body) as Record<string, unknown>;
        } catch {
          throw new AppError('unauthenticated', `融合门户${label}接口返回非 JSON，会话可能已失效`);
        }
        if (parsed.e !== 0 && parsed.e !== undefined) {
          if (isPortalAuthError(parsed)) {
            throw new AppError('unauthenticated', `融合门户${label}接口会话已失效`);
          }
          return {};
        }
        return parsed;
      };

      const ej = parsePortalJson(emailResp.body, '未读邮件');
      const ed = (ej.d && typeof ej.d === 'object' ? ej.d : {}) as Record<string, unknown>;
      const unreadEmails = typeof ed.emailNum === 'number' ? ed.emailNum : Number.parseInt(String(ed.emailNum ?? '0'), 10) || 0;

      const tj = parsePortalJson(todoResp.body, '大厅待办');
      const td = (tj.d && typeof tj.d === 'object' ? tj.d : {}) as Record<string, unknown>;
      const rawTodos = Array.isArray(td.data) ? td.data.slice(0, safeLimit) : [];
      const todos: PortalTodoItem[] = rawTodos
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((rec) => ({
          id: sanitizeExternalText(String(rec.id ?? rec.inst_id ?? ''), 40),
          title: sanitizeExternalText(String(rec.title ?? rec.name ?? rec.app_name ?? ''), 160),
          status: sanitizeExternalText(String(rec.status_name ?? rec.status ?? ''), 40),
          time: sanitizeExternalText(String(rec.create_time ?? rec.time ?? ''), 40),
        }));
      const todoCount = typeof td.total === 'number' ? td.total : todos.length;

      const mj = parsePortalJson(msgResp.body, '群发消息');
      const md = (mj.d && typeof mj.d === 'object' ? mj.d : {}) as Record<string, unknown>;
      const messages = portalMessages(md.data, safeLimit, includeDetails);
      const messageTotal = typeof md.count === 'number' ? md.count : messages.length;
      let unreadMessages = messages.filter((m) => !m.hasRead).length;
      let unreadPreview: PortalMessageItem[] | undefined;
      // The dashboard shows a few recent messages. Older unread items can be on other pages.
      if (messageTotal > messages.length) {
        const unread = await this.auth.http.get(
          `${this.siteBase}/get_msg_list?page=${page}&read_status=unread&limit=${safeLimit}`, { channel: 'campus', headers }
        ).catch(() => null);
        if (unread?.status === 200 && !looksUnauthenticated(unread)) {
          try {
            const { e, d } = JSON.parse(unread.body);
            if (e === 0 && Number.isSafeInteger(d?.count) && d.count >= 0 && Array.isArray(d.data)) {
              unreadPreview = portalMessages(d.data, safeLimit, includeDetails).filter(m => !m.hasRead);
              unreadMessages = d.count;
            }
          } catch {
            // Keep the recent messages and their count if the optional unread query fails.
          }
        }
      }

      return {
        unreadEmails,
        todoCount,
        todos,
        messageTotal,
        unreadMessages,
        messages,
        ...(unreadPreview ? { unreadPreview } : {}),
      };
    });
  }

  async markAllPortalMessagesRead(): Promise<void> {
    return this.setPortalMessagesRead('whole=1');
  }

  async markPortalMessageRead(id: string): Promise<void> {
    if (!/^[1-9]\d{0,19}$/.test(id)) throw new AppError('input', '无效的群发消息编号');
    return this.setPortalMessagesRead('log_id=' + id);
  }

  private async setPortalMessagesRead(query: string): Promise<void> {
    // The portal exposes this write as a GET. Do not wrap it in withReadRetry.
    await this.subsystems.ensureReady('online', false);
    const uncertain = '未能确认群发消息已读状态，请刷新后核对';
    let resp;
    try {
      resp = await this.auth.http.get(`${this.siteBase}/set_msg_read?${query}`, {
        channel: 'campus',
        followRedirects: false,
        headers: {
          Referer: 'https://online.uestc.edu.cn/page/',
          Accept: 'application/json, text/plain, */*',
          'Cache-Control': 'no-store',
        },
      });
    } catch (cause) {
      throw new AppError('uncertain', uncertain, { cause });
    }
    if (looksUnauthenticated(resp) || resp.status === 401 || resp.status === 403) {
      throw new AppError('unauthenticated', '融合门户会话已过期，请重新登录');
    }
    if (resp.status !== 200) throw new AppError('uncertain', uncertain);
    let result: Record<string, unknown>;
    try {
      result = JSON.parse(resp.body);
    } catch {
      throw new AppError('uncertain', uncertain);
    }
    if (!result || typeof result.e !== 'number') throw new AppError('uncertain', uncertain);
    if (result.e !== 0) {
      if (isPortalAuthError(result)) throw new AppError('unauthenticated', '融合门户会话已过期，请重新登录');
      throw new AppError('service', '融合门户未能将群发消息标为已读');
    }
  }

  async searchTeachers(name: string, limit = 20): Promise<{
    query: string;
    count: number;
    teachers: TeacherProfileItem[];
  }> {
    const clean = name.trim();
    if (!clean) {
      throw new AppError('input', '教师检索关键词不能为空');
    }
    if (clean.length > 120) {
      throw new AppError('input', '教师检索关键词长度不能超过 120 个字符');
    }
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    return this.subsystems.withReadRetry('online', async () => {
      const resp = await this.auth.http.get(
        `${this.siteBase}/teacherhome/search?name=${encodeURIComponent(clean)}`,
        {
          channel: 'campus',
          headers: {
            Referer: 'https://online.uestc.edu.cn/page/',
            Accept: 'application/json, text/plain, */*',
          },
        }
      );
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(resp.body) as Record<string, unknown>;
      } catch {
        throw new AppError('schema_changed', '教师主页检索接口返回非 JSON');
      }
      if (json.e !== 0) {
        if (isPortalAuthError(json)) {
          throw new AppError('unauthenticated', '融合门户教师检索返回未认证状态');
        }
        throw new AppError('service', `教师主页检索返回异常：${sanitizeExternalText(String(json.m ?? json.e), 80)}`);
      }
      const arr = Array.isArray(json.d) ? json.d.slice(0, safeLimit) : [];
      const teachers: TeacherProfileItem[] = arr
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((rec) => ({
          name: sanitizeExternalText(String(rec.name ?? ''), 64),
          account: sanitizeExternalText(String(rec.account ?? ''), 32),
          homepageUrl: sanitizeExternalText(String(rec.homepage_url ?? rec.home_url ?? ''), 240),
        }))
        .filter((t) => t.name.length > 0);
      return {
        query: clean,
        count: teachers.length,
        teachers,
      };
    });
  }

  async getEcardInfo(): Promise<{
    source: 'portal' | 'ecard_legacy';
    balanceCny?: number;
    cardNo?: string;
    account?: string;
    validUntil?: string;
    statusCode?: string;
    statusText?: string;
    info: Record<string, string>;
    url: string;
  }> {
    // 优先走融合门户官方一卡通 JSON 接口（公网 1 秒直达，免 --webvpn）
    try {
      const portalRes = await this.subsystems.withReadRetry('online', async () => {
        const url = `${this.siteBase}/get_ykt`;
        const resp = await this.auth.http.get(url, {
          channel: 'campus',
          headers: {
            Referer: 'https://online.uestc.edu.cn/page/',
            Accept: 'application/json, text/plain, */*',
          },
        });
        if (looksUnauthenticated(resp)) {
          throw new AppError('unauthenticated', '融合门户会话已过期');
        }
        let json: Record<string, unknown>;
        try {
          json = JSON.parse(resp.body) as Record<string, unknown>;
        } catch {
          throw new AppError('unauthenticated', '融合门户一卡通接口返回非 JSON，会话可能已失效');
        }
        if (json.e !== 0) {
          if (isPortalAuthError(json)) {
            throw new AppError('unauthenticated', '融合门户一卡通接口会话已失效');
          }
          return null;
        }
        if (!json.d || typeof json.d !== 'object') {
          return null;
        }
        const d = json.d as Record<string, unknown>;
        const rawBal = typeof d.KYE === 'number' ? d.KYE : Number.parseFloat(String(d.KYE ?? ''));
        const balanceCny = Number.isFinite(rawBal) ? Number(rawBal.toFixed(2)) : undefined;
        const cardNo = d.KH !== undefined && d.KH !== null ? sanitizeExternalText(String(d.KH), 32) : '';
        const account = d.YHZH !== undefined && d.YHZH !== null ? sanitizeExternalText(String(d.YHZH), 32) : '';
        const validUntil = d.KYXQ !== undefined && d.KYXQ !== null ? sanitizeExternalText(String(d.KYXQ), 32) : '';
        const statusCode = d.KZTDM !== undefined && d.KZTDM !== null ? sanitizeExternalText(String(d.KZTDM), 16) : '';
        const statusText = statusCode === '1' ? '正常' : statusCode === '2' ? '挂失/冻结' : statusCode || '未知';
        if (account) {
          this.auth.setPrincipal(account);
        }
        const info: Record<string, string> = {};
        if (balanceCny !== undefined) info['余额'] = balanceCny.toFixed(2);
        if (cardNo) info['卡号'] = cardNo;
        if (account) info['学号'] = account;
        if (validUntil) info['有效期'] = validUntil;
        if (statusText) info['卡状态'] = statusText;
        return {
          source: 'portal' as const,
          ...(balanceCny !== undefined ? { balanceCny } : {}),
          ...(cardNo ? { cardNo } : {}),
          ...(account ? { account } : {}),
          ...(validUntil ? { validUntil } : {}),
          ...(statusCode ? { statusCode } : {}),
          statusText,
          info,
          url: redactUrl(url),
        };
      });
      if (portalRes && Object.keys(portalRes.info).length > 0) {
        return portalRes;
      }
    } catch (err) {
      if (err instanceof AppError && err.kind === 'unauthenticated') {
        throw err;
      }
      // 融合门户接口异常时回退旧一卡通门户
    }

    return this.subsystems.withReadRetry('ecard', async () => {
      const url = `${this.ecardBase}/web/guest/personal`;
      const resp = await this.auth.http.get(url, { channel: 'campus' });
      if (looksUnauthenticated(resp) || cardLoginPage(resp.body)) throw new AppError('unauthenticated', '一卡通会话已过期');
      const tables = extractHtmlTables(resp.body);
      const info: Record<string, string> = {};
      for (const t of tables) {
        for (const row of t.rows) {
          for (let i = 0; i + 1 < row.length; i += 2) {
            const k = (row[i] ?? '').replace(/[：:]+$/, '').trim();
            const v = (row[i + 1] ?? '').trim();
            if (k && v && k.length <= 24) info[k] = v;
          }
        }
      }
      const balanceMatch = /余额[^0-9]{0,12}(\d+(?:\.\d{1,2})?)/.exec(stripHtmlTags(resp.body));
      if (balanceMatch?.[1] && !info['余额']) {
        info['余额'] = balanceMatch[1];
      }
      if (Object.keys(info).length === 0) {
        throw new AppError('schema_changed', '未能从一卡通门户提取卡片信息', {
          hint: '一卡通旧门户在校外通常需 --webvpn，或在电子校园卡（支付宝/企微）查看',
          details: { url: redactUrl(resp.url), status: resp.status },
        });
      }
      return { source: 'ecard_legacy' as const, info, url: redactUrl(resp.url) };
    });
  }

  async getEcardBills(options: { startDate?: string; endDate?: string } = {}): Promise<{
    count: number;
    bills: Array<Record<string, string>>;
    recentOnly?: boolean;
  }> {
    if (options.startDate) parseIsoDate(options.startDate);
    if (options.endDate) parseIsoDate(options.endDate);
    return this.subsystems.withReadRetry('ecard', async () => {
      const url = `${this.ecardBase}/web/guest/personal?p_p_id=transDtl_WAR_ecardportlet&p_p_lifecycle=0&p_p_state=exclusive&p_p_mode=view&p_p_col_id=column-4&p_p_col_count=1&_transDtl_WAR_ecardportlet_action=dtlmoreview`;
      const form: Record<string, string> = {};
      if (options.startDate) form.startDate = options.startDate;
      if (options.endDate) form.endDate = options.endDate;
      const resp =
        Object.keys(form).length > 0
          ? await this.auth.http.postForm(url, form, { channel: 'campus' })
          : await this.auth.http.get(url, { channel: 'campus' });
      const ledger = resp.status === 200 ? parseEcardLedger(resp.body, options.startDate, options.endDate) : undefined;
      if (ledger) {
        // Legacy portals may redirect the date-range POST to the default recent transactions tab.
        const recentOnly = /\b(?:trade_table|selDateTime)\b/i.test(resp.body);
        return { count: ledger.length, bills: ledger, ...(recentOnly ? { recentOnly } : {}) };
      }

      const recent = await this.auth.http.get(this.ecardBase + '/web/guest/personal', { channel: 'campus' });
      if (looksUnauthenticated(recent) || cardLoginPage(recent.body)) {
        throw new AppError('unauthenticated', '一卡通门户登录已过期，请重新登录后再查询');
      }
      const bills = recent.status === 200 ? parseEcardLedger(recent.body, options.startDate, options.endDate) : undefined;
      if (!bills) throw new AppError('schema_changed', '一卡通门户没有返回可识别的流水，暂时无法统计消费');
      return { count: bills.length, bills, recentOnly: true };
    });
  }

  /**
   * 一卡通挂失（高危不可逆写操作）：
   * 1) 未传 confirm=true 时绝不发送网络请求，仅返回 dry-run 预演；
   * 2) 确认执行时单次发送（doOnce），绝不自动重放。
   */
  async reportEcardLoss(options: { confirm: boolean; cardPassword?: string }): Promise<{
    dryRun: boolean;
    executed: boolean;
    message: string;
  }> {
    if (!options.confirm) {
      return {
        dryRun: true,
        executed: false,
        message: '一卡通挂失属于高危不可逆操作：当前仅预演，未发送请求。如确认挂失请显式传入 --confirm',
      };
    }
    await this.subsystems.ensureReady('ecard', false);
    const url = `${this.ecardBase}/web/guest/personal?p_p_id=cardInfo_WAR_ecardportlet&p_p_lifecycle=2&p_p_state=normal&p_p_mode=view&p_p_resource_id=loseCard&p_p_cacheability=cacheLevelPage&p_p_col_id=column-2&p_p_col_count=1`;
    const form: Record<string, string> = {};
    if (options.cardPassword) form.password = options.cardPassword;
    let resp;
    try {
      resp = await this.auth.http.postForm(url, form, { channel: 'campus' });
    } catch (err) {
      throw new AppError(
        'uncertain',
        '一卡通挂失请求已发出但网络结果不确定，禁止自动重试；请先查询一卡通状态或联系卡务部核实',
        { cause: err }
      );
    }
    if (looksUnauthenticated(resp)) {
      throw new AppError('unauthenticated', '一卡通会话已过期，未执行挂失');
    }
    return {
      dryRun: false,
      executed: true,
      message: sanitizeExternalText(stripHtmlTags(resp.body) || `HTTP ${resp.status}`, 200),
    };
  }

  async searchLibrary(keyword: string, limit = 20): Promise<{
    keyword: string;
    endpoint: string;
    total: number;
    count: number;
    results: LibraryBookItem[];
  }> {
    const cleanKw = keyword.trim();
    if (!cleanKw) {
      throw new AppError('input', '图书馆检索关键词不能为空');
    }
    if (cleanKw.length > 120) {
      throw new AppError('input', '图书馆检索关键词长度不能超过 120 个字符');
    }
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const endpoint = `${OPAC_BASE}/find/unify/search`;

    let groupCode = OPAC_DEFAULT_GROUP_CODE;
    try {
      const gcResp = await this.auth.http.postJson(
        `${OPAC_BASE}/find/homePage/getGroupCode`,
        { mappingPath: OPAC_MAPPING_PATH },
        {
          channel: 'campus',
          useWebVpn: false,
          timeoutMs: 8_000,
          headers: {
            Referer: `${OPAC_BASE}/`,
            mappingPath: OPAC_MAPPING_PATH,
          },
        }
      );
      const gcJson = JSON.parse(gcResp.body) as { success?: boolean; data?: { groupCode?: string } };
      if (gcJson.success && typeof gcJson.data?.groupCode === 'string' && gcJson.data.groupCode) {
        groupCode = gcJson.data.groupCode;
      }
    } catch {
      // 回退默认成电 groupCode (800310)
    }

    const resp = await this.auth.http.postJson(
      endpoint,
      {
        docCode: [null],
        searchFieldContent: cleanKw,
        searchField: 'keyWord',
        matchMode: '2',
        resourceType: [],
        subject: [],
        discode1: [],
        publisher: [],
        libCode: [],
        locationId: [],
        eCollectionIds: [],
        neweCollectionIds: [],
        curLocationId: [],
        campusId: [],
        kindNo: [],
        collectionName: [],
        author: [],
        langCode: [],
        countryCode: [],
        publishBegin: null,
        publishEnd: null,
        coreInclude: [],
        ddType: [],
        verifyStatus: [],
        group: [],
        sortField: 'relevance',
        sortClause: 'asc',
        page: 1,
        rows: safeLimit,
        onlyOnShelf: null,
        searchItems: null,
        newCoreInclude: [],
        customSub: [],
        customSub0: [],
        indexSearch: 1,
      },
      {
        channel: 'campus',
        useWebVpn: false,
        headers: {
          Referer: `${OPAC_BASE}/`,
          groupCode,
          mappingPath: OPAC_MAPPING_PATH,
          'x-lang': 'CHI',
          'content-language': 'zh_CN',
        },
      }
    );

    let json: Record<string, unknown>;
    try {
      json = JSON.parse(resp.body) as Record<string, unknown>;
    } catch {
      throw new AppError('schema_changed', '图书馆 OPAC 检索返回非 JSON 响应');
    }
    const data = (json.data && typeof json.data === 'object' ? json.data : {}) as Record<string, unknown>;
    const rawList = Array.isArray(data.searchResult) ? data.searchResult : [];
    const results: LibraryBookItem[] = [];
    for (const item of rawList) {
      if (results.length >= safeLimit) break;
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const classArr = Array.isArray(rec.chiClassNo) ? rec.chiClassNo.map(String) : [];
      const absRaw = typeof rec.adstract === 'string'
        ? rec.adstract
        : typeof rec.abstract === 'string'
          ? rec.abstract
          : '';
      const cleanAbs = absRaw ? sanitizeExternalText(absRaw, 220) : '';
      results.push({
        recordId: sanitizeExternalText(String(rec.recordId ?? ''), 40),
        title: sanitizeExternalText(String(rec.title ?? ''), 200),
        author: sanitizeExternalText(String(rec.author ?? ''), 120),
        publisher: sanitizeExternalText(String(rec.publisher ?? ''), 120),
        publishYear: sanitizeExternalText(String(rec.publishYear ?? ''), 16),
        isbn: sanitizeExternalText(String(rec.isbn ?? ''), 32),
        callClassNo: sanitizeExternalText(classArr.join(', '), 64),
        physicalCount: typeof rec.physicalCount === 'number' ? rec.physicalCount : 0,
        ...(cleanAbs ? { abstract: cleanAbs } : {}),
      });
    }

    return {
      keyword: cleanKw,
      endpoint,
      total: typeof data.numFound === 'number' ? data.numFound : results.length,
      count: results.length,
      results,
    };
  }

  async getLibraryBookDetail(recordId: string): Promise<LibraryBookDetail> {
    const cleanId = recordId.trim();
    if (!/^\d{1,15}$/.test(cleanId)) {
      throw new AppError('input', `recordId 必须为 1-15 位数字编号（来源：uestc lib search），收到：${recordId}`);
    }
    const numericId = Number.parseInt(cleanId, 10);
    if (!Number.isSafeInteger(numericId)) {
      throw new AppError('input', `recordId 超出安全整数范围：${recordId}`);
    }
    const headers = {
      Referer: `${OPAC_BASE}/`,
      groupCode: OPAC_DEFAULT_GROUP_CODE,
      mappingPath: OPAC_MAPPING_PATH,
      'x-lang': 'CHI',
      'content-language': 'zh_CN',
    };
    const [detailResp, holdResp] = await Promise.all([
      this.auth.http.get(
        `${OPAC_BASE}/find/searchResultDetail/getBookDetail?recordId=${encodeURIComponent(cleanId)}`,
        { channel: 'campus', useWebVpn: false, headers }
      ),
      this.auth.http.postJson(
        `${OPAC_BASE}/find/physical/groupitems`,
        { recordId: numericId, page: 1, rows: 30 },
        { channel: 'campus', useWebVpn: false, headers }
      ),
    ]);

    if (detailResp.status < 200 || detailResp.status >= 300 || holdResp.status < 200 || holdResp.status >= 300) {
      throw new AppError(
        'service',
        `图书馆 OPAC 详情接口返回异常状态（detail=${detailResp.status}, holdings=${holdResp.status}）`
      );
    }

    const parseObj = (s: string, label: string): Record<string, unknown> => {
      try {
        return JSON.parse(s) as Record<string, unknown>;
      } catch {
        throw new AppError('service', `图书馆 OPAC ${label}接口返回非 JSON 响应`);
      }
    };
    const dj = parseObj(detailResp.body, '书目详情');
    const dd = (dj.data && typeof dj.data === 'object' ? dj.data : {}) as Record<string, unknown>;
    const rawFields = Array.isArray(dd.bean2List) ? dd.bean2List : [];
    const fields: Array<{ label: string; value: string }> = rawFields
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((f) => ({
        label: sanitizeExternalText(String(f.description ?? f.key ?? ''), 48),
        value: sanitizeExternalText(String(f.fieldVal ?? ''), 320),
      }))
      .filter((f) => f.label && f.value);

    const hj = parseObj(holdResp.body, '馆藏单册');
    const rawHoldings = Array.isArray(hj.data) ? hj.data : [];
    const holdings: LibraryHoldingItem[] = rawHoldings
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((h) => {
        const status = sanitizeExternalText(String(h.processType ?? '未知'), 32);
        return {
          callNo: sanitizeExternalText(String(h.callNo ?? ''), 64),
          barcode: sanitizeExternalText(String(h.barcode ?? ''), 40),
          campus: sanitizeExternalText(String(h.curLocationName ?? ''), 48),
          location: sanitizeExternalText(String(h.locationName ?? h.realLocationName ?? ''), 80),
          status,
          available: status.includes('在架') || status.includes('可借'),
        };
      });

    const titleField = fields.find((f) => f.label.includes('题名'))?.value ?? '';
    return {
      recordId: cleanId,
      title: titleField || `馆藏 #${cleanId}`,
      fields,
      totalHoldings: holdings.length,
      availableHoldings: holdings.filter((h) => h.available).length,
      holdings,
    };
  }

  async getLibraryLoans(): Promise<{ currentLoanCount: number; message: string }> {
    return this.subsystems.withReadRetry('online', async () => {
      const resp = await this.auth.http.get(`${this.siteBase}/get_book_num`, {
        channel: 'campus',
        headers: {
          Referer: 'https://online.uestc.edu.cn/page/',
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(resp.body) as Record<string, unknown>;
      } catch {
        throw new AppError('schema_changed', '图书馆借阅统计接口返回非 JSON');
      }
      if (json.e !== 0) {
        if (isPortalAuthError(json)) {
          throw new AppError('unauthenticated', '融合门户借阅统计接口返回未认证状态');
        }
        throw new AppError('service', `借阅统计接口返回异常：${sanitizeExternalText(String(json.m ?? json.e), 80)}`);
      }
      const d = (json.d && typeof json.d === 'object' ? json.d : {}) as Record<string, unknown>;
      const count = typeof d.count === 'number' ? d.count : Number.parseInt(String(d.count ?? '0'), 10);
      return {
        currentLoanCount: Number.isFinite(count) ? count : 0,
        message: typeof json.m === 'string' ? sanitizeExternalText(json.m, 64) : 'ok',
      };
    });
  }

  getCalendar(options: { overrides?: CampusCalendarTerm[]; year?: string; icsPath?: string; xlsxPath?: string; nowDate?: Date } = {}): {
    today: string;
    currentTerm: CampusCalendarTerm | null;
    currentWeek: number | null;
    terms: CampusCalendarTerm[];
    ics?: { file: string; events: number };
    xlsx?: { file: string; events: number };
  } {
    const now = options.nowDate ?? new Date();
    const bjNow = new Date(now.getTime() + 8 * 3600 * 1000);
    const todayIso = bjNow.toISOString().slice(0, 10);
    const todayUtc = parseIsoDate(todayIso);

    const calendar = [...(options.overrides ?? []), ...UESTC_CALENDAR_REFERENCE].filter(
      (t, i, all) => all.findIndex(other => other.academicYear===t.academicYear &&
        other.semester.slice(0,4)===t.semester.slice(0,4)) === i);
    const terms = options.year ? calendar.filter(t=>t.academicYear===options.year) : calendar;

    let currentTerm: CampusCalendarTerm | null = null;
    let currentWeek: number | null = null;
    for (const term of calendar) {
      const start = parseIsoDate(term.startDate);
      const diffDays = Math.floor((todayUtc.getTime() - start.getTime()) / (24 * 3600 * 1000));
      const week = Math.floor(diffDays / 7) + 1;
      if (week >= 1 && week <= term.totalWeeks) {
        currentTerm = term;
        currentWeek = week;
        break;
      }
    }

    let exportMeta: { file: string; events: number } | undefined;
    if (options.icsPath || options.xlsxPath) {
      const events: IcsEvent[] = [];
      for (const term of terms) {
        const start = parseIsoDate(term.startDate);
        for (let w = 1; w <= term.totalWeeks; w++) {
          const wkStart = addDaysUtc(start, (w - 1) * 7);
          const wkEnd = addDaysUtc(wkStart, 1);
          events.push({
            uidSeed: `cal|${term.academicYear}|${term.semester}|w${w}`,
            summary: `UESTC ${term.academicYear} ${term.semester} 第${w}周`,
            description: term.note,
            date: formatUtcYmd(wkStart),
            endDateExclusive: formatUtcYmd(wkEnd),
          });
        }
      }
      const saved = writeCalendarFile(options, 'UESTC 校历', events);
      exportMeta = { file: saved, events: events.length };
    }

    return {
      today: todayIso,
      currentTerm,
      currentWeek,
      terms,
      ...(exportMeta ? (options.xlsxPath ? { xlsx: exportMeta } : { ics: exportMeta }) : {}),
    };
  }

  getBusSchedule(route: 'qsh-sh' | 'sh-qsh' | 'campus' | 'all' = 'all'): {
    routes: BusRouteInfo[];
  } {
    const routes =
      route === 'all'
        ? [...UESTC_BUS_REFERENCE]
        : UESTC_BUS_REFERENCE.filter((r) => r.direction === route);
    return { routes };
  }

  getNextBusSchedule(
    route: 'qsh-sh' | 'sh-qsh' | 'all' = 'all',
    nowDate?: Date
  ): {
    nowBeijing: string;
    dayType: 'weekday' | 'weekend';
    departures: NextBusDeparture[];
  } {
    const now = nowDate ?? new Date();
    const bj = new Date(now.getTime() + 8 * 3600 * 1000);
    const hh = bj.getUTCHours();
    const mm = bj.getUTCMinutes();
    const ss = bj.getUTCSeconds();
    const nowSecs = hh * 3600 + mm * 60 + ss;
    const dow = bj.getUTCDay();
    const dayType: 'weekday' | 'weekend' = dow === 0 || dow === 6 ? 'weekend' : 'weekday';
    const nextDow = (dow + 1) % 7;
    const nextDayType: 'weekday' | 'weekend' = nextDow === 0 || nextDow === 6 ? 'weekend' : 'weekday';
    const nowBeijing = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    const dirs: Array<'qsh-sh' | 'sh-qsh'> =
      route === 'all' ? ['qsh-sh', 'sh-qsh'] : [route];

    const departures: NextBusDeparture[] = dirs.map((dir) => {
      const ref = UESTC_BUS_REFERENCE.find((r) => r.direction === dir)!;
      const times = SHUTTLE_DEPARTURES[dir][dayType];
      const upcoming: string[] = [];
      let minutesUntil: number | null = null;
      for (const t of times) {
        const [th, tm] = t.split(':').map((n) => Number.parseInt(n, 10));
        const depSecs = ((th ?? 0) * 60 + (tm ?? 0)) * 60;
        if (depSecs > nowSecs) {
          if (minutesUntil === null) minutesUntil = Math.ceil((depSecs - nowSecs) / 60);
          upcoming.push(t);
          if (upcoming.length >= 3) break;
        }
      }
      const nextDayFirst = SHUTTLE_DEPARTURES[dir][nextDayType][0];
      return {
        direction: dir,
        routeName: ref.name,
        boardingPoint: ref.boardingPoint,
        nextTime: upcoming[0] ?? null,
        minutesUntil,
        upcoming,
        dayType,
        ...(upcoming.length === 0 && nextDayFirst ? { nextDayFirst, nextDayType } : {}),
      };
    });

    return { nowBeijing, dayType, departures };
  }

  async checkSubsystemSso(name: SubsystemName): Promise<{
    subsystem: SubsystemName;
    label: string;
    ready: boolean;
    landedUrl: string;
    status: number;
  }> {
    const entry = SUBSYSTEM_REGISTRY[name];
    const res = await this.subsystems.ensureReady(name, true);
    return {
      subsystem: name,
      label: entry.label,
      ready: true,
      landedUrl: res.url,
      status: res.status,
    };
  }

  buildWebVpnProxyUrl(targetUrl: string): { originalUrl: string; webvpnUrl: string } {
    return {
      originalUrl: redactUrl(targetUrl),
      webvpnUrl: toWebVpnUrl(targetUrl),
    };
  }

  private async getOnlineJson<T>(endpoint: string): Promise<T> {
    const originBase = this.siteBase.replace(/\/site\/?$/, '');
    return this.subsystems.withReadRetry('online', async () => {
      const resp = await this.auth.http.get(`${originBase}${endpoint}`, {
        channel: 'campus',
        headers: {
          Referer: `${originBase}/page/`,
          Accept: 'application/json, text/plain, */*',
        },
      });
      assertNotAntiBotChallenge(resp, '融合门户');
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已失效，请重新登录');
      }
      if (resp.status < 200 || resp.status >= 300) {
        throw new AppError('service', `融合门户接口请求失败（HTTP ${resp.status}）`);
      }
      let json: { e?: number; m?: string; d?: T };
      try {
        json = JSON.parse(resp.body) as { e?: number; m?: string; d?: T };
      } catch {
        throw new AppError('schema_changed', '融合门户接口返回非 JSON 数据');
      }
      if (isPortalAuthError(json as Record<string, unknown>)) {
        throw new AppError('unauthenticated', '融合门户会话已失效，请重新登录');
      }
      if (json.e !== 0) {
        throw new AppError('service', `融合门户接口返回异常：${sanitizeExternalText(json.m || '未知错误', 120)}`);
      }
      return json.d as T;
    });
  }

  async syncCalendarTerms(year?: string): Promise<{
    academicYear: string;
    count: number;
    terms: CampusCalendarTerm[];
  }> {
    let targetYear = year?.trim();
    if (targetYear && !/^\d{4}-\d{4}$/.test(targetYear)) {
      throw new AppError('input', '学年格式应为 YYYY-YYYY，例如 2026-2027');
    }
    if (!targetYear) {
      const bjNow = new Date(Date.now() + 8 * 3600 * 1000);
      const y = bjNow.getUTCFullYear();
      const m = bjNow.getUTCMonth() + 1;
      targetYear = m >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
    }
    const raw = await this.getOnlineJson<Array<Record<string, unknown>>>(
      `/site/schedule/get_schedule_term?year=${encodeURIComponent(targetYear)}`
    );
    const list = Array.isArray(raw) ? raw : [];
    const terms: CampusCalendarTerm[] = [];
    for (const row of list) {
      const ay = typeof row.year === 'string' ? row.year.trim() : '';
      const termNum = row.term !== undefined ? String(row.term).trim() : '';
      const startDate = typeof row.startday === 'string' ? row.startday.trim().slice(0, 10) : '';
      const totalWeeks = Number(row.countweek);
      if (!/^\d{4}-\d{4}$/.test(ay) || !/^[123]$/.test(termNum) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) continue;
      try {
        parseIsoDate(startDate);
      } catch {
        continue;
      }
      if (!Number.isInteger(totalWeeks) || totalWeeks < 1 || totalWeeks > 30) continue;
      terms.push({
        academicYear: ay,
        semester: `第${termNum}学期`,
        startDate,
        totalWeeks,
        note: '融合门户官方校历',
      });
    }
    if (!terms.length) {
      throw new AppError('schema_changed', '融合门户校历接口未返回有效学期数据');
    }
    return { academicYear: targetYear, count: terms.length, terms };
  }

  async getPortalWorkflows(limit = 10, page = 1): Promise<{
    total: number;
    page: number;
    limit: number;
    items: PortalWorkflowItem[];
  }> {
    if (!Number.isInteger(page) || page < 1 || page > 200) throw new AppError('input', 'page 必须为 1 至 200 的整数');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new AppError('input', 'limit 必须为 1 至 50 的整数');
    const data = await this.getOnlineJson<{ total?: number; data?: Array<Record<string, unknown>> }>(
      `/site/get_officeflow_inst?page=${page}&size=${limit}`
    );
    const rawList = Array.isArray(data?.data) ? data.data : [];
    const items: PortalWorkflowItem[] = rawList.map((row) => {
      const safeUrl = sanitizeExternalHttpUrl(row.form_url_view);
      const pct = Number(row.percent);
      return {
        id: String(row.id ?? ''),
        appName: sanitizeExternalText(String(row.third_app_name || row.app_name || row.name || ''), 120),
        title: sanitizeExternalText(String(row.third_inst_name || row.third_app_name || row.name || ''), 160),
        department: sanitizeExternalText(String(row.department_name || ''), 80),
        statusCode: Number.isFinite(Number(row.inst_status)) ? Number(row.inst_status) : 0,
        nodeName: sanitizeExternalText(String(row.node_name || ''), 80),
        percent: Number.isFinite(pct) ? pct : null,
        created: sanitizeExternalText(String(row.created || row.inst_created || ''), 40),
        updated: sanitizeExternalText(String(row.updated || ''), 40),
        finished: sanitizeExternalText(String(row.inst_finished || ''), 40),
        ...(safeUrl ? { viewUrl: safeUrl } : {}),
      };
    });
    return {
      total: Number.isFinite(Number(data?.total)) ? Number(data.total) : items.length,
      page,
      limit,
      items,
    };
  }

  async getPortalNewsCenter(limit = 10, page = 1, tagId?: string): Promise<{
    page: number;
    limit: number;
    count: number;
    items: PortalNewsItem[];
  }> {
    if (!Number.isInteger(page) || page < 1 || page > 200) throw new AppError('input', 'page 必须为 1 至 200 的整数');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new AppError('input', 'limit 必须为 1 至 50 的整数');
    if (tagId && !/^\d{1,8}$/.test(tagId)) throw new AppError('input', 'tagId 必须为纯数字');
    const query = `/site/NewsCenter/getNewsList?page=${page}&size=${limit}${tagId ? `&tag_id=${tagId}` : ''}`;
    const data = await this.getOnlineJson<{ data?: Array<Record<string, unknown>> }>(query);
    const rawList = Array.isArray(data?.data) ? data.data : [];
    const items: PortalNewsItem[] = rawList.map((row) => ({
      id: String(row.id ?? ''),
      title: sanitizeExternalText(String(row.title || ''), 240),
      publishTime: sanitizeExternalText(String(row.createdate || ''), 40),
      updatedAt: sanitizeExternalText(String(row.updatedate || ''), 40),
      summary: sanitizeExternalText(String(row.ai_summary || ''), 400),
      type: Number.isFinite(Number(row.type)) ? Number(row.type) : 0,
    }));
    return { page, limit, count: items.length, items };
  }

  async getPortalNewsDetail(id: string): Promise<{
    id: string;
    title: string;
    publishTime: string;
    summary: string;
    parts: NoticePart[];
  }> {
    if (!/^\d{1,12}$/.test(id)) throw new AppError('input', `无效的门户新闻编号：${id}`);
    const data = await this.getOnlineJson<Record<string, unknown>>(
      `/site/NewsCenter/getNewsDetail?id=${encodeURIComponent(id)}`
    );
    const title = sanitizeExternalText(String(data?.title || ''), 240);
    const publishTime = sanitizeExternalText(String(data?.createdate || data?.publish_time || ''), 40);
    const summary = sanitizeExternalText(String(data?.ai_summary || ''), 400);
    const rawHtml = String(data?.content || data?.body || data?.detail || '');
    const parts = rawHtml ? noticeParts(rawHtml, undefined, `${this.siteBase}/page/`) : [];
    if (!parts.length && summary) {
      parts.push({ text: summary });
    }
    return { id, title, publishTime, summary, parts };
  }

  async getCampusHotArticles(limit = 10): Promise<{
    total: number;
    count: number;
    items: CampusHotArticleItem[];
  }> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new AppError('input', 'limit 必须为 1 至 50 的整数');
    const data = await this.getOnlineJson<{ total?: number; list?: Array<Record<string, unknown>> }>(
      '/site/media-7days-rewen-list'
    );
    const rawList = Array.isArray(data?.list) ? data.list : [];
    const items: CampusHotArticleItem[] = rawList.slice(0, limit).map((row) => {
      const safeUrl = sanitizeExternalHttpUrl(row.url) ?? '';
      return {
        id: String(row.id ?? ''),
        source: sanitizeExternalText(String(row.name || ''), 60),
        title: sanitizeExternalText(String(row.title || ''), 240),
        url: safeUrl,
        readCount: Number.isFinite(Number(row.readnum_newest)) ? Number(row.readnum_newest) : 0,
      };
    });
    return {
      total: Number.isFinite(Number(data?.total)) ? Number(data.total) : rawList.length,
      count: items.length,
      items,
    };
  }

  async searchPortalApps(keyword = '', limit = 20): Promise<{
    total: number;
    matched: number;
    items: PortalAppItem[];
  }> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new AppError('input', 'limit 必须为 1 至 100 的整数');
    const data = await this.getOnlineJson<Array<Record<string, unknown>>>('/site/app_all_lists');
    const rawList = Array.isArray(data) ? data : [];
    const q = keyword.trim().toLowerCase();
    const mapped: PortalAppItem[] = rawList
      .map((row) => {
        const pc = portalEntryUrl(row.pc_url);
        const mob = portalEntryUrl(row.mobile_url);
        return {
          id: String(row.id ?? ''),
          name: sanitizeExternalText(String(row.name || ''), 120),
          ...(pc ? { pcUrl: pc } : {}),
          ...(mob ? { mobileUrl: mob } : {}),
          clicks: Number.isFinite(Number(row.click)) ? Number(row.click) : 0,
          // Remove markup before truncation so long image attributes cannot spill into search results.
          tip: sanitizeExternalText(stripHtmlTags(decodeHtmlEntities(String(row.tishi_content || ''))), 200),
        };
      })
      .filter((item) => item.name && (!q || item.name.toLowerCase().includes(q) || item.tip.toLowerCase().includes(q)))
      .sort((a, b) => b.clicks - a.clicks);

    return {
      total: rawList.length,
      matched: mapped.length,
      items: mapped.slice(0, limit),
    };
  }

  async getCalendarAnnotations(startDate?: string, endDate?: string): Promise<{
    startDate: string;
    endDate: string;
    count: number;
    items: CalendarAnnotationItem[];
  }> {
    const bjNow = new Date(Date.now() + 8 * 3600 * 1000);
    const defaultStart = bjNow.toISOString().slice(0, 8) + '01';
    const endDt = addDaysUtc(parseIsoDate(defaultStart), 35);
    const defaultEnd = `${String(endDt.getUTCFullYear()).padStart(4, '0')}-${String(endDt.getUTCMonth() + 1).padStart(2, '0')}-${String(endDt.getUTCDate()).padStart(2, '0')}`;
    const start = (startDate ?? defaultStart).trim();
    const end = (endDate ?? defaultEnd).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      throw new AppError('input', '日历日期格式应为 YYYY-MM-DD');
    }
    const diffDays = (+parseIsoDate(end) - +parseIsoDate(start)) / 86400000;
    if (!Number.isFinite(diffDays) || diffDays < 0 || diffDays > 180) {
      throw new AppError('input', '日历标注查询范围须在 0 至 180 天之间');
    }
    const raw = await this.getOnlineJson<Array<Record<string, unknown>>>(
      `/site/schedule/get_schedule_calendar?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`
    );
    const list = Array.isArray(raw) ? raw : [];
    const items: CalendarAnnotationItem[] = list
      .map((row) => ({
        date: sanitizeExternalText(String(row.date ?? ''), 20),
        shortDesc: sanitizeExternalText(String(row.short_desc ?? ''), 80),
        longDesc: sanitizeExternalText(String(row.long_desc ?? ''), 200),
        isHoliday: Number(row.is_holiday) === 1 || row.is_holiday === true,
        color: sanitizeExternalText(String(row.color ?? ''), 24),
      }))
      .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date));
    return { startDate: start, endDate: end, count: items.length, items };
  }

  async getCampusResources(limit = 20, page = 1): Promise<{
    page: number;
    limit: number;
    count: number;
    items: CampusResourceItem[];
  }> {
    if (!Number.isInteger(page) || page < 1 || page > 100) throw new AppError('input', 'page 必须为 1 至 100 的整数');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new AppError('input', 'limit 必须为 1 至 50 的整数');
    const raw = await this.getOnlineJson<Array<Record<string, unknown>>>(
      `/site/Resource/getList?page=${page}&size=${limit}`
    );
    const list = Array.isArray(raw) ? raw : [];
    const items: CampusResourceItem[] = list
      .map((row) => {
        const safeUrl = portalEntryUrl(row.url);
        return {
          id: String(row.id ?? ''),
          name: sanitizeExternalText(String(row.name ?? ''), 120),
          ...(safeUrl ? { url: safeUrl } : {}),
        };
      })
      .filter((item) => item.name);
    return { page, limit, count: items.length, items };
  }

  async runDoctor(): Promise<{
    recommendWebVpn: boolean;
    checks: DoctorCheckResult[];
  }> {
    const targets: Array<{ name: string; url: string }> = [
      { name: 'idas', url: 'https://idas.uestc.edu.cn/authserver/login' },
      { name: 'online', url: 'https://online.uestc.edu.cn/page/' },
      { name: 'eams', url: 'https://eams.uestc.edu.cn/eams/login.action' },
      { name: 'webvpn', url: 'https://webvpn.uestc.edu.cn/' },
      { name: 'opac', url: 'https://opac.uestc.edu.cn/' },
      { name: 'ecard_legacy', url: 'https://ecard.uestc.edu.cn/' },
      { name: 'yjsjy', url: 'https://yjsjy.uestc.edu.cn/pyxx/jzsso/login' },
    ];

    const probeClient = this.auth.http.clone({ cookies: new CookieJar(), useWebVpn: false, timeoutMs: 6_000 });
    const checks = await Promise.all(
      targets.map(async (t): Promise<DoctorCheckResult> => {
        const start = Date.now();
        try {
          const resp = await probeClient.get(t.url, {
            channel: 'campus',
            timeoutMs: 6_000,
            followRedirects: false,
            useWebVpn: false,
          });
          return {
            name: t.name,
            url: t.url,
            reachable: resp.status >= 200 && resp.status < 400,
            status: resp.status,
            latencyMs: Date.now() - start,
          };
        } catch (err) {
          return {
            name: t.name,
            url: t.url,
            reachable: false,
            latencyMs: Date.now() - start,
            error: sanitizeExternalText(err instanceof Error ? err.message : String(err), 140),
          };
        }
      })
    );

    const ecardReachable = checks.find((c) => c.name === 'ecard_legacy')?.reachable ?? false;
    const webvpnReachable = checks.find((c) => c.name === 'webvpn')?.reachable ?? false;
    return {
      recommendWebVpn: !ecardReachable && webvpnReachable,
      checks,
    };
  }
}
