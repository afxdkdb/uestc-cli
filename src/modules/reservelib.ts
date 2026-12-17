import type { UestcAuth } from '../auth/idas.js';
import {
  assertNotAntiBotChallenge,
  looksUnauthenticated,
  type SubsystemManager,
} from '../auth/subsystem.js';
import { AppError } from '../core/errors.js';
import type { SafeHttpClient } from '../core/http.js';
import { redactUrl, sanitizeExternalText } from '../core/redact.js';
import { toWebVpnUrl } from '../core/webvpn.js';

export interface LibrarySeatNode {
  id: number;
  name: string;
  totalCount: number;
  remainCount: number;
  occupiedCount: number;
  occupancyPct: number;
  children: LibrarySeatNode[];
}

export interface LibraryStudyRoomType {
  uuid: string;
  kindId: number;
  kindName: string;
  kindClass: number;
  kindProp: number;
}

const DEFAULT_RESERVELIB_BASE = 'https://reservelib.uestc.edu.cn';
const IDAS_LOGIN_ORIGIN = 'https://idas.uestc.edu.cn';

function isAllowedTargetOrigin(candidate: URL, allowedOrigin: string): boolean {
  if (candidate.origin === allowedOrigin) return true;
  if (candidate.hostname === 'webvpn.uestc.edu.cn' && candidate.protocol === 'https:') {
    return true;
  }
  return false;
}

function mapSeatNode(
  raw: Record<string, unknown>,
  depth = 0,
  budget = { count: 0 }
): LibrarySeatNode | null {
  if (depth > 8 || ++budget.count > 5000) {
    throw new AppError('schema_changed', '图书馆座位数据层级或节点数超出安全上限');
  }
  const id = Number(raw.id);
  const name = sanitizeExternalText(String(raw.name ?? ''), 100);
  if (!Number.isFinite(id) || !name) return null;
  if (typeof raw.totalCount !== 'number' || typeof raw.remainCount !== 'number') {
    throw new AppError('schema_changed', '图书馆座位统计字段结构已变更');
  }
  const totalCount = Math.max(0, raw.totalCount);
  const remainCount = Math.max(0, Math.min(totalCount || Number.MAX_SAFE_INTEGER, raw.remainCount));
  const occupiedCount = Math.max(0, totalCount - remainCount);
  const occupancyPct = totalCount > 0 ? Math.round((occupiedCount / totalCount) * 100) : 0;
  const rawChildren = Array.isArray(raw.children) ? raw.children : [];
  const children: LibrarySeatNode[] = [];
  for (const child of rawChildren) {
    if (child && typeof child === 'object') {
      const mapped = mapSeatNode(child as Record<string, unknown>, depth + 1, budget);
      if (mapped) children.push(mapped);
    }
  }
  return {
    id,
    name,
    totalCount,
    remainCount,
    occupiedCount,
    occupancyPct,
    children,
  };
}

export class ReserveLibService {
  private readonly baseUrl: string;
  private readonly baseOrigin: string;
  private readonly http: SafeHttpClient;
  private readyAt = 0;
  private inFlightReady: Promise<void> | null = null;
  private inFlightRelogin: Promise<boolean> | null = null;

  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    baseUrl = DEFAULT_RESERVELIB_BASE,
    httpClient?: SafeHttpClient
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.baseOrigin = new URL(this.baseUrl).origin;
    this.http = httpClient ?? auth.http;
  }

  private async ensureSessionReady(force = false): Promise<void> {
    if (!force && Date.now() - this.readyAt < 10 * 60_000) {
      return;
    }
    if (this.inFlightReady) {
      return this.inFlightReady;
    }
    const p = this.performCasBootstrap().finally(() => {
      this.inFlightReady = null;
    });
    this.inFlightReady = p;
    return p;
  }

  private async performCasBootstrap(): Promise<void> {
    if (this.http.useWebVpn) {
      await this.subsystems.ensureReady('webvpn', false);
    }
    const addrUrl = `${this.baseUrl}/ic-web/auth/address?finalAddress=${encodeURIComponent(this.baseUrl)}&errPageUrl=${encodeURIComponent(this.baseUrl)}&manager=false&consoleType=16`;
    const addrResp = await this.http.get(addrUrl, {
      channel: 'campus',
      headers: { Accept: 'application/json' },
    });
    assertNotAntiBotChallenge(addrResp, '图书馆预约系统');
    if (addrResp.status < 200 || addrResp.status >= 300) {
      throw new AppError('service', `获取图书馆预约登录入口失败（HTTP ${addrResp.status}）`);
    }
    let toLoginRaw = '';
    try {
      const parsed = JSON.parse(addrResp.body) as { code?: number; data?: unknown };
      toLoginRaw = typeof parsed.data === 'string' ? parsed.data.trim() : '';
    } catch {
      throw new AppError('schema_changed', '图书馆预约登录入口返回非 JSON 响应');
    }
    if (!toLoginRaw) {
      throw new AppError('schema_changed', '图书馆预约登录入口未返回跳转地址');
    }

    let toLoginUrl: URL;
    try {
      toLoginUrl = new URL(toLoginRaw);
    } catch {
      throw new AppError('security', '图书馆预约登录入口返回了非法 URL');
    }
    if (toLoginUrl.origin !== this.baseOrigin || toLoginUrl.username || toLoginUrl.password) {
      throw new AppError('security', `图书馆预约登录入口域名异常：${redactUrl(toLoginUrl.href)}`);
    }

    const hop1 = await this.http.get(toLoginUrl.href, {
      channel: 'campus',
      followRedirects: false,
    });
    assertNotAntiBotChallenge(hop1, '图书馆预约系统');
    const loc1 = hop1.headers.get('location') ?? '';
    if (hop1.status < 300 || hop1.status >= 400 || !loc1) {
      throw new AppError('unauthenticated', '图书馆预约单点登录未返回认证跳转，请先登录统一身份认证');
    }

    // WebVPN 会把 Location 重写成 /https/<hex>/authserver/login?...，需要还原成直连 idas.uestc.edu.cn 以携带 CASTGC
    let rawIdasUrl: URL;
    try {
      const resolved1 = new URL(loc1, toLoginUrl);
      const marker = '/authserver/login';
      const idx = resolved1.pathname.indexOf(marker);
      if (resolved1.origin === IDAS_LOGIN_ORIGIN && idx === 0) {
        rawIdasUrl = resolved1;
      } else if (resolved1.hostname === 'webvpn.uestc.edu.cn' && idx > 0) {
        rawIdasUrl = new URL(`${IDAS_LOGIN_ORIGIN}${resolved1.pathname.slice(idx)}${resolved1.search}`);
      } else {
        throw new AppError('security', `图书馆单点登录跳转目标不受信任：${redactUrl(resolved1.href)}`);
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError('security', '图书馆单点登录跳转地址格式异常');
    }

    const hop2 = await this.http.get(rawIdasUrl.href, {
      channel: 'campus',
      useWebVpn: false,
      followRedirects: false,
    });
    assertNotAntiBotChallenge(hop2, '统一身份认证');
    const loc2 = hop2.headers.get('location') ?? '';
    let loc2Url: URL | null = null;
    try {
      if (loc2) loc2Url = new URL(loc2, rawIdasUrl);
    } catch {
      loc2Url = null;
    }
    if (
      !loc2Url ||
      (loc2Url.origin === IDAS_LOGIN_ORIGIN &&
        (loc2Url.pathname.includes('/authserver/login') || loc2Url.pathname.includes('reAuth')))
    ) {
      throw new AppError('unauthenticated', '统一身份认证会话已失效，无法登录图书馆预约系统', {
        hint: '请先执行 `uestc auth login-wechat` 或 `uestc auth login` 后重试',
      });
    }

    let callbackUrl: URL;
    try {
      callbackUrl = new URL(loc2, rawIdasUrl);
    } catch {
      throw new AppError('security', '统一身份认证回跳地址格式异常');
    }
    if (!isAllowedTargetOrigin(callbackUrl, this.baseOrigin) || callbackUrl.username || callbackUrl.password) {
      throw new AppError('security', `统一身份认证回跳目标不在白名单：${redactUrl(callbackUrl.href)}`);
    }

    const targetHref =
      this.http.useWebVpn && callbackUrl.origin === this.baseOrigin
        ? toWebVpnUrl(callbackUrl.href)
        : callbackUrl.href;
    const hop3 = await this.http.get(targetHref, { channel: 'campus' });
    assertNotAntiBotChallenge(hop3, '图书馆预约系统');
    if (looksUnauthenticated(hop3) || hop3.status >= 400) {
      throw new AppError('unauthenticated', `图书馆预约系统认证未完成（HTTP ${hop3.status}）`);
    }
    this.readyAt = Date.now();
  }

  private async runSingleFlightRelogin(): Promise<boolean> {
    if (!this.inFlightRelogin) {
      this.inFlightRelogin = this.auth.trySilentRelogin().finally(() => {
        this.inFlightRelogin = null;
      });
    }
    return this.inFlightRelogin;
  }

  private async getIcJson<T>(endpoint: string): Promise<T> {
    const exec = async (retried: boolean): Promise<T> => {
      await this.ensureSessionReady(retried);
      const resp = await this.http.get(`${this.baseUrl}${endpoint}`, {
        channel: 'campus',
        headers: {
          Accept: 'application/json, text/plain, */*',
          Referer: `${this.baseUrl}/`,
        },
      });
      assertNotAntiBotChallenge(resp, '图书馆预约系统');
      if (resp.status === 401 || resp.status === 403 || looksUnauthenticated(resp)) {
        this.readyAt = 0;
        if (!retried && (await this.runSingleFlightRelogin())) {
          return exec(true);
        }
        throw new AppError('unauthenticated', '图书馆预约系统未登录或无访问权限（校外请加 --webvpn）');
      }
      if (resp.status < 200 || resp.status >= 300) {
        throw new AppError('service', `图书馆预约接口请求失败（HTTP ${resp.status}）`);
      }
      let json: { code?: number; message?: string; data?: T };
      try {
        json = JSON.parse(resp.body) as { code?: number; message?: string; data?: T };
      } catch {
        throw new AppError('schema_changed', '图书馆预约接口返回非 JSON 数据');
      }
      if (json.code === 300) {
        this.readyAt = 0;
        if (!retried) {
          return exec(true);
        }
        throw new AppError('unauthenticated', '图书馆预约系统登录已失效，请重新登录');
      }
      if (json.code !== 0) {
        throw new AppError(
          'service',
          `图书馆预约接口返回异常：${sanitizeExternalText(json.message || '未知错误', 120)}`
        );
      }
      return json.data as T;
    };
    return exec(false);
  }

  async getSeatAvailability(): Promise<{
    totalSeats: number;
    remainSeats: number;
    occupancyPct: number;
    campuses: LibrarySeatNode[];
  }> {
    const raw = await this.getIcJson<Array<Record<string, unknown>>>('/ic-web/seatMenu');
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new AppError('schema_changed', '图书馆座位接口返回为空或结构已变更');
    }
    const campuses: LibrarySeatNode[] = [];
    const budget = { count: 0 };
    for (const item of raw) {
      if (item && typeof item === 'object') {
        const mapped = mapSeatNode(item, 0, budget);
        if (mapped) campuses.push(mapped);
      }
    }
    if (!campuses.length) {
      throw new AppError('schema_changed', '未能解析图书馆校区座位数据');
    }
    const totalSeats = campuses.reduce((acc, c) => acc + c.totalCount, 0);
    const remainSeats = campuses.reduce((acc, c) => acc + c.remainCount, 0);
    const occupancyPct = totalSeats > 0 ? Math.round(((totalSeats - remainSeats) / totalSeats) * 100) : 0;
    return {
      totalSeats,
      remainSeats,
      occupancyPct,
      campuses,
    };
  }

  async getStudyRoomMenu(): Promise<{
    count: number;
    rooms: LibraryStudyRoomType[];
  }> {
    const raw = await this.getIcJson<Array<Record<string, unknown>>>('/ic-web/roomMenu');
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new AppError('schema_changed', '图书馆研修室接口返回为空或结构已变更');
    }
    const rooms: LibraryStudyRoomType[] = raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        uuid: sanitizeExternalText(String(item.uuid ?? ''), 64),
        kindId: Number(item.kindId) || 0,
        kindName: sanitizeExternalText(String(item.kindName ?? ''), 120),
        kindClass: Number(item.kindClass) || 0,
        kindProp: Number(item.kindProp) || 0,
      }))
      .filter((r) => r.kindId > 0 && r.kindName);
    if (!rooms.length) {
      throw new AppError('schema_changed', '未能解析图书馆研修室类型列表');
    }
    return {
      count: rooms.length,
      rooms,
    };
  }
}
