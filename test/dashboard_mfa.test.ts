import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardLogin } from '../src/ui/login.js';
import type { UiServerDeps } from '../src/ui/server.js';
import { AppError } from '../src/core/errors.js';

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
  const {id} = await login.request(true,undefined);
  const body = Buffer.from(JSON.stringify({methodId:3,code:'123456'}));
  await assert.rejects(login.request(false,id,'send',body));
  assert.deepEqual(await login.request(false,id),{status:'challenge',methods:[{id:3,name:'test',kind}]});
  await assert.rejects(login.request(false,'stale','verify',body));
  if (kind==='wechat') {
    assert.equal((await login.request(false,id,'wechat',body)).status,'scan');
    await login.request(false,id);
  } else {
    await login.request(false,id,'send',body);
    assert.ok(sent);
    await login.request(false,id,'verify',body);
  }
  assert.equal(finished,1);
  await assert.rejects(login.request(false,id));
});
