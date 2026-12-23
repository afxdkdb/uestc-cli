import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardLogin } from '../src/ui/login.js';
import type { UiServerDeps } from '../src/ui/server.js';
import { AppError } from '../src/core/errors.js';

test('Android account sign-in never remembers the password and requires the issued MFA attempt', async () => {
  let needsVerification = true;
  const login = dashboardLogin({ auth: {
    getPrincipal: () => undefined,
    loginWithPassword: async (name: string, value: string, options: unknown) => {
      assert.equal(name, 'example');
      assert.equal(value, 'fixture');
      assert.deepEqual(options, { force: true, rememberPassword: false });
      if (needsVerification) throw new AppError('mfa_required', 'verify');
    },
    getPendingReauth: () => ({availableMethods:[{id:2, name:'手机', kind:'dynamic_code'}]}),
    mfaVerify: async () => { needsVerification = false; },
    finishDashboardReauth: () => {},
  }, life:{getPortalUserInfo:async()=>{}} } as unknown as UiServerDeps);
  const body = () => Buffer.from(JSON.stringify({username:'example',password:'fixture'}));
  const input = body();
  const result = await login.request(false, undefined, 'account', input);
  assert.ok(input.every(b => b === 0));
  assert.ok('id' in result && result.id && result.status === 'challenge');
  assert.ok(!JSON.stringify(result).includes('fixture'));
  const code = () => Buffer.from(JSON.stringify({methodId:2,code:'123456'}));
  await assert.rejects(login.request(false, 'stale', 'verify', code()));
  assert.equal((await login.request(false, result.id, 'verify', code())).status, 'authenticated');
  await assert.rejects(login.request(false, result.id, 'verify', code()));
  assert.equal((await login.request(false, undefined, 'account', body())).status, 'authenticated');
});

for (const kind of ['dynamic_code','wechat']) test('in-app verification '+kind, async () => {
  let finished = 0, second = false, sent = false;
  const login = dashboardLogin({ auth: {
    getPrincipal: () => undefined,
    startWechatLogin: async () => ({qrUrl:'https://example.org/qr'}),
    pollWechatOnceAndFinish: async () => {
      if (!second) throw new AppError('mfa_required','verify');
      return {status:'authenticated'};
    },
    getPendingReauth: () => ({availableMethods:[{id:3,name:'test',kind,privateField:'hidden'}]}),
    mfaSendCode: async () => { sent = true; },
    mfaVerify: async (args:unknown) => assert.deepEqual(args,{methodId:3,code:'123456',trustDevice:false}),
    startDashboardReauth: async () => {second=true; return 'https://example.org/second';},
    finishDashboardReauth: () => finished++,
  }, life:{getPortalUserInfo:async()=>{}} } as unknown as UiServerDeps);
  const start = await login.request(true,undefined);
  assert.ok('id' in start && start.id);
  const {id} = start;
  const body = () => Buffer.from(JSON.stringify({methodId:3,code:'123456'}));
  await assert.rejects(login.request(false,id,'send',body()));
  assert.deepEqual(await login.request(false,id),{status:'challenge',methods:[{id:3,name:'test',kind}]});
  await assert.rejects(login.request(false,'stale','verify',body()));
  if (kind==='wechat') {
    assert.equal((await login.request(false,id,'wechat',body())).status,'scan');
    await login.request(false,id);
  } else {
    await login.request(false,id,'send',body());
    assert.ok(sent);
    await assert.rejects(login.request(false,id,'send',body()), /60 秒/);
    await login.request(false,id,'verify',body());
  }
  assert.equal(finished,1);
  await assert.rejects(login.request(false,id));
});

test('local sign-in limits failed credentials across clients and wipes invalid or rejected requests', async () => {
  let count = 0, now = 10;
  const login = dashboardLogin({auth:{
    loginWithPassword: async () => { count++; throw new AppError('login', 'private response'); },
  }} as unknown as UiServerDeps, () => now);
  const invalid = Buffer.from('{');
  await assert.rejects(login.request(false, undefined,'account', invalid), /登录信息/);
  assert.ok(invalid.every(b => !b));
  const fail = async (limited = false) => {
    const payload = Buffer.from(JSON.stringify({username:'example',password:'test-secret'}));
    await assert.rejects(login.request(false, undefined,'account', payload, String(count)), limited ? /1 分钟/ : /未完成/);
    assert.ok(payload.every(b => !b));
  };
  for (let i = 0; i < 5; i++) await fail();
  await fail(true);
  assert.equal(count,5);
  now += 60_000;
  await fail();
  assert.equal(count,6);
});
