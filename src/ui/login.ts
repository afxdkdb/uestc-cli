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
  let challenge = false;
  let secondScan = false;

  function requireChallenge() {
    const methods = auth.getPendingReauth().availableMethods
      .filter(m => m.kind === 'wechat' || m.kind === 'dynamic_code')
      .map(({ id, name, kind }) => ({ id, name, kind }));
    challenge = true;
    secondScan = false;
    return { status: 'challenge', methods };
  }

  async function request(start: boolean, id: string | undefined, action = 'poll', body?: Buffer) {
    if (running) throw new AppError('service', '正在核验微信登录，请稍候');
    running = true;
    try {
      if (action === 'account') {
        attempt = '';
        challenge = secondScan = false;
        let input;
        try { input = JSON.parse(body?.toString() || '{}'); }
        catch { throw new AppError('input', '请检查登录信息'); }
        body?.fill(0);
        if (typeof input?.username !== 'string' || !input.username.trim() || input.username.length > 80 ||
            typeof input?.password !== 'string' || !input.password || input.password.length > 512)
          throw new AppError('input', '请填写学号或工号和密码');
        try {
          await auth.loginWithPassword(input.username, input.password, { force: true, rememberPassword: false });
        } catch (err) {
          if (!(err instanceof AppError) || err.kind !== 'mfa_required')
            throw new AppError('login', '学校账号登录未完成，请检查登录信息和网络，或改用微信扫码。');
          attempt = randomUUID();
          expires = Date.now() + 5 * 60_000;
          return { id: attempt, ...requireChallenge() };
        } finally {
          input.password = '';
        }
        return { status: 'authenticated' };
      }
      if (start) {
        attempt = '';
        challenge = secondScan = false;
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
      if (action !== 'poll') {
        if (!challenge || secondScan) throw new AppError('input','验证会话无效，请重新扫码');
        let payload;
        try { payload = JSON.parse(body?.toString() || '{}'); }
        catch { throw new AppError('input','请求格式不正确'); }
        const method = auth.getPendingReauth().availableMethods.find(m=>m.id===payload?.methodId);
        if (!method) throw new AppError('input','请选择学校提供的验证方式');
        if (method.kind === 'wechat' && action === 'wechat') {
          const qr = await auth.startDashboardReauth();
          secondScan = true;
          return { status:'scan', modules:encodeQrMatrix(qr).modules };
        }
        if (method.kind !== 'dynamic_code') throw new AppError('input','请在统一身份认证页继续验证');
        if (action === 'send') {
          await auth.mfaSendCode(method.id);
          return { status:'sent' };
        }
        if (action !== 'verify' || typeof payload.code !== 'string' || !/^[a-zA-Z0-9]{4,12}$/.test(payload.code))
          throw new AppError('input','请输入收到的动态码');
        try { await auth.mfaVerify({methodId:method.id,code:payload.code,trustDevice:false}); }
        catch { throw new AppError('login','未能完成验证，请检查动态码与有效期'); }
      } else {
        if (challenge && !secondScan) throw new AppError('input','请选择验证方式');
        try {
          const result = await auth.pollWechatOnceAndFinish();
          if (result.status !== 'authenticated') return { status:result.status };
        } catch (e) {
          if (!(e instanceof AppError) || e.kind !== 'mfa_required') throw e;
          return requireChallenge();
        }
      }
      attempt = '';
      if (challenge) auth.finishDashboardReauth();
      challenge = secondScan = false;
      await deps.life.getPortalUserInfo().catch(() => undefined);
      if (previous && previous === auth.getPrincipal()) {
        if (cache?.principal === previous) auth.store.saveAcademicCache(cache);
        if (power?.principal === previous) auth.store.restorePowerHistory(power);
      }
      return { status: 'authenticated' };
    } finally {
      running = false;
    }
  }
  return { request, busy: () => running };
}
