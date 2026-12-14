import { AppError } from '../core/errors.js';
import type { SafeHttpClient, SafeResponse } from '../core/http.js';
import { redactUrl } from '../core/redact.js';
import type { UestcAuth } from './idas.js';
import { isReauthUrl } from './reauth.js';

export type SubsystemName =
  | 'online'
  | 'eams'
  | 'yjsjy'
  | 'webvpn'
  | 'ecard'
  | 'mooc'
  | 'seek'
  | 'jzsz';

export interface SubsystemEntry {
  name: SubsystemName;
  label: string;
  ssoUrl: string;
  verifyUrl?: string;
}

export const SUBSYSTEM_REGISTRY: Record<SubsystemName, SubsystemEntry> = {
  online: {
    name: 'online',
    label: '网上服务大厅 / 融合门户',
    ssoUrl: 'https://online.uestc.edu.cn/common/actionCasLogin?redirect_url=https://online.uestc.edu.cn/page/',
    verifyUrl: 'https://online.uestc.edu.cn/site/user_info',
  },
  eams: {
    name: 'eams',
    label: '本科教务系统 (EAMS)',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=https%3A%2F%2Feams.uestc.edu.cn%2Feams%2Flogin.action',
  },
  yjsjy: {
    name: 'yjsjy',
    label: '研究生培养管理系统',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=http%3A%2F%2Fyjsjy.uestc.edu.cn%2Fpyxx%2Fjzsso%2Flogin',
  },
  webvpn: {
    name: 'webvpn',
    label: '校园 WebVPN',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=https%3A%2F%2Fwebvpn.uestc.edu.cn%2Flogin%3Fcas_login%3Dtrue',
  },
  ecard: {
    name: 'ecard',
    label: '校园一卡通门户',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=https%3A%2F%2Fecard.uestc.edu.cn%2Fcaslogin.jsp',
  },
  mooc: {
    name: 'mooc',
    label: '成电学堂 (MOOC)',
    ssoUrl: 'https://mooc2.uestc.edu.cn:8643/auth/realms/uestc/protocol/openid-connect/auth?client_id=menu&response_type=code&redirect_uri=https://mooc.uestc.edu.cn/api/callback&state=1&login=true&scope=openid&realms=uestc',
  },
  seek: {
    name: 'seek',
    label: '成电 Seek (AI 助手)',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=https%3A%2F%2Fchat.uestc.edu.cn%2Funifiedlogin%2Fv1%2Fcas%2Flogin%3Fredirect_url%3D%2Fterminator%2Fagent%2Fhome',
  },
  jzsz: {
    name: 'jzsz',
    label: '智慧学工 / 精准思政',
    ssoUrl: 'https://idas.uestc.edu.cn/authserver/login?service=https%3A%2F%2Fjzsz.uestc.edu.cn%2F',
  },
};

export function looksUnauthenticated(resp: SafeResponse): boolean {
  if (resp.status === 401) return true;
  if (resp.url.includes('/authserver/login')) return true;
  if (resp.url.includes('webvpn.uestc.edu.cn/login')) return true;
  if (isReauthUrl(resp.url)) return true;
  if (resp.body.includes('pwdEncryptSalt') && resp.body.includes('authserver')) return true;
  return false;
}

export function looksAntiBotChallenge(resp: SafeResponse): boolean {
  if (resp.status === 202) return true;
  return false;
}

export function assertNotAntiBotChallenge(resp: SafeResponse, label: string): void {
  if (looksAntiBotChallenge(resp)) {
    const viaWebVpn = resp.url.includes('webvpn.uestc.edu.cn');
    throw new AppError(
      'captcha',
      viaWebVpn
        ? `「${label}」经 WebVPN 访问时返回 HTTP ${resp.status} 安全网关挑战页（未返回业务数据）`
        : `「${label}」返回 HTTP ${resp.status} 安全网关挑战页，当前直连通道被拦截（未返回业务数据）`,
      {
        hint: viaWebVpn
          ? '教务网关偶发限流或节点挑战，请等待几秒后重试，或在浏览器中操作'
          : '请尝试加上 --webvpn 通过学校 WebVPN 通道访问，或在校园网内/浏览器中操作',
        details: {
          status: resp.status,
          url: redactUrl(resp.url),
        },
      }
    );
  }
}

export class SubsystemManager {
  private readonly http: SafeHttpClient;
  private readonly inFlightReady = new Map<string, Promise<{ url: string; status: number }>>();
  private inFlightRelogin: Promise<boolean> | null = null;

  constructor(private readonly auth: UestcAuth, httpClient?: SafeHttpClient) {
    this.http = httpClient ?? auth.http;
  }

  invalidateAll(): void {
    this.auth.clearSubsystemReady();
  }

  invalidate(name: SubsystemName): void {
    this.auth.clearSubsystemReady(name);
    this.auth.clearSubsystemReady(`${name}:webvpn`);
  }

  private async ensureWebVpnReady(): Promise<{ url: string; status: number }> {
    const entry = SUBSYSTEM_REGISTRY.webvpn;
    // 手动两跳换票，避免跟随 WebVPN 登录后残留的历史内网回跳地址导致卡死或超时
    const first = await this.http.get(entry.ssoUrl, {
      channel: 'campus',
      followRedirects: false,
      useWebVpn: false,
    });
    assertNotAntiBotChallenge(first, entry.label);
    const loc1 = first.headers.get('location');
    if (first.status >= 300 && first.status < 400 && loc1) {
      const ticketParsed = new URL(loc1, entry.ssoUrl);
      if (ticketParsed.hostname === 'webvpn.uestc.edu.cn' && ticketParsed.pathname === '/login') {
        const second = await this.http.get(ticketParsed.toString(), {
          channel: 'campus',
          followRedirects: false,
          useWebVpn: false,
        });
        assertNotAntiBotChallenge(second, entry.label);
      }
    }
    const verify = await this.http.get('https://webvpn.uestc.edu.cn/user/portal_groups', {
      channel: 'campus',
      followRedirects: false,
      useWebVpn: false,
    });
    assertNotAntiBotChallenge(verify, entry.label);
    if (verify.status < 200 || verify.status >= 300 || looksUnauthenticated(verify)) {
      throw new AppError(
        'unauthenticated',
        `子系统「${entry.label}」未建立有效认证会话（HTTP ${verify.status}）`,
        { hint: '请先执行 `uestc auth login` 或 `uestc auth login-wechat` 登录统一身份认证' }
      );
    }
    // WebVPN 票据刷新后，清理依赖旧 VPN 隧道的 *:webvpn 子系统就绪缓存
    const readyMap = this.auth.getState().readySubsystems;
    if (readyMap) {
      for (const k of Object.keys(readyMap)) {
        if (k.endsWith(':webvpn')) {
          this.auth.clearSubsystemReady(k);
        }
      }
    }
    this.auth.markSubsystemReady('webvpn');
    this.auth.persist();
    return { url: 'https://webvpn.uestc.edu.cn/', status: verify.status };
  }

  private async ensureReadyInternal(
    name: SubsystemName,
    cacheKey: string
  ): Promise<{ url: string; status: number }> {
    // 开启 --webvpn 访问任意校内子系统前，若尚无 WebVPN 会话票据则自动先预热 WebVPN 隧道
    if (
      this.http.useWebVpn &&
      name !== 'webvpn' &&
      (!this.auth.isSubsystemRecentlyReady('webvpn') ||
        !this.auth.cookies.hasCookie('wengine_vpn_ticketwebvpn_uestc_edu_cn', 'webvpn.uestc.edu.cn'))
    ) {
      await this.ensureReady('webvpn', false);
    }
    if (name === 'webvpn') {
      return this.ensureWebVpnReady();
    }
    const entry = SUBSYSTEM_REGISTRY[name];
    const resp = await this.http.get(entry.ssoUrl, { channel: 'campus' });
    assertNotAntiBotChallenge(resp, entry.label);
    if (looksUnauthenticated(resp)) {
      throw new AppError(
        'unauthenticated',
        `子系统「${entry.label}」未建立有效认证会话（重定向至 ${redactUrl(resp.url)}）`,
        { hint: '请先执行 `uestc auth login` 或 `uestc auth login-wechat` 登录统一身份认证' }
      );
    }
    if (entry.verifyUrl) {
      const check = await this.http.get(entry.verifyUrl, { channel: 'campus' });
      assertNotAntiBotChallenge(check, entry.label);
      if (looksUnauthenticated(check)) {
        throw new AppError('unauthenticated', `子系统「${entry.label}」会话校验未通过`, {
          hint: '请重新登录后重试',
        });
      }
      if (name === 'online') {
        try {
          const parsed = JSON.parse(check.body) as { e?: number };
          if (parsed.e !== 0) {
            throw new AppError('unauthenticated', '融合门户会话状态异常（e != 0）');
          }
        } catch (err) {
          if (err instanceof AppError) throw err;
          throw new AppError('unauthenticated', '融合门户会话探测返回非 JSON 响应');
        }
      }
    }
    this.auth.markSubsystemReady(cacheKey);
    this.auth.persist();
    return { url: redactUrl(resp.url), status: resp.status };
  }

  async ensureReady(name: SubsystemName, force = false): Promise<{ url: string; status: number }> {
    const cacheKey = this.http.useWebVpn && name !== 'webvpn' ? `${name}:webvpn` : name;
    if (!force && this.auth.isSubsystemRecentlyReady(cacheKey)) {
      // 若走 WebVPN 但本地缺少 VPN 票据，不能跳过预热
      const vpnOk =
        !this.http.useWebVpn ||
        name === 'webvpn' ||
        this.auth.cookies.hasCookie('wengine_vpn_ticketwebvpn_uestc_edu_cn', 'webvpn.uestc.edu.cn');
      if (vpnOk) {
        return { url: SUBSYSTEM_REGISTRY[name].ssoUrl, status: 200 };
      }
    }
    const inflightKey = force ? `${cacheKey}:force` : cacheKey;
    const existing = this.inFlightReady.get(inflightKey) ?? (!force ? this.inFlightReady.get(`${cacheKey}:force`) : undefined);
    if (existing) {
      return existing;
    }
    const p = this.ensureReadyInternal(name, cacheKey).finally(() => {
      this.inFlightReady.delete(inflightKey);
    });
    this.inFlightReady.set(inflightKey, p);
    return p;
  }

  private async runSingleFlightRelogin(): Promise<boolean> {
    if (!this.inFlightRelogin) {
      this.inFlightRelogin = this.auth.trySilentRelogin().finally(() => {
        this.inFlightRelogin = null;
      });
    }
    return this.inFlightRelogin;
  }

  /**
   * 只读查询的统一认证恢复边界：
   * 若首次执行返回 unauthenticated，尝试静默重登（若保存了凭据）并重建子系统 SSO，最多重放一次。
   * 写操作严禁走此方法，必须直接单次执行（doOnce）。
   */
  async withReadRetry<T>(subsystem: SubsystemName, fn: () => Promise<T>): Promise<T> {
    try {
      await this.ensureReady(subsystem, false);
      return await fn();
    } catch (err) {
      if (!(err instanceof AppError) || err.kind !== 'unauthenticated') {
        throw err;
      }
      this.invalidate(subsystem);
      const relogged = await this.runSingleFlightRelogin();
      if (!relogged && !(await this.auth.isSessionActive())) {
        throw err;
      }
      await this.ensureReady(subsystem, true);
      return await fn();
    }
  }
}
