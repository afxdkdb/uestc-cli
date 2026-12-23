import { decodeWrdVpnHost, encodeWrdVpnHost } from './crypto.js';
import { AppError } from './errors.js';

export const WEBVPN_HOST = 'webvpn.uestc.edu.cn';
export const IDAS_HOST = 'idas.uestc.edu.cn';
const POWER_GATEWAY_HOST = '222.197.164.98';
const POWER_GATEWAY_PORT = '7000';
const WEBVPN_PROXY_PATH_RE = /^\/(http|https)(?:-(\d{1,5}))?\/([0-9a-f]+)(\/.*)?$/i;

export function isCampusDomain(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'uestc.edu.cn' ||
    h.endsWith('.uestc.edu.cn') ||
    h === 'uestc.cn' ||
    h.endsWith('.uestc.cn')
  );
}

/**
 * 校验一个 webvpn.uestc.edu.cn URL 的合法性：
 * 1) 必须使用 https 协议；
 * 2) 若路径为 `/http(s)(-port)?/<wrdvpn-hex>/...` 代理格式，解码出内层目标并递归校验白名单，防止开放代理绕过。
 */
export function isAllowedWebVpnUrl(url: URL): boolean {
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.hostname.toLowerCase() !== WEBVPN_HOST) return false;

  const m = WEBVPN_PROXY_PATH_RE.exec(url.pathname);
  if (!m) {
    return true;
  }
  const innerProto = m[1]!.toLowerCase();
  const innerPort = m[2] ?? '';
  const encodedHost = m[3]!;
  const innerPath = m[4] ?? '/';

  let decodedHost: string;
  try {
    decodedHost = decodeWrdVpnHost(encodedHost);
  } catch {
    return false;
  }
  if (!decodedHost || /[\s/@\\:?#]/.test(decodedHost)) {
    return false;
  }
  let innerUrl: URL;
  try {
    const portPart = innerPort ? `:${innerPort}` : '';
    innerUrl = new URL(`${innerProto}://${decodedHost}${portPart}${innerPath}`);
  } catch {
    return false;
  }
  if (innerUrl.hostname.toLowerCase() === WEBVPN_HOST) return false;
  if (innerProto === 'http' && isCampusDomain(innerUrl.hostname)) return false;
  return isWebVpnRewritableTarget(innerUrl);
}

/**
 * 判断该目标是否应当在 --webvpn 模式下改写为 WebVPN 代理链接。
 * idas.uestc.edu.cn 本身公网直达且为 WebVPN 的 CAS IdP，严禁改写以免重定向死循环与 Cookie 域断裂。
 */
export function shouldRewriteThroughWebVpn(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === WEBVPN_HOST || host === IDAS_HOST) return false;
  return isWebVpnRewritableTarget(url);
}

export function isWebVpnRewritableTarget(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (host === WEBVPN_HOST) return isAllowedWebVpnUrl(url);
  if (isCampusDomain(host)) return true;
  if (
    host === POWER_GATEWAY_HOST &&
    url.protocol === 'http:' &&
    url.port === POWER_GATEWAY_PORT &&
    url.pathname === '/zxapi/services/query/findeletric'
  ) {
    return true;
  }
  return false;
}

/**
 * 将白名单内的校内 URL 透明改写为 webvpn.uestc.edu.cn 代理地址。
 * 拒绝非校内域名、带 userinfo 的 URL 以及预编码的开放代理绕过链接。
 */
export function toWebVpnUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError('input', '无效的 URL 格式');
  }
  if (!isWebVpnRewritableTarget(parsed)) {
    throw new AppError(
      'security',
      `拒绝为非校内白名单地址生成 WebVPN 代理链接：${parsed.hostname}`
    );
  }
  if (parsed.hostname.toLowerCase() === WEBVPN_HOST) {
    return parsed.toString();
  }
  const proto = parsed.protocol === 'https:' ? 'https' : 'http';
  const defaultPort = proto === 'https' ? '443' : '80';
  const portSuffix = parsed.port && parsed.port !== defaultPort ? `-${parsed.port}` : '';
  const encodedHost = encodeWrdVpnHost(parsed.hostname);
  return `https://${WEBVPN_HOST}/${proto}${portSuffix}/${encodedHost}${parsed.pathname}${parsed.search}${parsed.hash}`;
}
