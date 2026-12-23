import assert from 'node:assert/strict';
import test from 'node:test';
import { CookieJar } from '../src/core/cookies.js';
import { AppError } from '../src/core/errors.js';
import { SafeHttpClient } from '../src/core/http.js';
import { formatEnvelope } from '../src/core/output.js';
import { redactSecrets } from '../src/core/redact.js';
import { toWebVpnUrl } from '../src/core/webvpn.js';

const security = (error: unknown) => error instanceof AppError && error.kind === 'security';
const login = 'https://idas.uestc.edu.cn/authserver/login';

test('rejects plaintext campus and WeChat requests before transport or routing', async () => {
  let requests = 0;
  const http = new SafeHttpClient({ fetchImpl: async () => {
    requests++;
    return new Response('', { status:302, headers:{location:'http://yjsjy.uestc.edu.cn/pyxx/'} });
  } });
  for (const useWebVpn of [false,true]) {
    await assert.rejects(http.postForm('http://idas.uestc.edu.cn/authserver/login', { password:'fixture' }, {useWebVpn}), security);
    await assert.rejects(http.get('http://eams.uestc.edu.cn/', {useWebVpn}), security);
    await assert.rejects(http.get('http://open.weixin.qq.com/', { channel:'wechat',useWebVpn }), security);
    await assert.rejects(http.get(toWebVpnUrl('http://eams.uestc.edu.cn/'),{useWebVpn}), security);
  }
  assert.equal(requests,0);
  await assert.rejects(http.get(login),security);
  assert.equal(requests,1);
});

test('cross-service redirects permanently drop private headers and form data, even within WebVPN', async () => {
  for (const useWebVpn of [false,true]) {
    const first = 'https://eams.uestc.edu.cn/start';
    const second = 'https://online.uestc.edu.cn/next';
    const calls: RequestInit[] = [];
    const http = new SafeHttpClient({useWebVpn,fetchImpl:async (_url, init) => {
      calls.push(init!);
      const location = [second,first][calls.length - 1];
      return location ? new Response('', {status:307, headers:{location}}) : new Response('ok');
    }});
    await http.postForm(first, {password:'fixture'}, {headers:{'X-Example-Key':'private',Referer:first,Accept:'application/json'}});
    assert.equal(calls.length,3);
    assert.equal(new Headers(calls[0]!.headers).get('X-Example-Key'),'private');
    for (const call of calls.slice(1)) {
      const headers = new Headers(call.headers);
      assert.equal(headers.get('X-Example-Key'),null);
      assert.equal(headers.get('Referer'),null);
      assert.equal(headers.get('Accept'),'application/json');
      assert.equal(call.body,undefined);
      assert.equal(call.method,'GET');
    }
  }
});

test('only the identity provider may set and receive the campus login ticket', () => {
  const cookies = new CookieJar();
  cookies.setCookie(new URL('https://example.uestc.edu.cn/'), 'CASTGC=invalid; Domain=uestc.edu.cn; Path=/');
  assert.equal(cookies.hasCookie('CASTGC'),false);
  cookies.setCookie(new URL(login),'CASTGC=fixture; Domain=uestc.edu.cn; Path=/');
  assert.equal(cookies.getCookieHeader(new URL(login)), 'CASTGC=fixture');
  for (const target of ['https://eams.uestc.edu.cn/', 'https://sub.idas.uestc.edu.cn/', 'http://idas.uestc.edu.cn/'])
    assert.equal(cookies.getCookieHeader(new URL(target)),'');
});

test('structured output, headers and failure text conceal credentials without hiding a course code', () => {
  const secret = 'dummy';
  const fields = ['passphrase','password','access_token','refreshToken','client_secret','otpCode','dynamicCode',
    'uestc_ui_token','Authorization','X-Uestc-Attempt','Cookie','X-Selection-Owner'];
  const text = formatEnvelope({ok:true,data:{code:'C42',items:fields.map(key=>({[key]:secret}))}});
  assert.ok(!text.includes(secret));
  assert.equal(JSON.parse(text).data.code,'C42');
  for (const raw of ['?refresh_token=', '&client_secret=', 'dynamicCode=', 'uestc_ui_token=', 'X-Uestc-Attempt: ', 'X-Selection-Owner: '])
    assert.ok(!redactSecrets(raw + secret).includes(secret));
});
