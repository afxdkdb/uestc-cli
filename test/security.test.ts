import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { linkFixture, sentinelFile } from './helpers/link-fixture.js';
import { buildWechatCallbackUrl, parseWechatAuthParams } from '../src/auth/wechat.js';
import { ConfigStore } from '../src/core/config.js';
import { CookieJar } from '../src/core/cookies.js';
import { encodeWrdVpnHost } from '../src/core/crypto.js';
import { AppError } from '../src/core/errors.js';
import { decodeHtmlEntities } from '../src/core/html.js';
import {
  assertUrlAllowed,
  SafeHttpClient,
  validatePowerGatewayUrl,
} from '../src/core/http.js';
import { writeIcsFile } from '../src/core/ics.js';
import { formatEnvelope } from '../src/core/output.js';
import { maskIdentifier, redactSecrets, redactUrl, sanitizeControlChars } from '../src/core/redact.js';
import {
  isAllowedWebVpnUrl,
  isCampusDomain,
  shouldRewriteThroughWebVpn,
  toWebVpnUrl,
} from '../src/core/webvpn.js';

describe('security defenses', () => {
  it('assertUrlAllowed enforces strict channel allowlists and blocks SSRF/userinfo/non-http', () => {
    // Campus channel
    assert.doesNotThrow(() => assertUrlAllowed(new URL('https://idas.uestc.edu.cn/authserver/login'), 'campus'));
    assert.doesNotThrow(() => assertUrlAllowed(new URL('https://eams.uestc.edu.cn/eams/'), 'campus'));
    assert.throws(
      () => assertUrlAllowed(new URL('https://evil.com/steal'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('https://uestc.edu.cn.evil.com/'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('file:///etc/passwd'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('https://user:pass@idas.uestc.edu.cn/'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('http://127.0.0.1:8080/'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('http://169.254.169.254/latest/meta-data/'), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );

    // WeChat channel
    assert.doesNotThrow(() => assertUrlAllowed(new URL('https://open.weixin.qq.com/connect/qrconnect'), 'wechat'));
    assert.doesNotThrow(() => assertUrlAllowed(new URL('https://lp.open.weixin.qq.com/connect/l/qrconnect'), 'wechat'));
    assert.throws(
      () => assertUrlAllowed(new URL('https://qq.com/evil'), 'wechat'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );

    // Portal SRUN channel (strict IP + port 80 + 3 exact CGI paths)
    assert.doesNotThrow(() => assertUrlAllowed(new URL('http://10.253.0.237/cgi-bin/get_challenge'), 'portal_srun'));
    assert.doesNotThrow(() => assertUrlAllowed(new URL('http://192.168.9.8/cgi-bin/srun_portal'), 'portal_srun'));
    assert.throws(
      () => assertUrlAllowed(new URL('http://10.253.0.237:8080/cgi-bin/get_challenge'), 'portal_srun'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('http://10.0.0.1/internal/admin'), 'portal_srun'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('https://10.253.0.237/cgi-bin/get_challenge'), 'portal_srun'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('http://8.8.8.8/cgi-bin/get_challenge'), 'portal_srun'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => assertUrlAllowed(new URL('http://169.254.169.254/latest/meta-data/'), 'portal_srun'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
  });

  it('validatePowerGatewayUrl rejects all SSRF bypass vectors and accepts exact UESTC gateway', () => {
    const valid = 'http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=abc123&data=xyz456';
    assert.ok(validatePowerGatewayUrl(valid) !== null);

    const malicious = [
      'http://127.0.0.1:7000/zxapi/services/query/findeletric?sign=a&data=b',
      'http://169.254.169.254:7000/zxapi/services/query/findeletric?sign=a&data=b',
      'http://10.0.0.1:7000/zxapi/services/query/findeletric?sign=a&data=b',
      'http://222.197.164.98:7001/zxapi/services/query/findeletric?sign=a&data=b',
      'http://222.197.164.98/zxapi/services/query/findeletric?sign=a&data=b',
      'https://222.197.164.98:7000/zxapi/services/query/findeletric?sign=a&data=b',
      'http://222.197.164.98:7000/zxapi/services/other?sign=a&data=b',
      'http://222.197.164.98:7000/zxapi/services/query/../query/findeletric?sign=a&data=b',
      'http://user:pass@222.197.164.98:7000/zxapi/services/query/findeletric?sign=a&data=b',
      'http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=a&data=b#frag',
      'http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=a',
      'http://222.197.164.98:7000/zxapi/services/query/findeletric?data=b',
    ];
    for (const bad of malicious) {
      assert.equal(validatePowerGatewayUrl(bad), null, `expected SSRF vector rejected: ${bad}`);
    }
  });

  it('CookieJar isolates domains, blocks public suffixes/cross-host Set-Cookie, and preserves BFP', () => {
    const jar = new CookieJar();
    // Valid campus cookie
    jar.setCookie(new URL('https://idas.uestc.edu.cn/authserver/login'), 'CASTGC=TGT-secret-123; Path=/authserver; Secure; HttpOnly');
    jar.setCookie(new URL('https://idas.uestc.edu.cn/authserver/reAuthCheck/reAuthSubmit.do'), 'MULTIFACTOR_BROWSER_FINGERPRINT=BFP999; Domain=idas.uestc.edu.cn; Path=/');

    // Public suffix injection attempt must be ignored
    jar.setCookie(new URL('https://idas.uestc.edu.cn/'), 'EVIL=1; Domain=.edu.cn; Path=/');
    jar.setCookie(new URL('https://open.weixin.qq.com/'), 'EVIL2=1; Domain=.qq.com; Path=/');
    // Cross-host domain attempt must be ignored
    jar.setCookie(new URL('https://idas.uestc.edu.cn/'), 'HIJACK=1; Domain=eams.uestc.edu.cn; Path=/');

    // RFC 6265bis: plain HTTP must NOT set Secure cookie or overwrite existing Secure cookie
    jar.setCookie(new URL('http://idas.uestc.edu.cn/authserver/login'), 'CASTGC=POISONED; Path=/authserver; Secure');
    jar.setCookie(new URL('http://idas.uestc.edu.cn/authserver/login'), 'CASTGC=POISONED2; Path=/authserver');
    jar.setCookie(new URL('http://idas.uestc.edu.cn/'), 'FAKE_SEC=1; Secure; Path=/');
    // Subdomain must NOT overwrite parent hostOnly cookie
    jar.setCookie(new URL('https://sub.idas.uestc.edu.cn/authserver/login'), 'CASTGC=SUBHIJACK; Domain=idas.uestc.edu.cn; Path=/authserver; Secure');
    // CRLF header injection attempt must be ignored
    jar.setCookie(new URL('https://idas.uestc.edu.cn/'), 'BAD=1\r\nX-Injected: 1; Path=/');

    assert.equal(jar.hasCookie('FAKE_SEC'), false);
    assert.equal(jar.hasCookie('BAD'), false);
    assert.ok(jar.getCookieHeader(new URL('https://idas.uestc.edu.cn/authserver/login')).includes('CASTGC=TGT-secret-123'));
    assert.equal(jar.getCookieHeader(new URL('http://idas.uestc.edu.cn/authserver/login')).includes('CASTGC'), false);
    assert.equal(jar.getCookieHeader(new URL('https://open.weixin.qq.com/connect/qrconnect')), '');
    assert.equal(jar.getCookieHeader(new URL('https://eams.uestc.edu.cn/eams/')), '');

    // Logout keeping device fingerprint
    jar.clear(true);
    assert.equal(jar.hasCookie('CASTGC'), false);
    assert.equal(jar.hasCookie('MULTIFACTOR_BROWSER_FINGERPRINT'), true);

    // Forget device clears everything
    jar.clear(false);
    assert.equal(jar.size(), 0);
  });

  it('SafeHttpClient strips cross-origin sensitive headers, never sends campus cookies to WeChat/gateway, and caps response body', async () => {
    const jar = new CookieJar();
    jar.setManual({
      name: 'CASTGC',
      value: 'TGT-top-secret',
      domain: 'idas.uestc.edu.cn',
      hostOnly: true,
      path: '/',
      secure: false,
      httpOnly: true,
    });

    const observed: Array<{ url: string; cookie: string | null; referer: string | null; auth: string | null }> = [];

    const mockFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const h = new Headers(init?.headers);
      observed.push({
        url,
        cookie: h.get('cookie'),
        referer: h.get('referer'),
        auth: h.get('authorization'),
      });
      if (url.startsWith('https://idas.uestc.edu.cn/start')) {
        return new Response('', {
          status: 302,
          headers: { location: 'https://open.weixin.qq.com/connect/qrconnect?appid=1&redirect_uri=x&state=y' },
        });
      }
      if (url.startsWith('https://eams.uestc.edu.cn/huge')) {
        return new Response('A'.repeat(2048), { status: 200 });
      }
      return new Response('ok', { status: 200 });
    };

    const client = new SafeHttpClient({ cookies: jar, fetchImpl: mockFetch });
    const resp = await client.get('https://idas.uestc.edu.cn/start', {
      channel: 'wechat',
      headers: { Referer: 'https://idas.uestc.edu.cn/secret', Authorization: 'Bearer tok' },
    });
    assert.equal(resp.status, 200);
    assert.equal(observed.length, 2);
    assert.ok(observed[0]!.cookie?.includes('CASTGC=TGT-top-secret'));
    assert.equal(observed[0]!.referer, 'https://idas.uestc.edu.cn/secret');
    // On cross-origin redirect to open.weixin.qq.com: NO campus cookies, NO Referer, NO Authorization
    assert.equal(observed[1]!.cookie, null);
    assert.equal(observed[1]!.referer, null);
    assert.equal(observed[1]!.auth, null);

    // Body size cap enforcement
    await assert.rejects(
      () => client.get('https://eams.uestc.edu.cn/huge', { channel: 'campus', maxBodyBytes: 512 }),
      (e: unknown) => e instanceof AppError && e.kind === 'service'
    );
  });

  it('redact, output envelope, and control-char sanitizers protect secrets while keeping qrUrl functional', () => {
    assert.equal(sanitizeControlChars('ok\x1b[31mRED\x1b[0m\r\n\x07line'), 'okRED   line');
    const dirtyUrl =
      'http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=SECRET_SIGN&data=SECRET_DATA&ticket=ST-999&room=101';
    const cleaned = redactUrl(dirtyUrl);
    assert.ok(!cleaned.includes('SECRET_SIGN'));
    assert.ok(!cleaned.includes('SECRET_DATA'));
    assert.ok(!cleaned.includes('ST-999'));
    assert.ok(cleaned.endsWith('?<redacted>'));

    const text = 'CASTGC=TGT-12345; JSESSIONID=ABC999; mypwd=SuperSecret!42; enc=SuperSecret%2142; {"password":"p1"}';
    const scrubbed = redactSecrets(text, ['SuperSecret!42']);
    assert.ok(!scrubbed.includes('TGT-12345'));
    assert.ok(!scrubbed.includes('ABC999'));
    assert.ok(!scrubbed.includes('SuperSecret!42'));
    assert.ok(!scrubbed.includes('SuperSecret%2142'));
    assert.ok(!scrubbed.includes('"p1"'));

    // Output envelope preserves valid WeChat qrUrl uuid while scrubbing ANSI/C1 controls & secrets
    const jsonStr = formatEnvelope(
      {
        ok: true,
        data: {
          qrUrl: 'https://open.weixin.qq.com/connect/confirm?uuid=REALUUID987654',
          otherUrl: 'https://idas.uestc.edu.cn/x?uuid=MUST_HIDE',
          note: 'safe\x1b]52;c;evil\x07\u009b31mtext',
        },
      },
      { compact: true, extraSecrets: ['SecretToken!'] }
    );
    const env = JSON.parse(jsonStr) as { data: { qrUrl: string; otherUrl: string; note: string } };
    assert.equal(env.data.qrUrl, 'https://open.weixin.qq.com/connect/confirm?uuid=REALUUID987654');
    assert.ok(!env.data.otherUrl.includes('MUST_HIDE'));
    assert.equal(env.data.note, 'safe31mtext');

    assert.equal(maskIdentifier('2023090901001'), '2023*******01');
    // Prototype-safe HTML entity decoding
    assert.equal(decodeHtmlEntities('&toString;&amp;'), '&toString;&');
  });

  it('ConfigStore enforces 0700/0600 permissions, encrypted persistence, and rejects symlinks', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-cfg-test-'));
    try {
      const cfgDir = path.join(tmp, 'cfg');
      const store = new ConfigStore(cfgDir);
      store.saveSession({
        v: 1,
        bfp: '0123456789ABCDEF0123456789ABCDEF',
        principal: '20230001',
        updatedAt: Date.now(),
        cookies: [
          {
            name: 'CASTGC',
            value: 'TGT-should-not-be-plaintext',
            domain: 'idas.uestc.edu.cn',
            hostOnly: true,
            path: '/',
            secure: true,
            httpOnly: true,
          },
        ],
      });

      const rawDisk = fs.readFileSync(store.sessionFilePath, 'utf8');
      assert.ok(!rawDisk.includes('TGT-should-not-be-plaintext'), 'session must be encrypted on disk');
      assert.ok(!rawDisk.includes('20230001'), 'principal must be encrypted on disk');

      if (process.platform !== 'win32') {
        assert.equal(fs.statSync(cfgDir).mode & 0o777, 0o700);
        assert.equal(fs.statSync(store.sessionFilePath).mode & 0o777, 0o600);
        assert.equal(fs.statSync(store.localKeyFilePath).mode & 0o777, 0o600);
      }

      const loaded = store.loadSession();
      assert.equal(loaded.principal, '20230001');
      assert.equal(loaded.cookies.length, 1);

      // Symlink refusal (ConfigStore + writeIcsFile)
      const evilTarget = sentinelFile(tmp, 'outside.txt', 'hello');
      const symDir = path.join(tmp, 'sym-cfg');
      fs.mkdirSync(symDir);
      linkFixture(evilTarget, path.join(symDir, 'session.enc.json'));
      const symStore = new ConfigStore(symDir);
      assert.throws(
        () => symStore.loadSession(),
        (e: unknown) => e instanceof AppError && e.kind === 'security'
      );

      const symIcs = path.join(tmp, 'evil.ics');
      linkFixture(evilTarget, symIcs);
      assert.throws(
        () => writeIcsFile(symIcs, 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'),
        (e: unknown) => e instanceof AppError && e.kind === 'security'
      );
      assert.equal(fs.readFileSync(evilTarget, 'utf8'), 'hello');

      // Prototype key rejection in power history
      assert.throws(
        () =>
          store.appendPowerSnapshot({
            ts: Date.now(),
            date: '2026-03-01',
            roomName: '__proto__',
            remainingEnergy: 10,
            remainingMoney: 5,
          }),
        (e: unknown) => e instanceof AppError && e.kind === 'security'
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('webvpn URL rewriting blocks open-proxy bypass, excludes IDAS from rewrite, and validates WeChat redirect_uri', () => {
    assert.equal(isCampusDomain('eams.uestc.edu.cn'), true);
    assert.equal(isCampusDomain('uestc.edu.cn'), true);
    assert.equal(isCampusDomain('eviluestc.edu.cn'), false);

    const proxied = toWebVpnUrl('https://idas.uestc.edu.cn/authserver/login?a=1');
    assert.equal(
      proxied,
      'https://webvpn.uestc.edu.cn/https/77726476706e69737468656265737421f9f3408f69256d436a0bc7a99c406d3652/authserver/login?a=1'
    );
    const proxiedPower = toWebVpnUrl(
      'http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=a&data=b'
    );
    assert.ok(proxiedPower.startsWith('https://webvpn.uestc.edu.cn/http-7000/'));
    // Wrong path on power gateway IP must be rejected
    assert.throws(
      () => toWebVpnUrl('http://222.197.164.98:7000/zxapi/other'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => toWebVpnUrl('https://example.com/'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );

    // Pre-encoded WebVPN open-proxy bypass to external/metadata host must be blocked
    const evilEncoded = encodeWrdVpnHost('169.254.169.254');
    const evilVpnUrl = `https://webvpn.uestc.edu.cn/http/${evilEncoded}/latest/meta-data/`;
    assert.equal(isAllowedWebVpnUrl(new URL(evilVpnUrl)), false);
    assert.throws(
      () => assertUrlAllowed(new URL(evilVpnUrl), 'campus'),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () => toWebVpnUrl(evilVpnUrl),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );

    // --webvpn transparent rewrite must NOT rewrite idas.uestc.edu.cn (IdP) or webvpn itself
    assert.equal(shouldRewriteThroughWebVpn(new URL('https://idas.uestc.edu.cn/authserver/login')), false);
    assert.equal(shouldRewriteThroughWebVpn(new URL('https://webvpn.uestc.edu.cn/login')), false);
    assert.equal(shouldRewriteThroughWebVpn(new URL('https://eams.uestc.edu.cn/eams/')), true);

    // WeChat redirect_uri hijack protection
    assert.throws(
      () =>
        parseWechatAuthParams(
          'https://open.weixin.qq.com/connect/qrconnect?appid=a&state=s&redirect_uri=https://evil.uestc.edu.cn/steal'
        ),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    assert.throws(
      () =>
        parseWechatAuthParams(
          'https://open.weixin.qq.com/connect/qrconnect?appid=a&state=s&redirect_uri=http://idas.uestc.edu.cn/cb'
        ),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    const safeCb = buildWechatCallbackUrl(
      { redirectUri: 'https://idas.uestc.edu.cn/authserver/callback?x=1#frag', state: 'st1' },
      'wxcode1'
    );
    assert.equal(safeCb, 'https://idas.uestc.edu.cn/authserver/callback?x=1&code=wxcode1&state=st1');
  });

  it('SafeHttpClient blocks HTTPS->HTTP downgrade redirects', async () => {
    const mockFetch = async () =>
      new Response('', {
        status: 302,
        headers: { location: 'http://eams.uestc.edu.cn/eams/login.action' },
      });
    const client = new SafeHttpClient({ fetchImpl: mockFetch });
    await assert.rejects(
      () => client.get('https://idas.uestc.edu.cn/authserver/login', { channel: 'campus' }),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
  });
});
