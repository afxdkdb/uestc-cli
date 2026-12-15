import { randomUUID } from 'node:crypto';
import { CookieJar } from '../core/cookies.js';
import { AppError } from '../core/errors.js';
import { encodeQrMatrix } from '../core/qr.js';
import type { UiServerDeps } from './server.js';

// Read-only probe. A failed connection is not evidence of an expired session.
export async function sessionHealth({ auth }: UiServerDeps) {
  if (!auth.cookies.hasCookie('CASTGC')) return auth.getPrincipal() ? 'expired' : 'signed-out';
  try {
    const cookies = new CookieJar();
    cookies.load(auth.cookies.serialize());
    const response = await auth.http.clone({ cookies, useWebVpn: false, timeoutMs: 6000 })
      .get(auth.authBase + '/login', { channel: 'campus' });
    if (response.status !== 200) return 'unknown';
    if (response.url.startsWith(auth.personCenterUrl)) return 'active';
    if (response.url.includes('/authserver/login') || response.url.includes('/reAuth')) return 'expired';
  } catch { /* Network errors must not clear the session. */ }
  return 'unknown';
}

export function dashboardLogin(deps: UiServerDeps) {
  const { auth } = deps;
  let attempt = '';
  let expires = 0;
  let running = false;

  async function request(start: boolean, id: string | undefined) {
    if (running) throw new AppError('service', '正在核验微信登录，请稍候');
    running = true;
    try {
      if (start) {
        attempt = '';
        const qr = await auth.startWechatLogin();
        attempt = randomUUID();
        expires = Date.now() + 5 * 60_000;
        return { id: attempt, modules: encodeQrMatrix(qr.qrUrl).modules };
      }
      if (!attempt || id !== attempt || Date.now() >= expires) {
        throw new AppError('input', '二维码已失效，请重新获取');
      }
      // The standard WeChat callback clears the previous account. Only restore
      // its local data after the portal has positively identified the same user.
      const previous = auth.getPrincipal();
      const cache = previous ? auth.store.loadAcademicCache() : undefined;
      const power = previous ? auth.store.loadPowerHistory() : undefined;
      const result = await auth.pollWechatOnceAndFinish();
      if (result.status !== 'authenticated') return { status: result.status };
      attempt = '';
      await deps.life.getPortalUserInfo().catch(() => undefined);
      if (previous && previous === auth.getPrincipal()) {
        if (cache?.principal === previous) auth.store.saveAcademicCache(cache);
        if (power?.principal === previous) auth.store.restorePowerHistory(power);
      }
      return { status: result.status };
    } finally {
      running = false;
    }
  }
  return { request, busy: () => running };
}
