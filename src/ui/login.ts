import { randomUUID } from 'node:crypto';
import { SubsystemManager } from '../auth/subsystem.js';
import { CookieJar } from '../core/cookies.js';
import { AppError, http202Outcome } from '../core/errors.js';
import { encodeQrMatrix } from '../core/qr.js';
import type { UiServerDeps } from './server.js';

// Read-only probe. A failed connection is not evidence of an expired session.
export async function sessionHealth({ auth }: UiServerDeps) {
  if (!auth.cookies.hasCookie('CASTGC', new URL(auth.authBase).hostname)) return auth.getPrincipal() ? 'expired' : 'signed-out';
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

export function dashboardLogin(deps: UiServerDeps, now: () => number = Date.now) {
  const { auth } = deps;
  let attempt = '';
  let owner = '';
  let nextSend = 0;
  let failures: number[] = [];

  // Shared by all local browsers. A new QR or launch URL must not reset the limit.
  function checkFailures() {
    const time = now();
    failures = failures.filter(at => time - at < 60_000);
    if (failures.length >= 5) throw new AppError('login', '验证失败次数较多，请 1 分钟后再试');
  }

  function completed() {
    attempt = owner = '';
    challenge = secondScan = false;
    failures = [];
    return { status: 'authenticated' };
  }
  let expires = 0;
  let running = false;
  let challenge = false;
  let secondScan = false;
  let vpnOwner: string | undefined;
  let vpnExpiry: ReturnType<typeof setTimeout> | undefined;

  function cancelVpn() {
    if (!vpnOwner) return;
    clearTimeout(vpnExpiry);
    auth.endWebVpnReauth();
    vpnOwner = undefined;
    attempt = owner = '';
    challenge = secondScan = false;
  }

  function checkVpnOwner() {
    if (vpnOwner !== auth.getPrincipal() || deps.academicAccess?.info().selected !== 'webvpn' || now() >= expires) {
      cancelVpn();
      throw new AppError('input', 'WebVPN 验证已失效，请重新发起同步');
    }
  }

  function requireChallenge() {
    const methods = auth.getPendingReauth().availableMethods
      .filter(m => m.kind === 'wechat' || m.kind === 'dynamic_code')
      .map(({ id, name, kind }) => ({ id, name, kind }));
    challenge = true;
    secondScan = false;
    return { status: 'challenge', methods };
  }

  async function request(start: boolean, id: string | undefined, action = 'poll', body?: Buffer, client = '') {
    if (running) throw new AppError('service', '正在核验微信登录，请稍候');
    running = true;
    try {
      if (action === 'webvpn' && vpnOwner && owner !== client)
        throw new AppError('input','请在原窗口完成 WebVPN 验证');
      if (start || action === 'account' || action === 'webvpn') cancelVpn();
      if (action === 'webvpn') {
        checkFailures();
        const principal = auth.getPrincipal();
        if (!principal || deps.academicAccess?.info().selected !== 'webvpn' || (attempt && now() < expires))
          throw new AppError('input','请先完成校园账号登录并选择学校 WebVPN');
        await auth.beginWebVpnReauth();
        vpnOwner = principal;
        owner = client;
        attempt = randomUUID();
        expires = now() + 5 * 60_000;
        vpnExpiry = setTimeout(() => { if (!running) cancelVpn(); }, 5 * 60_000);
        vpnExpiry.unref();
        try {
          checkVpnOwner();
          return { id:attempt, ...requireChallenge() };
        } catch (err) { cancelVpn(); throw err; }
      }
      if (action === 'account') {
        checkFailures();
        owner = client;
        attempt = '';
        challenge = secondScan = false;
        let input;
        try { input = JSON.parse(body?.toString() || '{}'); }
        catch { throw new AppError('input', '请检查登录信息'); }
        if (typeof input?.username !== 'string' || !input.username.trim() || input.username.length > 80 ||
            typeof input?.password !== 'string' || !input.password || input.password.length > 512)
          throw new AppError('input', '请填写学号或工号和密码');
        try {
          await auth.loginWithPassword(input.username, input.password, { force: true, rememberPassword: false });
        } catch (err) {
          if (http202Outcome(err) || (err instanceof AppError && err.kind === 'config')) throw err;
          if (!(err instanceof AppError) || err.kind !== 'mfa_required') {
            failures.push(now());
            throw new AppError('login', '学校账号登录未完成，请检查登录信息和网络，或改用微信扫码。');
          }
          attempt = randomUUID();
          expires = now() + 5 * 60_000;
          return { id: attempt, ...requireChallenge() };
        } finally {
          input.password = '';
        }
        return completed();
      }
      if (start) {
        owner = client;
        attempt = '';
        challenge = secondScan = false;
        const qr = await auth.startWechatLogin();
        attempt = randomUUID();
        expires = now() + 5 * 60_000;
        return { id: attempt, modules: encodeQrMatrix(qr.qrUrl).modules };
      }
      if (!attempt || client !== owner || id !== attempt || now() >= expires) {
        throw new AppError('input', '二维码已失效，请重新获取');
      }
      if (action === 'cancel-vpn') {
        if (!vpnOwner) throw new AppError('input','当前没有 WebVPN 验证');
        cancelVpn();
        return { status:'cancelled' };
      }
      if (vpnOwner) checkVpnOwner();
      // The standard WeChat callback clears the previous account. Only restore
      // its local data after the portal has positively identified the same user.
      const previous = auth.getPrincipal();
      const cache = previous && !vpnOwner ? auth.store.loadAcademicCache() : undefined;
      const power = previous && !vpnOwner ? auth.store.loadPowerHistory() : undefined;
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
          if (now() < nextSend) throw new AppError('login', '动态码请求过于频繁，请 60 秒后再试');
          nextSend = now() + 60_000;
          await auth.mfaSendCode(method.id);
          return { status:'sent' };
        }
        if (action !== 'verify' || typeof payload.code !== 'string' || !/^[a-zA-Z0-9]{4,12}$/.test(payload.code))
          throw new AppError('input','请输入收到的动态码');
        checkFailures();
        try { await auth.mfaVerify({methodId:method.id,code:payload.code,trustDevice:false}); }
        catch (err) {
          if (http202Outcome(err) || (err instanceof AppError && err.kind === 'config')) throw err;
          failures.push(now());
          throw new AppError('login','未能完成验证，请检查动态码与有效期');
        } finally { payload.code = ''; }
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
      if (vpnOwner) {
        // Service verification keeps the primary login and all account data.
        try {
          checkVpnOwner();
          await new SubsystemManager(auth).confirmWebVpn();
          return completed();
        } finally { cancelVpn(); }
      }
      attempt = '';
      if (challenge) auth.finishDashboardReauth();
      challenge = secondScan = false;
      await deps.life.getPortalUserInfo().catch(() => undefined);
      if (previous && previous === auth.getPrincipal()) {
        if (cache?.principal === previous) auth.store.saveAcademicCache(cache);
        if (power?.principal === previous) auth.store.restorePowerHistory(power);
      }
      return completed();
    } finally {
      body?.fill(0);
      running = false;
      if (vpnOwner && now() >= expires) cancelVpn();
    }
  }
  return { request, busy: () => running, verifyingVpn: () => !!vpnOwner };
}
