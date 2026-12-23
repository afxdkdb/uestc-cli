import { connect } from 'node:tls';
import { CookieJar } from './cookies.js';
import { AppError } from './errors.js';
import { redactUrl, sanitizeControlChars } from './redact.js';
import {
  isAllowedWebVpnUrl,
  isCampusDomain,
  shouldRewriteThroughWebVpn,
  toWebVpnUrl,
  WEBVPN_HOST,
} from './webvpn.js';

export type HttpChannel = 'campus' | 'wechat' | 'power_gateway' | 'portal_srun';

export interface SafeRequestOptions {
  signal?: AbortSignal;
  method?: 'GET' | 'POST';
  channel?: HttpChannel;
  headers?: Record<string, string>;
  body?: string | URLSearchParams;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBodyBytes?: number;
  followRedirects?: boolean;
  /** 覆盖默认 WebVPN 改写（仅 campus 通道生效） */
  useWebVpn?: boolean;
  /** 仅供离线单元测试使用：显式放行的本地回环主机 */
  allowLoopbackForTest?: boolean;
}

export interface SafeResponse {
  status: number;
  url: string;
  originalUrl: string;
  headers: Headers;
  body: string;
  redirectChain: string[];
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const POWER_GATEWAY_HOST = '222.197.164.98';
export const POWER_GATEWAY_PORT = '7000';
export const POWER_GATEWAY_PATH = '/zxapi/services/query/findeletric';

const WECHAT_ALLOWED_HOSTS = new Set(['open.weixin.qq.com', 'lp.open.weixin.qq.com']);
const SRUN_DEFAULT_HOSTS = new Set(['10.253.0.237', '10.253.0.235', '192.168.9.8']);
const SRUN_ALLOWED_PATHS = new Set([
  '/cgi-bin/rad_user_info',
  '/cgi-bin/get_challenge',
  '/cgi-bin/srun_portal',
]);
const CROSS_ORIGIN_HEADERS = new Set(['accept', 'accept-language']);

// Different campus sites behind one WebVPN origin still represent different recipients.
function requestScope(url: URL): string {
  if (url.hostname !== WEBVPN_HOST) return url.origin;
  const prefix = /^\/(https?(?:-\d+)?)\/([0-9a-f]+)(?:\/|$)/i.exec(url.pathname);
  return prefix ? url.origin + '/' + prefix[1] + '/' + prefix[2] : url.origin;
}
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

const DEFAULT_MAX_REDIRECTS = 10;
const DEFAULT_MAX_BODY_BYTES = 4 * 1024 * 1024;
export const POWER_GATEWAY_MAX_BODY_BYTES = 64 * 1024;

function isPrivateRfc1918Ipv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const octets = m.slice(1).map((n) => Number.parseInt(n, 10));
  if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return false;
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
}

/**
 * 严格校验电费直连网关重试 URL，防 SSRF / 路径穿越 / 凭据嵌入。
 */
export function validatePowerGatewayUrl(
  raw: string,
  allowLoopbackForTest = false
): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.hash) return null;

  const hostOk =
    parsed.hostname === POWER_GATEWAY_HOST ||
    (allowLoopbackForTest && isLoopbackHost(parsed.hostname));
  if (!hostOk) return null;

  if (!allowLoopbackForTest && parsed.port !== POWER_GATEWAY_PORT) return null;
  if (parsed.pathname !== POWER_GATEWAY_PATH) return null;
  // 原始字符串不允许包含 /../ 等路径穿越片段
  const pathRaw = raw.split('://')[1]?.split(/[?#]/)[0] ?? '';
  if (pathRaw.includes('..')) return null;

  const sign = parsed.searchParams.get('sign');
  const data = parsed.searchParams.get('data');
  if (!sign || !data) return null;
  return parsed;
}

export function assertUrlAllowed(
  url: URL,
  channel: HttpChannel,
  allowLoopbackForTest = false
): void {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppError('security', `禁止访问非 HTTP(S) 协议地址：${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new AppError('security', '禁止请求包含内嵌 userinfo 的 URL');
  }

  const host = url.hostname.toLowerCase();
  if (allowLoopbackForTest && isLoopbackHost(host)) {
    if (channel === 'portal_srun' && !SRUN_ALLOWED_PATHS.has(url.pathname)) {
      throw new AppError(
        'security',
        `拦截非预期深澜接口路径：${redactUrl(url.toString())}`
      );
    }
    return;
  }

  if ((channel === 'campus' || channel === 'wechat') && url.protocol !== 'https:') {
    throw new AppError('security', '校园会话和微信认证只允许使用 HTTPS，已停止发送请求');
  }
  if (channel === 'campus') {
    if (host === WEBVPN_HOST) {
      if (!isAllowedWebVpnUrl(url)) {
        throw new AppError(
          'security',
          `拦截非法或非校内目标的 WebVPN 代理链接：${redactUrl(url.toString())}`
        );
      }
      return;
    }
    if (!isCampusDomain(host)) {
      throw new AppError(
        'security',
        `拦截非电子科大域名访问（campus 通道）：${redactUrl(url.toString())}`
      );
    }
    return;
  }

  if (channel === 'wechat') {
    if (host === WEBVPN_HOST && !isAllowedWebVpnUrl(url)) {
      throw new AppError('security', `拦截非法 WebVPN 跳转目标：${redactUrl(url.toString())}`);
    }
    if (isCampusDomain(host) || WECHAT_ALLOWED_HOSTS.has(host)) {
      return;
    }
    throw new AppError(
      'security',
      `拦截微信扫码通道的非法跳转目标：${redactUrl(url.toString())}`
    );
  }

  if (channel === 'power_gateway') {
    if (!validatePowerGatewayUrl(url.toString(), allowLoopbackForTest)) {
      throw new AppError(
        'security',
        `电费直连网关 URL 校验未通过（疑似 SSRF 或上游异常）：${redactUrl(url.toString())}`
      );
    }
    return;
  }

  if (channel === 'portal_srun') {
    if (url.protocol !== 'http:') {
      throw new AppError('security', '深澜校园网认证通道仅允许 HTTP 内网网关');
    }
    if (url.port !== '' && url.port !== '80') {
      throw new AppError('security', `深澜校园网认证通道禁止非常规端口：${url.port}`);
    }
    if (!SRUN_ALLOWED_PATHS.has(url.pathname)) {
      throw new AppError('security', `拦截非预期深澜接口路径：${redactUrl(url.toString())}`);
    }
    if (!SRUN_DEFAULT_HOSTS.has(host) && !isPrivateRfc1918Ipv4(host)) {
      throw new AppError(
        'security',
        `拦截非私网深澜网关地址：${redactUrl(url.toString())}`
      );
    }
    return;
  }
}

async function readBodyCapped(resp: Response, maxBytes: number): Promise<string> {
  if (!resp.body) {
    const text = await resp.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new AppError('service', `上游响应体超过安全上限（${maxBytes} 字节）`);
    }
    return text;
  }
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new AppError('service', `上游响应体超过安全上限（${maxBytes} 字节）`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8');
}

function extractSetCookies(headers: Headers): string[] {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === 'function') {
    return anyHeaders.getSetCookie();
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

export interface SafeHttpClientConfig {
  cookies?: CookieJar;
  timeoutMs?: number;
  useWebVpn?: boolean;
  userAgent?: string;
  fetchImpl?: FetchLike;
  allowLoopbackForTest?: boolean;
}

export class SafeHttpClient {
  readonly cookies: CookieJar;
  readonly timeoutMs: number;
  readonly useWebVpn: boolean;
  readonly userAgent: string;
  private readonly fetchImpl: FetchLike;
  private readonly allowLoopbackForTest: boolean;

  constructor(cfg: SafeHttpClientConfig = {}) {
    this.cookies = cfg.cookies ?? new CookieJar();
    this.timeoutMs = cfg.timeoutMs ?? 30_000;
    this.useWebVpn = cfg.useWebVpn ?? false;
    this.userAgent = cfg.userAgent ?? DEFAULT_USER_AGENT;
    this.fetchImpl = cfg.fetchImpl ?? ((input, init) => fetch(input, init));
    this.allowLoopbackForTest = cfg.allowLoopbackForTest ?? false;
  }

  // Dedicated non-HTTP channel. No portal cookies, redirects, custom hosts or TLS overrides.
  openStudentMail() {
    const host = 'edu.icoremail.net';
    const socket = connect({ host, servername: host, port: 993, minVersion: 'TLSv1.2', rejectUnauthorized: true });
    socket.setTimeout(this.timeoutMs, () => {
      socket.destroy(new AppError('service', '学生邮箱 IMAP 连接超时'));
    });
    return socket;
  }

  clone(overrides: { useWebVpn?: boolean; timeoutMs?: number; cookies?: CookieJar } = {}): SafeHttpClient {
    return new SafeHttpClient({
      cookies: overrides.cookies ?? this.cookies,
      timeoutMs: overrides.timeoutMs ?? this.timeoutMs,
      useWebVpn: overrides.useWebVpn ?? this.useWebVpn,
      userAgent: this.userAgent,
      fetchImpl: this.fetchImpl,
      allowLoopbackForTest: this.allowLoopbackForTest,
    });
  }

  async request(rawUrl: string, opt: SafeRequestOptions = {}): Promise<SafeResponse> {
    const channel: HttpChannel = opt.channel ?? 'campus';
    const allowLoopback = opt.allowLoopbackForTest ?? this.allowLoopbackForTest;
    const followRedirects =
      opt.followRedirects ?? (channel !== 'power_gateway' && channel !== 'portal_srun');
    const maxRedirects = opt.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    const maxBodyBytes =
      opt.maxBodyBytes ??
      (channel === 'power_gateway' ? POWER_GATEWAY_MAX_BODY_BYTES : DEFAULT_MAX_BODY_BYTES);
    const timeoutMs = opt.timeoutMs ?? this.timeoutMs;
    const shouldWebVpn = (opt.useWebVpn ?? this.useWebVpn) && channel === 'campus';

    let currentUrl: URL;
    try {
      currentUrl = new URL(rawUrl);
    } catch {
      throw new AppError('input', `无效的请求 URL：${redactUrl(rawUrl)}`);
    }
    assertUrlAllowed(currentUrl, channel, allowLoopback);
    if ((channel === 'campus' || channel === 'wechat') && process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' &&
        !(allowLoopback && isLoopbackHost(currentUrl.hostname))) {
      throw new AppError('security', '当前运行环境关闭了 TLS 证书验证，请恢复证书验证后再使用校园服务');
    }
    if (shouldWebVpn && !allowLoopback && shouldRewriteThroughWebVpn(currentUrl)) {
      currentUrl = new URL(toWebVpnUrl(currentUrl.toString()));
    }

    let method: 'GET' | 'POST' = opt.method ?? 'GET';
    let currentBody: string | URLSearchParams | undefined = opt.body;
    let forwardHeaders = true;
    const redirectChain: string[] = [];

    for (let hop = 0; hop <= maxRedirects; hop++) {
      opt.signal?.throwIfAborted();
      assertUrlAllowed(currentUrl, channel, allowLoopback);

      const headers = new Headers();
      headers.set('User-Agent', this.userAgent);
      headers.set('Accept-Language', 'zh-CN,zh;q=0.9,en;q=0.8');

      // Once a redirect leaves the original service, never restore custom credentials.
      if (opt.headers) {
        for (const [k, v] of Object.entries(opt.headers)) {
          const lower = k.toLowerCase();
          if (lower === 'cookie' || lower === 'authorization' || lower === 'proxy-authorization') continue;
          if (!forwardHeaders && !CROSS_ORIGIN_HEADERS.has(lower)) continue;
          if (lower === 'host' || lower === 'content-length' || lower === 'transfer-encoding') continue;
          if (method === 'GET' && lower === 'content-type') continue;
          headers.set(k, v);
        }
      }

      // power_gateway 与 portal_srun 绝不携带校园 Cookie
      if (channel === 'campus' || channel === 'wechat') {
        // wechat 通道访问微信域时绝不携带任何 UESTC Cookie（CookieJar 本身也已按域隔离，此处双重保险）
        const isWechatHost = WECHAT_ALLOWED_HOSTS.has(currentUrl.hostname.toLowerCase());
        if (!isWechatHost) {
          const cookieHeader = this.cookies.getCookieHeader(currentUrl);
          if (cookieHeader) {
            headers.set('Cookie', cookieHeader);
          }
        }
      }

      let encodedBody: string | undefined;
      if (method === 'POST' && currentBody !== undefined) {
        if (currentBody instanceof URLSearchParams) {
          encodedBody = currentBody.toString();
          if (!headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/x-www-form-urlencoded; charset=UTF-8');
          }
        } else {
          encodedBody = currentBody;
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let resp: Response;
      try {
        const init: RequestInit = {
          method,
          headers,
          redirect: 'manual',
          signal: opt.signal ? AbortSignal.any([opt.signal, controller.signal]) : controller.signal,
        };
        if (encodedBody !== undefined) {
          init.body = encodedBody;
        }
        resp = await this.fetchImpl(currentUrl.toString(), init);
      } catch (err) {
        opt.signal?.throwIfAborted();
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const errCause =
          err instanceof Error && typeof err.cause === 'object' && err.cause !== null
            ? (err.cause as { code?: unknown; message?: unknown })
            : undefined;
        const causeCode = typeof errCause?.code === 'string' ? errCause.code : '';
        const causeMsg = typeof errCause?.message === 'string' ? errCause.message : '';
        const detail = [
          err instanceof Error ? err.message : String(err),
          causeCode,
          causeMsg && causeMsg !== (err instanceof Error ? err.message : '') ? causeMsg : '',
        ]
          .filter(Boolean)
          .join(' / ');
        const isFakeIp = /\b198\.1[89]\.\d+\.\d+\b/.test(detail);
        const hint = isFakeIp
          ? '检测到目标被解析到 198.18.x.x 代理 Fake-IP 并连接超时，建议在代理规则中将 *.uestc.edu.cn 设为直连（DIRECT）'
          : channel === 'campus' && !shouldWebVpn
            ? '如当前在校外网络，可尝试加 --webvpn 参数通过学校 WebVPN 访问'
            : undefined;
        throw new AppError(
          'service',
          isAbort
            ? `请求超时（>${Math.round(timeoutMs / 1000)}s）：${redactUrl(currentUrl.toString())}`
            : `网络请求失败：${redactUrl(currentUrl.toString())}（${sanitizeControlChars(detail)}）`,
          {
            ...(hint ? { hint } : {}),
            cause: err,
          }
        );
      } finally {
        clearTimeout(timer);
      }

      // 仅对校园域落 Cookie，微信域与直连网关响应绝不写入主 CookieJar
      if (resp.status !== 202 &&
          (channel === 'campus' || (channel === 'wechat' && !WECHAT_ALLOWED_HOSTS.has(currentUrl.hostname.toLowerCase())))) {
        const setCookies = extractSetCookies(resp.headers);
        if (setCookies.length > 0) {
          this.cookies.setFromHeaders(currentUrl, setCookies);
        }
      }

      const isRedirect = REDIRECT_STATUS_CODES.has(resp.status);
      const location = resp.headers.get('location');
      if (isRedirect && location && followRedirects) {
        if (hop === maxRedirects) {
          await resp.body?.cancel().catch(() => {});
          throw new AppError(
            'service',
            `重定向次数超过上限（${maxRedirects}）：${redactUrl(currentUrl.toString())}`
          );
        }
        await resp.body?.cancel().catch(() => {});
        redirectChain.push(redactUrl(currentUrl.toString()));

        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          throw new AppError('security', '收到格式非法的重定向 Location 头');
        }
        // Check the actual destination before any optional routing transformation.
        assertUrlAllowed(nextUrl, channel, allowLoopback);
        if (shouldWebVpn && !allowLoopback && shouldRewriteThroughWebVpn(nextUrl)) {
          nextUrl = new URL(toWebVpnUrl(nextUrl.toString()));
        }
        const crossScope = requestScope(nextUrl) !== requestScope(currentUrl);
        if (crossScope) forwardHeaders = false;
        // RFC 9110：301/302/303 重定向转 GET 并丢弃 body；307/308 仅同源保留 POST
        if (resp.status === 301 || resp.status === 302 || resp.status === 303) {
          method = 'GET';
          currentBody = undefined;
        } else if (crossScope) {
          method = 'GET';
          currentBody = undefined;
        }
        currentUrl = nextUrl;
        continue;
      }

      const body = await readBodyCapped(resp, maxBodyBytes);
      return {
        status: resp.status,
        url: currentUrl.toString(),
        originalUrl: rawUrl,
        headers: resp.headers,
        body,
        redirectChain,
      };
    }

    throw new AppError('service', '请求未能正常结束');
  }

  get(url: string, opt: Omit<SafeRequestOptions, 'method' | 'body'> = {}): Promise<SafeResponse> {
    return this.request(url, { ...opt, method: 'GET' });
  }

  postForm(
    url: string,
    form: Record<string, string> | URLSearchParams,
    opt: Omit<SafeRequestOptions, 'method' | 'body'> = {}
  ): Promise<SafeResponse> {
    const body = form instanceof URLSearchParams ? form : new URLSearchParams(form);
    return this.request(url, { ...opt, method: 'POST', body });
  }

  postJson(
    url: string,
    payload: unknown,
    opt: Omit<SafeRequestOptions, 'method' | 'body'> = {}
  ): Promise<SafeResponse> {
    return this.request(url, {
      ...opt,
      method: 'POST',
      body: JSON.stringify(payload),
      headers: {
        'Content-Type': 'application/json',
        ...(opt.headers ?? {}),
      },
    });
  }
}
