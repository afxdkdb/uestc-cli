export interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  expiresAt?: number;
}

const PUBLIC_SUFFIX_BLOCKLIST = new Set([
  'cn',
  'com',
  'org',
  'net',
  'edu',
  'gov',
  'edu.cn',
  'gov.cn',
  'com.cn',
  'org.cn',
  'qq.com',
]);

function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^\.+/, '');
}

function isIpAddress(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
}

function domainMatches(requestHost: string, cookieDomain: string, hostOnly: boolean): boolean {
  const req = requestHost.toLowerCase();
  const dom = cookieDomain.toLowerCase();
  if (hostOnly || isIpAddress(req)) {
    return req === dom;
  }
  return req === dom || req.endsWith(`.${dom}`);
}

function defaultCookiePath(requestPath: string): string {
  if (!requestPath.startsWith('/')) return '/';
  const idx = requestPath.lastIndexOf('/');
  if (idx <= 0) return '/';
  return requestPath.slice(0, idx);
}

function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  if (cookiePath.endsWith('/')) return true;
  return requestPath[cookiePath.length] === '/';
}

/**
 * 按主机与路径严格隔离的 CookieJar，禁止越域注入与跨源泄漏。
 */
const COOKIE_CTRL_RE = /[\u0000-\u001f\u007f]/;
const BFP_ALLOWED_DOMAINS = new Set([
  'idas.uestc.edu.cn',
  'uestc.edu.cn',
  'webvpn.uestc.edu.cn',
  '127.0.0.1',
  'localhost',
]);

export function isTrustedBfpCookie(c: Pick<StoredCookie, 'name' | 'domain'>): boolean {
  return c.name === 'MULTIFACTOR_BROWSER_FINGERPRINT' && BFP_ALLOWED_DOMAINS.has(c.domain);
}

// The single sign-on credential belongs to the identity provider, never to the
// entire campus domain or a sibling service. Loopback is reserved for local tests.
function isIdentityHost(host: string): boolean {
  return ['idas.uestc.edu.cn', 'localhost', '127.0.0.1', '[::1]'].includes(host);
}

export class CookieJar {
  private readonly cookies = new Map<string, StoredCookie>();

  private keyOf(c: Pick<StoredCookie, 'domain' | 'path' | 'name'>): string {
    return `${c.domain}\0${c.path}\0${c.name}`;
  }

  setCookie(url: URL, setCookieHeader: string, nowMs = Date.now()): void {
    const parts = setCookieHeader.split(';').map((p) => p.trim()).filter(Boolean);
    const first = parts[0];
    if (!first) return;
    const eqIdx = first.indexOf('=');
    if (eqIdx <= 0) return;

    const name = first.slice(0, eqIdx).trim();
    const value = first.slice(eqIdx + 1).trim();
    if (!name || COOKIE_CTRL_RE.test(name) || COOKIE_CTRL_RE.test(value)) return;

    const isHttps = url.protocol === 'https:';
    const reqHost = url.hostname.toLowerCase();
    let domain = reqHost;
    let hostOnly = true;
    let cookiePath = defaultCookiePath(url.pathname);
    let secure = false;
    let httpOnly = false;
    let expiresAt: number | undefined;

    for (let i = 1; i < parts.length; i++) {
      const part = parts[i]!;
      const attrEq = part.indexOf('=');
      const attrName = (attrEq >= 0 ? part.slice(0, attrEq) : part).trim().toLowerCase();
      const attrVal = attrEq >= 0 ? part.slice(attrEq + 1).trim() : '';

      if (attrName === 'domain' && attrVal) {
        const candidate = normalizeDomain(attrVal);
        if (!candidate || PUBLIC_SUFFIX_BLOCKLIST.has(candidate)) {
          return;
        }
        // 仅允许当前 host 等于或属于目标域子域
        if (reqHost === candidate || (!isIpAddress(reqHost) && reqHost.endsWith(`.${candidate}`))) {
          domain = candidate;
          hostOnly = false;
        } else {
          // 拒绝越域种 Cookie
          return;
        }
      } else if (attrName === 'path' && attrVal.startsWith('/')) {
        cookiePath = attrVal;
      } else if (attrName === 'secure') {
        secure = true;
      } else if (attrName === 'httponly') {
        httpOnly = true;
      } else if (attrName === 'max-age') {
        const secs = Number.parseInt(attrVal, 10);
        if (Number.isFinite(secs)) {
          expiresAt = secs <= 0 ? 0 : nowMs + secs * 1000;
        }
      } else if (attrName === 'expires' && expiresAt === undefined) {
        const parsed = Date.parse(attrVal);
        if (Number.isFinite(parsed)) {
          expiresAt = parsed;
        }
      }
    }

    // RFC 6265bis Leave Secure Cookies Alone: 非 HTTPS 响应严禁写入 Secure Cookie
    if (secure && !isHttps) {
      return;
    }

    if (name === 'CASTGC') {
      if (!isIdentityHost(reqHost) || (!isHttps && reqHost === 'idas.uestc.edu.cn')) return;
      domain = reqHost;
      hostOnly = true;
      secure = isHttps;
      httpOnly = true;
    }

    const record: StoredCookie = {
      name,
      value,
      domain,
      hostOnly,
      path: cookiePath,
      secure,
      httpOnly,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
    };

    const k = this.keyOf(record);
    const existing = this.cookies.get(k);
    // 非 HTTPS 响应严禁覆写或删除已存在的 Secure Cookie
    if (existing?.secure && !isHttps) {
      return;
    }
    // 禁止子域通过 Domain=<parent> 降级覆写父域原有的 hostOnly Cookie
    if (existing?.hostOnly && !record.hostOnly && reqHost !== existing.domain) {
      return;
    }
    if (record.expiresAt !== undefined && record.expiresAt <= nowMs) {
      this.cookies.delete(k);
    } else {
      this.cookies.set(k, record);
    }
  }

  setFromHeaders(url: URL, setCookieHeaders: readonly string[], nowMs = Date.now()): void {
    for (const h of setCookieHeaders) {
      this.setCookie(url, h, nowMs);
    }
  }

  setManual(cookie: StoredCookie): void {
    if (
      !cookie.name ||
      COOKIE_CTRL_RE.test(cookie.name) ||
      cookie.name.includes(';') ||
      cookie.name.includes('=') ||
      COOKIE_CTRL_RE.test(cookie.value) ||
      cookie.value.includes(';')
    ) {
      return;
    }
    const normalized: StoredCookie = {
      ...cookie,
      domain: normalizeDomain(cookie.domain),
      path: cookie.path || '/',
    };
    if (normalized.name === 'CASTGC') {
      if (!isIdentityHost(normalized.domain)) return;
      normalized.hostOnly = normalized.httpOnly = true;
      if (normalized.domain === 'idas.uestc.edu.cn') normalized.secure = true;
    }
    this.cookies.set(this.keyOf(normalized), normalized);
  }

  getCookieHeader(url: URL, nowMs = Date.now()): string {
    const isHttps = url.protocol === 'https:';
    const matched: StoredCookie[] = [];

    for (const [k, c] of this.cookies.entries()) {
      if (c.expiresAt !== undefined && c.expiresAt <= nowMs) {
        this.cookies.delete(k);
        continue;
      }
      if (c.secure && !isHttps) continue;
      if (!domainMatches(url.hostname, c.domain, c.hostOnly)) continue;
      if (!pathMatches(url.pathname || '/', c.path)) continue;
      matched.push(c);
    }

    // RFC 6265：路径越长优先级越高
    matched.sort((a, b) => b.path.length - a.path.length);
    return matched.map((c) => `${c.name}=${c.value}`).join('; ');
  }

  hasCookie(name: string, host?: string, nowMs = Date.now()): boolean {
    const targetHost = host?.toLowerCase();
    for (const c of this.cookies.values()) {
      if (c.expiresAt !== undefined && c.expiresAt <= nowMs) continue;
      if (c.name !== name) continue;
      if (!targetHost || domainMatches(targetHost, c.domain, c.hostOnly)) {
        return true;
      }
    }
    return false;
  }

  getCookieValue(name: string, host?: string, nowMs = Date.now()): string | undefined {
    const targetHost = host?.toLowerCase();
    for (const c of this.cookies.values()) {
      if (c.expiresAt !== undefined && c.expiresAt <= nowMs) continue;
      if (c.name !== name) continue;
      if (!targetHost || domainMatches(targetHost, c.domain, c.hostOnly)) {
        return c.value;
      }
    }
    return undefined;
  }

  serialize(nowMs = Date.now()): StoredCookie[] {
    const out: StoredCookie[] = [];
    for (const [k, c] of this.cookies.entries()) {
      if (c.expiresAt !== undefined && c.expiresAt <= nowMs) {
        this.cookies.delete(k);
        continue;
      }
      out.push({ ...c });
    }
    return out;
  }

  load(items: readonly StoredCookie[], nowMs = Date.now()): void {
    this.cookies.clear();
    for (const item of items) {
      if (
        !item ||
        typeof item.name !== 'string' ||
        typeof item.value !== 'string' ||
        typeof item.domain !== 'string' ||
        !item.name ||
        COOKIE_CTRL_RE.test(item.name) ||
        COOKIE_CTRL_RE.test(item.value)
      ) {
        continue;
      }
      const dom = normalizeDomain(item.domain);
      if (!dom || PUBLIC_SUFFIX_BLOCKLIST.has(dom)) continue;
      if (item.expiresAt !== undefined && item.expiresAt <= nowMs) continue;
      this.setManual({ ...item, domain: dom });
    }
  }

  clear(keepDeviceFingerprint = true): void {
    if (!keepDeviceFingerprint) {
      this.cookies.clear();
      return;
    }
    for (const [k, c] of this.cookies.entries()) {
      if (!isTrustedBfpCookie(c)) {
        this.cookies.delete(k);
      }
    }
  }

  keepOnlyDomains(allowedDomains: ReadonlySet<string>, keepDeviceFingerprint = true): void {
    for (const [k, c] of this.cookies.entries()) {
      if (keepDeviceFingerprint && isTrustedBfpCookie(c)) continue;
      if (!allowedDomains.has(c.domain)) {
        this.cookies.delete(k);
      }
    }
  }

  size(): number {
    return this.cookies.size;
  }
}
