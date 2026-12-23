import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { UestcAuth } from '../src/auth/idas.js';
import { parseReauthPage } from '../src/auth/reauth.js';
import { ConfigStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';

interface MockIdasState {
  mode: 'ok' | 'badpass' | 'captcha' | 'mfa' | 'pending' | 'no-session' | 'unknown-mfa';
  mfaCurrentType: string;
  sendCodeCalls: number;
  changeTypeCalls: number;
  reauthSubmitted: boolean;
  wxPollStep: number;
  wxOldSessionSent?: boolean;
  bfpReported: string[];
}

function buildLoginHtml(): string {
  return `<!doctype html><html><body>
    <form id="pwdFromId" action="/authserver/login" method="post">
      <input type="hidden" id="pwdEncryptSalt" value="0123456789abcdef" />
      <input type="hidden" name="lt" value="LT-mock-1" />
      <input type="hidden" name="execution" value="e1s1" />
      <input type="hidden" name="_eventId" value="submit" />
      <input type="hidden" name="cllt" value="userNameLogin" />
      <input type="hidden" name="dllt" value="generalLogin" />
    </form>
  </body></html>`;
}

function buildReauthHtml(userId: string, activeType: string): string {
  // Intentionally includes an earlier decoy reAuthParams block to test best-block selection
  return `<!doctype html><html><body>
    <script>
      var reAuthParams = { dummy: '1' };
      var reAuthParams = {
        service: 'https://idas.uestc.edu.cn/personalInfo/personCenter/index.html',
        reAuthType: '${activeType}',
        isMultifactor: 'true',
        reAuthUserId: '${userId}',
        pwdEncryptSalt: '0123456789abcdef'
      };
    </script>
    <div class="reauth-tab-item ${activeType === '3' ? 'reauth-tab-active' : ''}" data-type="3" data-name="短信验证码"></div>
    <div class="reauth-tab-item ${activeType === '11' ? 'reauth-tab-active' : ''}" data-type="11" data-name="邮箱验证码"></div>
    <div class="reauth-tab-more-item" id="3" data-name="短信验证码"></div>
    <div class="reauth-tab-more-item" id="8" data-name="微信扫码"></div>
  </body></html>`;
}

describe('auth/idas + reauth + wechat (local HTTP mock server)', () => {
  let server: http.Server;
  let baseUrl = '';
  const state: MockIdasState = {
    mode: 'ok',
    mfaCurrentType: '3',
    sendCodeCalls: 0,
    changeTypeCalls: 0,
    reauthSubmitted: false,
    wxPollStep: 0,
    bfpReported: [],
  };

  before(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', baseUrl);
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c as Buffer));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        const cookie = req.headers.cookie ?? '';

        if (url.pathname === '/authserver/bfp/info') {
          state.bfpReported.push(url.searchParams.get('bfp') ?? '');
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{"ok":true}');
          return;
        }

        if (url.pathname === '/authserver/login' && req.method === 'GET') {
          if (cookie.includes('CASTGC=TGT-VALID')) {
            res.writeHead(302, { location: `${baseUrl}/personalInfo/personCenter/index.html` });
            res.end();
            return;
          }
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(buildLoginHtml());
          return;
        }

        if (url.pathname === '/authserver/login' && req.method === 'POST') {
          if (state.mode === 'pending') {
            res.writeHead(202, { 'set-cookie': 'CASTGC=pending; Path=/' });
            res.end('<p>still processing TEST-PRIVATE-REPLY</p>');
            return;
          }
          if (state.mode === 'no-session') {
            res.writeHead(302, { location: baseUrl + '/personalInfo/personCenter/index.html' });
            res.end();
            return;
          }
          if (state.mode === 'badpass') {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
            res.end(`<span id="showErrorTip">您提供的用户名或者密码有误</span>${buildLoginHtml()}`);
            return;
          }
          if (state.mode === 'captcha') {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
            res.end(`<span id="showErrorTip">请输入图形验证码</span>${buildLoginHtml()}`);
            return;
          }
          if (state.mode === 'mfa' || state.mode === 'unknown-mfa') {
            res.writeHead(302, {
              location: `${baseUrl}/authserver/reAuthCheck/reAuthLoginView.do?isMultifactor=true`,
              'set-cookie': 'REAUTH_SESS=1; Path=/',
            });
            res.end();
            return;
          }
          res.writeHead(302, {
            location: `${baseUrl}/personalInfo/personCenter/index.html`,
            'set-cookie': [
              'CASTGC=TGT-VALID; Path=/',
              'MULTIFACTOR_BROWSER_FINGERPRINT=BFP_TRUSTED_1; Path=/',
            ],
          });
          res.end();
          return;
        }

        if (url.pathname === '/authserver/reAuthCheck/reAuthLoginView.do') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(buildReauthHtml('20230001', state.mfaCurrentType));
          return;
        }

        if (url.pathname === '/authserver/reAuthCheck/changeReAuthType.do') {
          state.changeTypeCalls++;
          const params = new URLSearchParams(body);
          state.mfaCurrentType = params.get('reAuthType') ?? '11';
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ code: 1, msg: 'ok' }));
          return;
        }

        if (url.pathname === '/authserver/dynamicCode/getDynamicCodeByReauth.do') {
          state.sendCodeCalls++;
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ res: 'success', returnMessage: '已发送' }));
          return;
        }

        if (url.pathname === '/authserver/reAuthCheck/reAuthSubmit.do') {
          const params = new URLSearchParams(body);
          if (state.mode === 'unknown-mfa') {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ code: 'pending', msg: 'TEST-PRIVATE-REPLY' }));
            return;
          }
          if (params.get('dynamicCode') !== '654321') {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ code: 'reAuth_failed', msg: '验证码错误' }));
            return;
          }
          state.reauthSubmitted = true;
          res.writeHead(200, {
            'content-type': 'application/json',
            'set-cookie': 'MULTIFACTOR_BROWSER_FINGERPRINT=BFP_MFA_TRUST; Path=/',
          });
          res.end(JSON.stringify({ code: 'reAuth_success', msg: 'ok' }));
          return;
        }

        if (url.pathname === '/authserver/reAuthCheck/finishReAuth.do') {
          // CAS 5.x near-empty auto-submit form exchange
          if (req.method === 'GET') {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
            res.end(
              `<form method="post" action="${baseUrl}/authserver/login"><input name="execution" value="exec-final-1" /></form>`
            );
            return;
          }
        }

        if (url.pathname === '/authserver/combinedLogin.do') {
          const cb = `${baseUrl}/authserver/callback?client_name=WeiXinClient`;
          const redir = `${baseUrl}/connect/qrconnect?appid=wxMockApp&redirect_uri=${encodeURIComponent(cb)}&state=stMock1`;
          res.writeHead(302, { location: redir });
          res.end();
          return;
        }

        if (url.pathname === '/connect/qrconnect') {
          res.writeHead(200, { 'content-type': 'application/xml' });
          res.end('<root><uuid>MOCKUUID123456</uuid></root>');
          return;
        }

        if (url.pathname === '/connect/l/qrconnect') {
          state.wxPollStep++;
          res.writeHead(200, { 'content-type': 'application/javascript' });
          if (state.wxPollStep === 1) {
            res.end('window.wx_errcode=408;window.wx_code="";');
          } else if (state.wxPollStep === 2) {
            res.end('window.wx_errcode=404;window.wx_code="";');
          } else {
            res.end('window.wx_errcode=405;window.wx_code="WXCODE_OK_99";');
          }
          return;
        }

        if (url.pathname === '/authserver/callback') {
          state.wxOldSessionSent = cookie.includes('CASTGC=');
          if (state.mode === 'no-session') {
            res.writeHead(302, { location: baseUrl + '/personalInfo/personCenter/index.html' });
            res.end();
            return;
          }
          res.writeHead(302, {
            location: `${baseUrl}/personalInfo/personCenter/index.html`,
            'set-cookie': 'CASTGC=TGT-WX-VALID; Path=/',
          });
          res.end();
          return;
        }

        if (url.pathname === '/personalInfo/personCenter/index.html') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end('<html><body>个人中心</body></html>');
          return;
        }

        if (url.pathname === '/authserver/logout') {
          res.writeHead(200, { 'content-type': 'text/html' });
          res.end('logged out');
          return;
        }

        res.writeHead(404);
        res.end('not found');
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function makeAuth(tmpDir: string): UestcAuth {
    return new UestcAuth({
      store: new ConfigStore(tmpDir),
      authBase: `${baseUrl}/authserver`,
      personCenterUrl: `${baseUrl}/personalInfo/personCenter/`,
      wechatEndpoints: {
        authBase: `${baseUrl}/authserver`,
        openBase: baseUrl,
        lpBase: baseUrl,
      },
      httpConfig: { allowLoopbackForTest: true },
    });
  }

  it('parseReauthPage selects richest reAuthParams block and deduplicates methods', () => {
    const ctx = parseReauthPage(buildReauthHtml('20230001', '3'), '20230001');
    assert.equal(ctx.reAuthType, '3');
    assert.equal(ctx.reAuthUserId, '20230001');
    assert.equal(ctx.pwdEncryptSalt, '0123456789abcdef');
    assert.deepEqual(
      ctx.availableMethods.map((m) => m.id),
      [3, 11, 8]
    );
    assert.equal(ctx.availableMethods[0]?.current, true);
    assert.equal(ctx.availableMethods[2]?.kind, 'wechat');
  });

  it('password login succeeds, reports BFP, reuses session, and logout keeps BFP unless forgetDevice', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-idas-ok-'));
    try {
      state.mode = 'ok';
      state.bfpReported = [];
      const auth = makeAuth(tmp);
      const res1 = await auth.loginWithPassword('20230001', 'correct-pass');
      assert.equal(res1.principal, '20230001');
      assert.equal(res1.reusedSession, false);
      assert.equal(state.bfpReported.length, 1);

      // Reload from encrypted disk -> session reused
      const auth2 = makeAuth(tmp);
      const res2 = await auth2.loginWithPassword('20230001', 'correct-pass');
      assert.equal(res2.reusedSession, true);

      // Logout keeps BFP cookie
      const out = await auth2.logout(false);
      assert.equal(out.serverLogoutOk, true);
      assert.equal(out.keptDeviceFingerprint, true);
      const reloaded = makeAuth(tmp);
      assert.equal(reloaded.cookies.hasCookie('CASTGC'), false);
      assert.equal(reloaded.cookies.hasCookie('MULTIFACTOR_BROWSER_FINGERPRINT'), true);

      // Logout with forgetDevice wipes BFP too
      await reloaded.logout(true);
      const wiped = makeAuth(tmp);
      assert.equal(wiped.cookies.size(), 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('maps wrong password to login error and captcha tip to captcha error', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-idas-err-'));
    try {
      const auth = makeAuth(tmp);
      state.mode = 'badpass';
      await assert.rejects(
        () => auth.loginWithPassword('20230001', 'wrong'),
        (e: unknown) => e instanceof AppError && e.kind === 'login'
      );

      state.mode = 'captcha';
      await assert.rejects(
        () => auth.loginWithPassword('20230001', 'wrong'),
        (e: unknown) => e instanceof AppError && e.kind === 'captcha'
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects pending, cookieless or unconfirmed logins without echoing private replies', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-idas-status-'));
    try {
      for (const mode of ['pending', 'no-session', 'unknown-mfa'] as const) {
        state.mode = mode;
        const auth = makeAuth(tmp);
        await assert.rejects(auth.loginWithPassword('demo', 'fixture', {force:true}),
          (e:unknown) => e instanceof AppError &&
            e.kind === (mode === 'pending' ? 'service' : mode === 'no-session' ? 'login' : 'mfa_required') &&
            !e.message.includes('TEST-PRIVATE-REPLY'));
        if (mode === 'unknown-mfa') {
          await assert.rejects(auth.mfaVerify({ methodId: 11, code: '654321', trustDevice: false }),
            (e:unknown) => e instanceof AppError && e.kind === 'login' && !e.message.includes('TEST-PRIVATE-REPLY'));
        }
        assert.equal(auth.cookies.hasCookie('CASTGC'), false);
        assert.equal(auth.getPrincipal(), undefined);
        assert.equal(makeAuth(tmp).getState().savedPassword, undefined);
      }
    } finally {
      state.mode = 'ok';
      fs.rmSync(tmp, {recursive:true, force:true});
    }
  });

  it('persists MFA state across instances, auto-switches type, sends code, and completes CAS ST exchange', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-idas-mfa-'));
    try {
      state.mode = 'mfa';
      state.mfaCurrentType = '3';
      state.sendCodeCalls = 0;
      state.changeTypeCalls = 0;
      state.reauthSubmitted = false;

      const auth1 = makeAuth(tmp);
      await assert.rejects(
        () => auth1.loginWithPassword('20230001', 'pass'),
        (e: unknown) => e instanceof AppError && e.kind === 'mfa_required'
      );

      // Simulate second CLI invocation: send email code (type 11) -> triggers changeReAuthType
      const auth2 = makeAuth(tmp);
      const sent = await auth2.mfaSendCode(11);
      assert.equal(sent.methodId, 11);
      assert.equal(sent.res, 'success');
      assert.equal(state.changeTypeCalls, 1);
      assert.equal(state.sendCodeCalls, 1);

      // Simulate third CLI invocation: wrong code rejected
      const auth3 = makeAuth(tmp);
      await assert.rejects(
        () => auth3.mfaVerify({ methodId: 11, code: '000000', trustDevice: true }),
        (e: unknown) => e instanceof AppError && e.kind === 'login'
      );

      // Correct code -> finishReAuth (/authserver/login) -> CAS POST login -> sets CASTGC
      state.mode = 'ok';
      const verified = await auth3.mfaVerify({ methodId: 11, code: '654321', trustDevice: true });
      assert.equal(verified.principal, '20230001');
      assert.equal(verified.trustDevice, true);
      assert.equal(state.reauthSubmitted, true);
      assert.equal(auth3.cookies.hasCookie('CASTGC'), true);
      assert.equal(auth3.cookies.hasCookie('MULTIFACTOR_BROWSER_FINGERPRINT'), true);

      // Switching user clears previous savedPassword
      await auth3.loginWithPassword('20230001', 'pass1', { rememberPassword: true, force: true });
      assert.equal(auth3.getState().savedPassword, 'pass1');
      state.mode = 'mfa';
      await assert.rejects(
        () => auth3.loginWithPassword('20230002', 'pass2', { rememberPassword: false }),
        (e: unknown) => e instanceof AppError && e.kind === 'mfa_required'
      );
      assert.equal(auth3.getState().savedPassword, undefined);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('requires the current account and ticket to match the saved login and conceals storage failures', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-login-saved-'));
    try {
      state.mode = 'ok';
      const auth = makeAuth(tmp);
      assert.equal(auth.hasSavedLogin(), false);
      await auth.loginWithPassword('owner', 'fixture');
      assert.ok(auth.hasSavedLogin());
      const saved = auth.store.loadSession();
      auth.store.loadSession = () => ({ ...saved, updatedAt: 1 });
      assert.equal(auth.hasSavedLogin(), false);
      auth.store.loadSession = () => ({ ...saved, cookies: [] });
      assert.equal(auth.hasSavedLogin(), false);
      auth.store.loadSession = () => ({ ...saved, cookies: saved.cookies.map(c => ({ ...c, value:'other' })) });
      assert.equal(auth.hasSavedLogin(), false);
      auth.store.loadSession = () => { throw Error('PRIVATE-PATH'); };
      assert.equal(auth.hasSavedLogin(), false);
      auth.store.saveSession = () => { throw Error('PRIVATE-PATH'); };
      assert.throws(() => auth.persist(), (err:unknown) => err instanceof AppError &&
        err.kind === 'config' && !err.message.includes('PRIVATE-PATH'));
    } finally {
      fs.rmSync(tmp, { recursive:true, force:true });
    }
  });

  it('does not accept a previous account ticket as the result of a new WeChat login', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-login-refresh-'));
    try {
      state.mode = 'ok';
      const auth = makeAuth(tmp);
      await auth.loginWithPassword('owner', 'fixture');
      auth.store.saveAcademicCache({ v: 1, principal: 'owner', schedule: { semesterId:'1', syncedAt:10, courses:[] } });
      await auth.startWechatLogin();
      state.mode = 'no-session';
      state.wxPollStep = 2;
      const confirmed = makeAuth(tmp);
      await assert.rejects(confirmed.pollWechatOnceAndFinish(),
        (e:unknown) => e instanceof AppError && e.kind === 'login');
      assert.equal(state.wxOldSessionSent, false);
      const reload = makeAuth(tmp);
      assert.equal(reload.getPrincipal(), 'owner');
      assert.equal(reload.getState().pendingWechat, undefined);
      assert.equal(reload.store.loadAcademicCache().schedule?.syncedAt, 10);
      assert.ok(await reload.isSessionActive());
      state.mode = 'ok';
      state.wxPollStep = 2;
      await reload.startWechatLogin();
      assert.equal((await reload.pollWechatOnceAndFinish()).status,'authenticated');
      assert.equal(state.wxOldSessionSent, false);
      assert.equal(makeAuth(tmp).getPrincipal(), undefined);
    } finally {
      state.mode = 'ok';
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('WeChat non-TTY start + poll transitions 408 -> 404 -> 405 -> authenticated', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-idas-wx-'));
    try {
      state.wxPollStep = 0;
      const auth1 = makeAuth(tmp);
      const started = await auth1.startWechatLogin();
      assert.ok(started.qrUrl.includes('MOCKUUID123456'));
      assert.ok(started.qrAscii.length > 50);

      // Poll 1: waiting (408)
      const auth2 = makeAuth(tmp);
      const p1 = await auth2.pollWechatOnceAndFinish();
      assert.equal(p1.status, 'waiting');

      // Poll 2: scanned (404)
      const p2 = await auth2.pollWechatOnceAndFinish();
      assert.equal(p2.status, 'scanned');

      // Poll 3: confirmed (405) -> callback sets CASTGC
      const p3 = await auth2.pollWechatOnceAndFinish();
      assert.equal(p3.status, 'authenticated');
      assert.equal(auth2.cookies.hasCookie('CASTGC'), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
