import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { linkFixture, sentinelFile } from './helpers/link-fixture.js';
import { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { ConfigStore } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import type { FetchLike } from '../src/core/http.js';
import {
  buildExamIcsEvents,
  EamsService,
  parseEamsExams,
} from '../src/modules/eams.js';
import { CampusLifeService } from '../src/modules/life.js';
import { PowerService } from '../src/modules/power.js';
import {
  computeUpcomingExams,
  filterClassesForDay,
  TodayService,
} from '../src/modules/today.js';
import { renderDashboardHtml } from '../src/ui/dashboard.js';
import { exportStaticDashboardHtml, startUiServer } from '../src/ui/server.js';

it('guards dashboard login, never returns QR links and restores data only to the verified owner', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-login-ui-'));
  const store = new ConfigStore(dir);
  const auth = new UestcAuth({ store, httpConfig: { fetchImpl: async () => { throw Error('offline'); } } });
  const sub = new SubsystemManager(auth);
  const life = new CampusLifeService(auth, sub);
  const power = new PowerService(auth, sub, store);
  const server = await startUiServer({ auth, life, power, today: new TodayService(auth, power, life),
    eams: new EamsService(auth, sub) }, { port: 0 });
  try {
    const launch = await rawHttpGet(server.port, server.launchUrl.slice(server.baseUrl.length));
    const Cookie = launch.headers['set-cookie']![0]!.split(';')[0]!;
    const headers = { Cookie, Origin: server.baseUrl, 'X-Uestc-Ui': '1' };
    const post = (p: string, id = '') => rawHttpGet(server.port, '/api/login/' + p,
      { ...headers, 'X-Uestc-Attempt': id }, 'POST');
    const health = async () => JSON.parse((await rawHttpGet(server.port, '/api/session', { Cookie: headers.Cookie })).body).data.health;
    assert.equal(await health(), 'signed-out');
    auth.setPrincipal('owner');
    assert.equal(await health(), 'expired');
    auth.cookies.setManual({ name: 'CASTGC', value: 'example', domain: 'idas.uestc.edu.cn',
      hostOnly: true, path: '/', secure: true, httpOnly: true });
    assert.equal(await health(), 'unknown');
    assert.equal((await rawHttpGet(server.port, '/api/login/start', { Cookie }, 'POST')).status, 403);
    assert.equal((await post('account')).status, 404, 'account form is only available in the APK');
    auth.startWechatLogin = async () => ({ qrUrl: 'https://example.org/demo', qrAscii: '', mode: 'login' });
    auth.pollWechatOnceAndFinish = async () => {
      auth.finishDashboardReauth();
      return { status: 'authenticated' };
    };
    for (const next of ['owner', 'other']) {
      store.saveAcademicCache({ v: 1, principal: 'owner', schedule: { semesterId: '1', syncedAt: 1, courses: [] } });
      life.getPortalUserInfo = async () => { auth.setPrincipal(next); return {}; };
      const start = await post('start');
      assert.equal(start.status, 200);
      assert.doesNotMatch(start.body, /example.org|qrUrl/);
      const { id, modules } = JSON.parse(start.body).data;
      assert.ok(modules.length > 20);
      assert.equal((await post('poll', 'stale')).status, 400);
      const prior = headers.Cookie;
      const second = await rawHttpGet(server.port, server.renewLaunchUrl().slice(server.baseUrl.length));
      const other = second.headers['set-cookie']![0]!.split(';')[0]!;
      assert.notEqual(other, prior);
      assert.equal((await rawHttpGet(server.port,'/api/login/poll',
        { ...headers, Cookie: other, 'X-Uestc-Attempt': id }, 'POST')).status, 400);
      const pendingLink = server.renewLaunchUrl();
      const signedIn = await post('poll', id);
      assert.equal(JSON.parse(signedIn.body).data.status, 'authenticated');
      headers.Cookie = signedIn.headers['set-cookie']![0]!.split(';')[0]!;
      assert.notEqual(headers.Cookie, prior);
      for (const old of [prior, other])
        assert.equal((await rawHttpGet(server.port, '/', {Cookie:old})).status, 401);
      assert.equal((await rawHttpGet(server.port,pendingLink.slice(server.baseUrl.length))).status, 401);
      assert.equal((await rawHttpGet(server.port, '/', headers)).status, 200);
      assert.equal((await post('poll', id)).status, 400);
      assert.equal(!!store.loadAcademicCache().schedule, next === 'owner');
    }

    // Simulate another instance changing the saved session while this one is signing in.
    const start = await post('start');
    const before = headers.Cookie;
    const save = store.loadSession.bind(store);
    store.loadSession = () => ({ ...save(), principal:'unrelated-account' });
    const unconfirmed = await post('poll', JSON.parse(start.body).data.id);
    assert.equal(unconfirmed.status, 500);
    assert.match(unconfirmed.body, /本机.*保存/);
    assert.doesNotMatch(unconfirmed.body, /unrelated-account|example|authenticated/);
    headers.Cookie = unconfirmed.headers['set-cookie']![0]!.split(';')[0]!;
    assert.equal((await rawHttpGet(server.port, '/', {Cookie:before})).status, 401);
    assert.equal((await rawHttpGet(server.port, '/api/session', headers)).status, 500);
    assert.equal((await rawHttpGet(server.port, '/api/eams/sync', headers, 'POST')).status, 500);
    store.loadSession = save;
    store.saveAcademicCache({ v:1, principal:'other', schedule:{ semesterId:'1', syncedAt:42, courses:[] } });
    const savedWrite = store.saveSession.bind(store);
    const writeStart = await post('start');
    store.saveSession = () => { throw Error('test-private-path'); };
    const failedWrite = await post('poll', JSON.parse(writeStart.body).data.id);
    assert.equal(failedWrite.status, 500);
    assert.match(failedWrite.body, /已暂停同步/);
    assert.doesNotMatch(failedWrite.body, /test-private-path|authenticated/);
    assert.equal(store.loadAcademicCache().schedule?.syncedAt,42);
    headers.Cookie = failedWrite.headers['set-cookie']![0]!.split(';')[0]!;
    assert.equal((await rawHttpGet(server.port, '/api/academic/route', headers)).status, 500);
    store.saveSession = savedWrite;
    const retry = await post('start');
    const recovered = await post('poll', JSON.parse(retry.body).data.id);
    assert.equal(recovered.status,200);
    headers.Cookie = recovered.headers['set-cookie']![0]!.split(';')[0]!;
    assert.equal(await health(),'unknown');
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function rawHttpGet(
  port: number,
  reqPath: string,
  headers: Record<string, string> = {},
  method: 'GET' | 'POST' = 'GET'
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c as Buffer));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        );
      }
    );
    req.on('error', reject);
    if (method === 'POST') req.write('{}');
    req.end();
  });
}

describe('modules/today + new life APIs + local UI server security', () => {
  it('renews a one-use desktop link after cookie loss without ending other browser sessions', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-ui-reopen-'));
    try {
      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store });
      const sub = new SubsystemManager(auth);
      const life = new CampusLifeService(auth, sub);
      const power = new PowerService(auth, sub, store);
      const ui = await startUiServer({
        auth, life, power, eams: new EamsService(auth, sub), today: new TodayService(auth, power, life),
      }, { port: 0 });
      try {
        const visit = (url: string, cookie?: string) =>
          rawHttpGet(ui.port, url.slice(ui.baseUrl.length), cookie ? { Cookie: cookie } : {});
        assert.equal((await visit(ui.launchUrl + '&token=' + ui.token)).status, 401);
        const original = await visit(ui.launchUrl);
        assert.equal(original.status, 302);
        const cookie = original.headers['set-cookie']![0]!.split(';')[0]!;
        assert.equal((await rawHttpGet(ui.port, '/')).status, 401);
        assert.equal((await visit(ui.launchUrl)).status, 401);

        const superseded = ui.renewLaunchUrl();
        const fresh = ui.renewLaunchUrl();
        assert.equal((await visit(superseded)).status, 401);
        const reopened = await visit(fresh);
        assert.equal(reopened.status, 302);
        assert.equal(reopened.headers.location, '/');
        assert.match(reopened.headers['set-cookie']![0]!, /HttpOnly; SameSite=Strict/);
        assert.equal((await visit(fresh)).status, 401);
        assert.equal((await rawHttpGet(ui.port, '/', { Cookie: cookie })).status, 200);

        const returning = ui.renewLaunchUrl();
        assert.equal((await rawHttpGet(ui.port, '/', {Cookie: cookie + '; ' + cookie})).status, 401);
        assert.equal((await rawHttpGet(ui.port, '/api/session', {Cookie: cookie, 'Sec-Fetch-Site': 'same-site'})).status, 403);
        assert.equal((await rawHttpGet(ui.port, '/api/login/start', {
          Cookie: cookie, Origin: 'http://localhost:' + ui.port, 'X-Uestc-Ui':'1'
        }, 'POST')).status, 403);
        assert.equal((await visit(returning, cookie)).status, 302);
        assert.equal((await rawHttpGet(ui.port, '/', {Cookie:cookie})).status, 401);
        assert.equal((await visit(returning)).status, 401);
        assert.equal((await rawHttpGet(ui.port, '/api/dashboard')).status, 401);
      } finally {
        await ui.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('combines public academic notices without a portal session and isolates failed sections', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-jwc-'));
    try {
      let requests = 0, failTeacher = false;
      const origin = 'https://www.jwc.uestc.edu.cn';
      const row = (url: string, title: string, day: string) =>
        `<a href="${url}"><h3><p>${title}</p><img src="new.png"></h3><span>${day}</span></a>`;
      const fetchImpl: FetchLike = async (input, init) => {
        requests++;
        assert.equal(new Headers(init?.headers).has('cookie'), false);
        assert.equal(init?.redirect, 'manual');
        const url = String(input);
        if (url === origin + '/tzgg/xsswgg.htm') {
          const item = row('../info/1126/101.htm', '课程 &amp; 考试', '2026-10-10');
          return new Response(item + item + row('https://example.org/info/1126/102.htm', '外部', '2026-12-15'),
            { headers: { 'Set-Cookie': 'page=public; Path=/' } });
        }
        if (url === origin + '/tzgg/jsswgg.htm') {
          return failTeacher ? new Response('unavailable', { status: 503 })
            : new Response(row('/info/1128/104.htm', '教学安排', '2026-12-15'));
        }
        assert.equal(url, origin + '/info/1126/101.htm');
        return new Response('<div>菜单</div><div id="vsb_content"><div><p>考试安排</p><script>ignore()</script></div>' +
          '<a href="/system/file?id=2&amp;part=3">附件</a><a href="javascript:alert()">文字</a></div><p>页脚</p>');
      };
      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store, httpConfig: { fetchImpl } });
      auth.cookies.setManual({
        name: 'private', value: 'local', domain: 'www.jwc.uestc.edu.cn',
        hostOnly: true, path: '/', secure: true, httpOnly: true,
      });
      const sub = new SubsystemManager(auth);
      const life = new CampusLifeService(auth, sub);
      const power = new PowerService(auth, sub, store);
      const today = new TodayService(auth, power, life);
      await today.buildBrief({ offline: true, includeJwcNotices: true });
      assert.equal(requests, 0);
      const ui = await startUiServer({ auth, life, power, today, eams: new EamsService(auth, sub) }, { port: 0 });
      try {
        const launch = await rawHttpGet(ui.port, ui.launchUrl.slice(ui.baseUrl.length));
        const Cookie = launch.headers['set-cookie']![0]!.split(';')[0]!;
        const get = (route: string) => rawHttpGet(ui.port, route, { Cookie });
        const brief = JSON.parse((await get('/api/dashboard')).body).data.brief;
        assert.deepEqual(brief.notices.map((n: { source: string }) => n.source), ['教师事务公告', '学生事务公告']);
        assert.equal(brief.notices[1].title, '课程 & 考试');
        assert.equal(brief.notices[1].originalUrl, origin + '/info/1126/101.htm');
        const route = '/api/notice/detail?id=jwc%3A1126%3A101';
        assert.equal((await rawHttpGet(ui.port, route)).status, 401);
        assert.equal((await get(route + '%2Fextra')).status, 400);
        assert.equal(requests, 2);
        const detail = JSON.parse((await get(route)).body).data;
        assert.equal(detail.id, 'jwc:1126:101');
        assert.deepEqual(detail.parts, [
          { text: '考试安排\n\n' }, { text: '附件', href: origin + '/system/file?id=2&part=3' }, { text: '文字' },
        ]);
        assert.equal(auth.cookies.hasCookie('page'), false);
        failTeacher = true;
        const partial = await today.buildBrief({ includeJwcNotices: true });
        assert.deepEqual(partial.jwcUnavailable, ['教师事务公告']);
        assert.equal(partial.notices.length, 1);
        assert.equal(partial.notices[0]?.id, detail.id);
      } finally {
        await ui.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('reads only a matching portal name for the greeting without changing the signed-in account', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-greeting-'));
    try {
      let calls = 0;
      const d = { account: '', user_number: 'demo-a', user_name: '  林同学  ' };
      const fetchImpl: FetchLike = async () => {
        calls++;
        return new Response(JSON.stringify({ e: 0, d }));
      };
      const auth = new UestcAuth({ store: new ConfigStore(tmp), httpConfig: { fetchImpl } });
      const life = new CampusLifeService(auth, new SubsystemManager(auth));
      auth.setPrincipal('demo-a');
      assert.equal(await life.getPortalDisplayName(), undefined);
      assert.equal(calls, 0);
      auth.cookies.setManual({
        name: 'CASTGC', value: 'TGT-mock', domain: 'idas.uestc.edu.cn',
        hostOnly: true, path: '/', secure: true, httpOnly: true,
      });
      auth.markSubsystemReady('online');
      const identities: string[][] = [];
      const record = (id: string, name: string) => { identities.push([id, name]); };
      assert.equal(await life.getPortalDisplayName(record), '林同学');
      assert.deepEqual(identities, [['demo-a', '林同学']]);
      for (const value of ['', '  ', 'demo-a', '123456']) {
        d.user_name = value;
        assert.equal(await life.getPortalDisplayName(), undefined);
      }
      d.user_name = '其他同学';
      d.user_number = 'demo-b';
      assert.equal(await life.getPortalDisplayName(record), undefined);
      assert.equal(identities.length, 1);
      assert.equal(auth.getPrincipal(), 'demo-a');
      assert.deepEqual(await life.getPortalUserInfo(), d);
      assert.equal(auth.getPrincipal(), 'demo-b');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('discards a dashboard response when the account changes during the request', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-changed-account-'));
    try {
      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store });
      const sub = new SubsystemManager(auth);
      const life = new CampusLifeService(auth, sub);
      const power = new PowerService(auth, sub, store);
      const today = new TodayService(auth, power, life);
      auth.setPrincipal('first');
      const brief = await today.buildBrief({ offline: true });
      life.getPortalDisplayName = async () => '旧账号姓名';
      today.buildBrief = async () => {
        await Promise.resolve();
        auth.setPrincipal('second');
        return brief;
      };
      const ui = await startUiServer({ auth, life, power, today, eams: new EamsService(auth, sub) }, { port: 0 });
      try {
        const login = await rawHttpGet(ui.port, '/?token=' + ui.token);
        const Cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
        const response = await rawHttpGet(ui.port, '/api/dashboard', { Cookie });
        assert.equal(response.status, 401);
        assert.doesNotMatch(response.body, /旧账号姓名/);
      } finally {
        await ui.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('filterClassesForDay, computeUpcomingExams, and getNextBusSchedule compute accurate timelines', () => {
    const courses = [
      {
        courseId: 'CS101',
        courseName: '数据结构',
        teacher: '张老师',
        room: '品学楼C101',
        weeks: [1, 2, 16],
        weeksText: '1-2,16周',
        slots: [{ dayOfWeek: 1, startSection: 1, endSection: 2 }],
      },
    ];
    // 09:00 = 540 mins -> ongoing (08:30..10:05)
    const ongoing = filterClassesForDay(courses, 16, 1, 9 * 60);
    assert.equal(ongoing.length, 1);
    assert.equal(ongoing[0]?.status, 'ongoing');
    assert.equal(ongoing[0]?.startTime, '08:30');
    assert.equal(ongoing[0]?.endTime, '10:05');

    assert.equal(filterClassesForDay(courses, 15, 1, 9 * 60).length, 0);

    const exams = computeUpcomingExams(
      [
        {
          courseName: '军事理论',
          examType: 1,
          examTypeName: '期末考试',
          date: '2026-12-20',
          timeRange: '14:00-16:00',
          address: '品学楼A212',
          seat: '32',
          status: '正常',
        },
        {
          courseName: '已结束科目',
          examType: 1,
          examTypeName: '期末考试',
          date: '2026-12-01',
          timeRange: '09:00-11:00',
          address: '立人楼A101',
          seat: '1',
          status: '正常',
        },
      ],
      '2026-12-14'
    );
    assert.equal(exams.length, 1);
    assert.equal(exams[0]?.courseName, '军事理论');
    assert.equal(exams[0]?.daysLeft, 6);
  });

  it('reads the portal-wide unread count and marks all broadcasts only on a protected POST', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-inbox-'));
    try {
      let writes = 0;
      const writeTargets: string[] = [];
      let result = 'failure';
      let started!: () => void;
      let resume!: () => void;
      const pending = new Promise<void>(resolve => { started = resolve; });
      const release = new Promise<void>(resolve => { resume = resolve; });
      const mockFetch: FetchLike = async input => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/set_msg_read')) {
          writes++;
          writeTargets.push(url.search);
          if (writes === 6) {
            started();
            await release;
          }
          if (result === 'invalid') return new Response('unexpected response');
          if (result === 'expired') return Response.json({ e: 401 });
          return Response.json({ e: result === 'success' ? 0 : 500 });
        }
        if (url.pathname.endsWith('/get_msg_list')) {
          const unread = url.searchParams.get('read_status') === 'unread';
          return Response.json({ e: 0, d: {
            count: unread ? 12 : 40,
            data: [{
              log_id: unread ? '2' : '1', has_read: !unread,
              title: unread ? '早期群发' : '【示例】正文详见 https://www.uestc.edu.cn/?a=1。',
              content: unread ? '<p>校内正文</p><script>ignored()</script>' : '正文详见 https://www.uestc.edu.cn/?a=1。',
              url: unread ? 'https://outside.example/' : 'https://my.uestc.edu.cn/article',
            }],
          } });
        }
        return Response.json({ e: 0, d: {} });
      };
      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store, httpConfig: { fetchImpl: mockFetch } });
      const sub = new SubsystemManager(auth);
      const life = new CampusLifeService(auth, sub);
      const power = new PowerService(auth, sub, store);
      const inbox = await life.getPortalInbox(1);
      assert.equal(inbox.messages[0]?.hasRead, true);
      assert.equal(inbox.unreadMessages, 12);
      assert.equal(inbox.unreadPreview?.[0]?.title, '早期群发');
      assert.equal(inbox.messages[0]?.title, '【示例】');
      assert.doesNotMatch(JSON.stringify(inbox), /校内正文|正文详见|https:/);
      const live = await life.getPortalInbox(1, true);
      assert.equal(live.messages[0]?.detail?.originalUrl, 'https://my.uestc.edu.cn/article');
      assert.deepEqual(live.messages[0]?.detail?.parts[1], {
        text: 'www.uestc.edu.cn',
        href: 'https://www.uestc.edu.cn/?a=1',
      });
      assert.doesNotMatch(live.messages[0]!.title, /https:/);
      assert.deepEqual(live.unreadPreview?.[0]?.detail, { title: '早期群发', parts: [{ text: '校内正文' }] });
      const ui = await startUiServer({
        auth, life, power, eams: new EamsService(auth, sub), today: new TodayService(auth, power, life),
      }, { port: 0 });
      try {
        const path = '/api/inbox/read-all';
        const login = await rawHttpGet(ui.port, '/?token=' + ui.token);
        const Cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
        const headers = { Cookie, Origin: ui.baseUrl, 'X-Uestc-Ui': '1' };
        assert.equal((await rawHttpGet(ui.port, path, {}, 'POST')).status, 401);
        assert.equal((await rawHttpGet(ui.port, path, { Cookie }, 'POST')).status, 403);
        assert.equal((await rawHttpGet(ui.port, path, headers)).status, 404);
        assert.equal(writes, 0);
        const mark = () => rawHttpGet(ui.port, path, headers, 'POST');
        assert.equal((await mark()).status, 500);
        result = 'invalid';
        assert.equal(JSON.parse((await mark()).body).error.kind, 'uncertain');
        result = 'expired';
        assert.equal((await mark()).status, 401);
        assert.equal(writes, 3, 'do not replay writes');
        result = 'success';
        assert.deepEqual(JSON.parse((await mark()).body), { ok: true, data: { marked: true } });
        assert.equal(writes, 4);
        const single = '/api/inbox/read?id=2';
        assert.equal((await rawHttpGet(ui.port, single, headers)).status, 404);
        assert.equal((await rawHttpGet(ui.port, single, { Cookie }, 'POST')).status, 403);
        assert.equal((await rawHttpGet(ui.port, '/api/inbox/read?id=2%26whole%3D1', headers, 'POST')).status, 400);
        assert.equal((await rawHttpGet(ui.port, single, headers, 'POST')).status, 200);
        assert.deepEqual(writeTargets, [...Array(4).fill('?whole=1'), '?log_id=2']);
        const first = rawHttpGet(ui.port, single, headers, 'POST');
        try {
          await Promise.race([pending, first.then(() => assert.fail('expected pending write'))]);
          assert.equal((await rawHttpGet(ui.port, single, headers, 'POST')).status, 409);
          assert.equal((await mark()).status, 409);
          assert.equal(writes, 6);
        } finally {
          resume();
        }
        assert.equal((await first).status, 200);
        assert.equal((await mark()).status, 200);
      } finally {
        await ui.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('TodayService aggregates encrypted academic cache, portal inbox, OPAC detail, teacher search, and low-balance alerts', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-today-test-'));
    try {
      const mockFetch: FetchLike = async (input) => {
        const url = String(input);
        if (url.includes('actionCasLogin')) return new Response('ok', { status: 200 });
        if (url.includes('/site/user_info')) {
          const d = { account: '2026310208026', user_name: '模拟姓名', depart_name: '模拟院系' };
          return new Response(JSON.stringify({ e: 0, d }), { status: 200 });
        }
        if (url.includes('/site/bedroom')) {
          return new Response(
            JSON.stringify({ e: 0, d: { roomName: 'B1-101', sydl: '8.5', syje: '4.6', msg: 'ok' } }),
            { status: 200 }
          );
        }
        if (url.includes('/site/get_ykt')) {
          return new Response(
            JSON.stringify({ e: 0, d: { YHZH: '2026310208026', KH: '906273', KYE: 12.5, KYXQ: '20300710', KZTDM: '1' } }),
            { status: 200 }
          );
        }
        if (url.includes('/site/get_num_email')) {
          return new Response(JSON.stringify({ e: 0, d: { emailNum: 2 } }), { status: 200 });
        }
        if (url.includes('/site/get_my_daiban_list')) {
          return new Response(JSON.stringify({ e: 0, d: { total: 1, data: [{ id: '1', title: '奖学金确认', status_name: '待处理', create_time: '2026-12-14' }] } }), { status: 200 });
        }
        if (url.includes('/site/get_msg_list')) {
          return new Response(JSON.stringify({ e: 0, d: { count: 1, data: [{ log_id: '9', time: '2026-12-14', has_read: false, source_name: '移动校园', title: '校园通知', content: '模拟消息正文', url: 'https://my.uestc.edu.cn/article' }] } }), { status: 200 });
        }
        if (url.includes('/site/get_book_num')) {
          return new Response(JSON.stringify({ e: 0, d: { count: 1 }, m: 'ok' }), { status: 200 });
        }
        if (url.endsWith('/site/school_notice/detail?id=1')) {
          return Response.json({ e: 0, d: { id: 1, title: '放假通知', content: '<p>放假安排</p>' } });
        }
        if (url.includes('/site/school_notice/lists')) {
          return new Response(JSON.stringify({ e: 0, d: { total: 1, list: [{ id: 1, title: '放假通知', publish_time: '2026-12-10', is_top: 1 }] } }), { status: 200 });
        }
        if (url.includes('/site/teacherhome/search')) {
          return new Response(JSON.stringify({ e: 0, d: [{ name: '张教授', account: '5001', homepage_url: 'https://faculty.uestc.edu.cn/zhang' }] }), { status: 200 });
        }
        if (url.includes('/find/searchResultDetail/getBookDetail')) {
          return new Response(JSON.stringify({ success: true, data: { bean2List: [{ description: '题名/责任者', fieldVal: '信号与系统/于庆' }] } }), { status: 200 });
        }
        if (url.includes('/find/physical/groupitems')) {
          return new Response(JSON.stringify({ success: true, data: [{ callNo: 'TN911.6 137.4', barcode: 'B1', curLocationName: '清水河图书馆', locationName: '中文图书区', processType: '在架' }] }), { status: 200 });
        }
        return new Response('ok', { status: 200 });
      };

      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store, httpConfig: { fetchImpl: mockFetch } });
      auth.cookies.setManual({
        name: 'CASTGC',
        value: 'TGT-mock',
        domain: 'idas.uestc.edu.cn',
        hostOnly: true,
        path: '/',
        secure: true,
        httpOnly: true,
      });

      // Seed encrypted academic cache and verify disk encryption
      store.saveAcademicCache({
        v: 1,
        principal: '2026310208026',
        schedule: {
          semesterId: '523',
          semesterLabel: '2026-2027-1',
          syncedAt: Date.now(),
          courses: [
            {
              courseId: 'M101',
              courseName: '微积分</script><img src=x>',
              teacher: '王老师',
              room: '品学楼B101',
              weeks: [16],
              weeksText: '16周',
              slots: [{ dayOfWeek: 1, startSection: 1, endSection: 2 }],
            },
          ],
        },
        exams: {
          semesterId: '523',
          examType: '1',
          syncedAt: Date.now(),
          exams: [
            {
              courseName: '微积分',
              examType: 1,
              examTypeName: '期末考试',
              date: '2026-12-20',
              timeRange: '14:00-16:00',
              address: '品学楼B101',
              seat: '12',
              status: '正常',
            },
          ],
        },
      });
      const rawCacheDisk = fs.readFileSync(store.academicCachePath, 'utf8');
      assert.ok(!rawCacheDisk.includes('微积分'), 'academic cache must be encrypted on disk');

      const sub = new SubsystemManager(auth);
      const power = new PowerService(auth, sub, store);
      const life = new CampusLifeService(auth, sub);
      const eams = new EamsService(auth, sub);
      const today = new TodayService(auth, power, life);

      // 2026-12-14 is Monday of Week 16 (since 2026-08-31 is Week 1 Monday)
      const brief = await today.buildBrief({ nowDate: new Date('2026-12-14T01:00:00Z') });
      assert.equal(brief.term?.currentWeek, 16);
      assert.equal(brief.tomorrowWeek, 16);
      assert.equal(brief.todayClasses.length, 1);
      assert.equal(brief.upcomingExams.length, 1);
      assert.equal(brief.upcomingExams[0]?.daysLeft, 6);
      assert.equal(brief.power?.lowEnergyWarning, true);
      assert.equal(brief.ecard?.balanceCny, 12.5);
      assert.equal(brief.inbox?.unreadEmails, 2);
      assert.equal(brief.inbox?.todoCount, 1);
      assert.ok(brief.alerts.some((a) => a.category === 'power' && a.level === 'danger'));
      assert.ok(brief.alerts.some((a) => a.category === 'ecard' && a.level === 'warn'));
      assert.ok(brief.alerts.some((a) => a.category === 'exam'));

      // Teacher search & OPAC book detail
      const teachers = await life.searchTeachers('张');
      assert.equal(teachers.count, 1);
      assert.equal(teachers.teachers[0]?.homepageUrl, 'https://faculty.uestc.edu.cn/zhang');

      const detail = await life.getLibraryBookDetail('718389');
      assert.equal(detail.totalHoldings, 1);
      assert.equal(detail.availableHoldings, 1);
      assert.equal(detail.holdings[0]?.callNo, 'TN911.6 137.4');

      // Bus next countdown at 07:15 Beijing time (Monday) -> next qsh-sh is 07:20 (5 min)
      const busNext = life.getNextBusSchedule('qsh-sh', new Date('2026-12-13T23:15:00Z'));
      assert.equal(busNext.dayType, 'weekday');
      assert.equal(busNext.departures[0]?.nextTime, '07:20');
      assert.equal(busNext.departures[0]?.minutesUntil, 5);

      const atDeparture = life.getNextBusSchedule('qsh-sh', new Date('2026-12-13T23:20:00Z'));
      assert.equal(atDeparture.departures[0]?.nextTime, '07:30');

      // Start local UI server on ephemeral port 0 and test all security gates
      const ui = await startUiServer({ auth, eams, power, life, today }, { port: 0 });
      try {
        // 1) DNS rebinding Host rejection
        const badHost = await rawHttpGet(ui.port, '/', { Host: 'evil.com:3721' });
        assert.equal(badHost.status, 403);

        // 2) Missing token rejected with 401
        const unauth = await rawHttpGet(ui.port, '/api/dashboard', { Host: `127.0.0.1:${ui.port}` });
        assert.equal(unauth.status, 401);

        // 3) Wrong token rejected with 401
        const badTok = await rawHttpGet(ui.port, '/?token=wrong', { Host: `127.0.0.1:${ui.port}` });
        assert.equal(badTok.status, 401);

        // 4) Valid token exchanges for HttpOnly SameSite=Strict cookie and redirects to clean /
        const loginRes = await rawHttpGet(ui.port, `/?token=${ui.token}`, { Host: `127.0.0.1:${ui.port}` });
        assert.equal(loginRes.status, 302);
        assert.equal(loginRes.headers.location, '/');
        const setCookie = String(loginRes.headers['set-cookie']?.[0] ?? '');
        assert.ok(setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Strict'));
        const cookiePair = setCookie.split(';')[0]!;

        // 4b) Single-use bootstrap token cannot be reused after first exchange
        const replayTok = await rawHttpGet(ui.port, `/?token=${ui.token}`, { Host: `127.0.0.1:${ui.port}` });
        assert.equal(replayTok.status, 401);
        assert.ok(!cookiePair.includes(ui.token), 'session cookie token must be distinct from bootstrap token');

        // 5) Authenticated HTML includes strict per-request CSP nonce, valid JS syntax, and zero inline style attrs
        const htmlRes = await rawHttpGet(ui.port, '/', {
          Host: `127.0.0.1:${ui.port}`,
          Cookie: cookiePair,
        });
        assert.equal(htmlRes.status, 200);
        assert.equal(htmlRes.headers['x-frame-options'], 'DENY');
        assert.equal(htmlRes.headers['x-content-type-options'], 'nosniff');
        assert.match(String(htmlRes.headers['content-security-policy']), /script-src 'nonce-/);
        assert.equal(/\sstyle=/.test(htmlRes.body), false, 'strict CSP forbids inline style attributes');
        const scriptMatches = [...htmlRes.body.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
        assert.ok(scriptMatches.length >= 1);
        for (const m of scriptMatches) {
          assert.doesNotThrow(() => new Function(m[1]!), 'embedded dashboard JS must parse cleanly');
        }

        // Desktop bundles must never contain session data or weaken the dashboard CSP.
        assert.equal(htmlRes.headers['cache-control'], 'no-store');
        assert.ok(!htmlRes.body.includes('学分进度与单科绩点模拟'));
        const compressedPage = await fetch(ui.baseUrl + '/', {headers: {cookie: cookiePair, 'accept-encoding': 'gzip'}});
        assert.equal(compressedPage.headers.get('content-encoding'), 'gzip');
        assert.equal(compressedPage.headers.get('cache-control'), 'no-store');
        assert.notEqual(compressedPage.headers.get('content-security-policy'), htmlRes.headers['content-security-policy']);
        assert.ok((await compressedPage.text()).includes('id="mainNav"'));
        const plainPage = await rawHttpGet(ui.port, '/', {Cookie:cookiePair, 'Accept-Encoding':'br, gzip;q=0'});
        assert.equal(plainPage.headers['content-encoding'], undefined);
        assert.ok(plainPage.body.includes('id="mainNav"'));
        const assets = [...htmlRes.body.matchAll(/\/assets\/ui\/[a-zA-Z]+\.[0-9a-f]{20}\.(js|css)/g)];
        assert.deepEqual(assets.map(([url]) => url.slice('/assets/ui/'.length).split('.')[0]).sort(),
          ['campus', 'campusExtensions', 'charger', 'degree', 'selection', 'studyRoom']);
        for (const [path, ext] of assets) {
          assert.equal((await rawHttpGet(ui.port, path)).status, 401);
          const asset = await rawHttpGet(ui.port, path, { Cookie: cookiePair });
          assert.equal(asset.status, 200);
          assert.match(String(asset.headers['cache-control']), /private, max-age=31536000, immutable/);
          assert.equal(asset.headers.vary, 'Accept-Encoding');
          assert.equal(asset.headers['x-content-type-options'], 'nosniff');
          assert.ok(!asset.body.includes('模拟姓名') && !asset.body.includes(cookiePair));
          assert.ok(asset.body.length > 1000);
          if (ext === 'js') assert.doesNotThrow(() => new Function(asset.body));
          else assert.match(String(asset.headers['content-type']), /^text\/css/);
          const gzip = await fetch(ui.baseUrl + path, { headers: { cookie: cookiePair, 'accept-encoding': 'gzip' } });
          assert.equal(gzip.headers.get('content-encoding'), 'gzip');
          assert.equal(await gzip.text(), asset.body);
        }
        const miss = await rawHttpGet(ui.port, '/assets/ui/unknown.js', { Cookie: cookiePair });
        assert.equal(miss.status, 404);
        assert.equal(miss.headers['cache-control'], 'no-store');

        // 6) Authenticated /api/dashboard & /api/ics/schedule succeed
        const dashRes = await rawHttpGet(ui.port, '/api/dashboard', {
          Host: `127.0.0.1:${ui.port}`,
          Cookie: cookiePair,
        });
        assert.equal(dashRes.status, 200);
        const dashJson = JSON.parse(dashRes.body) as {
          ok: boolean; data: { courses: unknown[]; brief: { displayName?: string } };
        };
        assert.equal(dashJson.ok, true);
        assert.equal(dashJson.data.brief.displayName, '模拟姓名');
        assert.doesNotMatch(dashRes.body, /模拟院系/);
        assert.ok(!('displayName' in brief));
        assert.equal(dashJson.data.courses.length, 1);
        assert.match(dashRes.body, /模拟消息正文/);
        assert.equal(brief.inbox?.messages[0]?.detail, undefined);

        const noticePath = '/api/notice/detail?id=1';
        assert.equal((await rawHttpGet(ui.port, noticePath)).status, 401);
        assert.equal((await rawHttpGet(ui.port, '/api/notice/detail?id=bad', { Cookie: cookiePair })).status, 400);
        const detail = await rawHttpGet(ui.port, noticePath, { Cookie: cookiePair });
        assert.equal(detail.status, 200);
        assert.deepEqual(JSON.parse(detail.body).data.parts, [{ text: '放假安排' }]);

        const icsRes = await rawHttpGet(ui.port, '/api/ics/schedule', {
          Host: `127.0.0.1:${ui.port}`,
          Cookie: cookiePair,
        });
        assert.equal(icsRes.status, 200);
        assert.ok(icsRes.body.includes('BEGIN:VCALENDAR\r\n'));

        for (const kind of ['schedule', 'exams']) {
          const xlsx = await rawHttpGet(ui.port, '/api/xlsx/' + kind, {
            Host: `127.0.0.1:${ui.port}`,
            Cookie: cookiePair,
          });
          assert.equal(xlsx.status, 200);
          assert.match(String(xlsx.headers['content-type']), /spreadsheetml.sheet/);
          assert.ok(String(xlsx.headers['content-disposition']).includes(kind + '.xlsx'));
          assert.ok(xlsx.body.startsWith('PK'));

          const csv = await rawHttpGet(ui.port, '/api/csv/' + kind, {
            Host: `127.0.0.1:${ui.port}`,
            Cookie: cookiePair,
          });
          assert.equal(csv.status, 200);
          assert.match(String(csv.headers['content-type']), /text\/csv; charset=utf-8/);
          assert.ok(String(csv.headers['content-disposition']).includes(kind + '.csv'));
          assert.ok(csv.body.includes('微积分'));
          assert.ok(csv.body.includes(kind === 'schedule' ? '第16周' : '座位 12'));
        }

        // 7) CSRF protection on POST without X-Uestc-Ui or with cross-origin Origin
        const csrf1 = await rawHttpGet(
          ui.port,
          '/api/power/query',
          { Host: `127.0.0.1:${ui.port}`, Cookie: cookiePair },
          'POST'
        );
        assert.equal(csrf1.status, 403);

        const csrf2 = await rawHttpGet(
          ui.port,
          '/api/power/query',
          {
            Host: `127.0.0.1:${ui.port}`,
            Cookie: cookiePair,
            'X-Uestc-Ui': '1',
            Origin: 'https://evil.example',
          },
          'POST'
        );
        assert.equal(csrf2.status, 403);

        // 7b) POST without Origin header (even with X-Uestc-Ui) must be rejected
        const csrf3 = await rawHttpGet(
          ui.port,
          '/api/power/query',
          {
            Host: `127.0.0.1:${ui.port}`,
            Cookie: cookiePair,
            'X-Uestc-Ui': '1',
          },
          'POST'
        );
        assert.equal(csrf3.status, 403);

        // 8) Static HTML export escapes </script>, injects CSP meta, masks PII, writes 0600, and refuses target/ancestor symlinks
        const staticHtmlPath = path.join(tmp, 'campus.html');
        const exported = await exportStaticDashboardHtml({ auth, eams, power, life, today }, staticHtmlPath, true);
        const exportedHtml = fs.readFileSync(exported.file, 'utf8');
        assert.doesNotMatch(exportedHtml, /模拟消息正文|my\.uestc\.edu\.cn\/article/);
        assert.ok(!exportedHtml.includes('微积分</script>'), 'script breakout must be escaped in static JSON');
        assert.ok(exportedHtml.includes('\\u003c/script\\u003e'));
        assert.ok(!exportedHtml.includes('模拟姓名'));
        assert.ok(exportedHtml.includes('http-equiv="Content-Security-Policy"'), 'static HTML must include CSP meta');
        assert.ok(!exportedHtml.includes('202600010001'), 'static HTML must mask student principal');
        assert.ok(!exportedHtml.includes('90012345'), 'static HTML must mask ecard cardNo');
        if (process.platform !== 'win32') {
          const mode = fs.statSync(exported.file).mode & 0o777;
          assert.equal(mode, 0o600, 'static HTML export must be 0600 private');
        }

        const outside = sentinelFile(tmp, 'keep.txt', 'SAFE');
        const symHtml = path.join(tmp, 'sym.html');
        linkFixture(outside, symHtml);
        await assert.rejects(
          () => exportStaticDashboardHtml({ auth, eams, power, life, today }, symHtml, true),
          (e: unknown) => e instanceof AppError && e.kind === 'security'
        );
        assert.equal(fs.readFileSync(outside, 'utf8'), 'SAFE');

        // Ancestor symlink directory traversal must also be rejected
        const realDir = path.join(tmp, 'real-dir');
        fs.mkdirSync(realDir);
        const symDir = path.join(tmp, 'sym-dir');
        linkFixture(realDir, symDir, 'dir');
        await assert.rejects(
          () => exportStaticDashboardHtml({ auth, eams, power, life, today }, path.join(symDir, 'nested', 'out.html'), true),
          (e: unknown) => e instanceof AppError && e.kind === 'security'
        );
      } finally {
        await ui.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('isolates academic/power caches across account switches and validates exam/bus edge cases', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-sec-reg-'));
    try {
      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store });
      auth.setPrincipal('202600010001');
      store.saveAcademicCache({
        v: 1,
        principal: '202600010001',
        schedule: {
          semesterId: '523',
          semesterLabel: '2026-2027-1',
          syncedAt: Date.now(),
          courses: [
            {
              courseId: 'A1',
              courseName: '旧账号课程',
              teacher: '甲',
              room: 'A101',
              weeks: [1],
              weeksText: '1',
              slots: [{ dayOfWeek: 1, startSection: 1, endSection: 2 }],
            },
          ],
        },
      });
      const nowMs = Date.now();
      store.appendPowerSnapshot(
        { ts: nowMs - 5_000, date: '2026-12-01', roomName: 'OLD101', remainingEnergy: 50, remainingMoney: 25 },
        '202600010001'
      );
      store.appendPowerSnapshot(
        { ts: nowMs - 1_000, date: '2026-12-02', roomName: 'NEW202', remainingEnergy: 80, remainingMoney: 40 },
        '202600010001'
      );

      const sub = new SubsystemManager(auth);
      const power = new PowerService(auth, sub, store);
      // Picks most recently sampled room (NEW202) instead of oldest (OLD101)
      assert.equal(power.getHistory().roomName, 'NEW202');

      // Switching principal clears academic & power caches so Account B never sees Account A data
      auth.setPrincipal('202699990002');
      assert.equal(store.loadAcademicCache().schedule, undefined);
      assert.equal(power.getHistory().roomName, '');

      // Even if a stale cache from Account A is dropped on disk, TodayService ignores mismatched principal
      store.saveAcademicCache({
        v: 1,
        principal: '202600010001',
        schedule: {
          semesterId: '523',
          syncedAt: Date.now(),
          courses: [
            {
              courseId: 'A1',
              courseName: '泄漏测试课',
              teacher: '甲',
              room: 'A101',
              weeks: [16],
              weeksText: '16',
              slots: [{ dayOfWeek: 1, startSection: 1, endSection: 2 }],
            },
          ],
        },
      });
      const life = new CampusLifeService(auth, sub);
      const today = new TodayService(auth, power, life);
      const brief = await today.buildBrief({ offline: true, nowDate: new Date('2026-12-14T01:00:00Z') });
      assert.equal(brief.todayClasses.length, 0);
      assert.equal(brief.principal, '202699990002');

      // 7-column exam table does not duplicate address into seat, and invalid calendar dates are skipped
      const sevenColHtml = `<table>
        <thead><tr><th>课程序号</th><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考试地点</th><th>考试情况</th><th>备注</th></tr></thead>
        <tbody>
          <tr><td>C1</td><td>大学物理</td><td>2026-12-20</td><td>09:00-11:00</td><td>品学楼C101</td><td>正常</td><td>无</td></tr>
          <tr><td>C2</td><td>无效日期课</td><td>2026-02-30</td><td>09:00-11:00</td><td>品学楼C102</td><td>正常</td><td>无</td></tr>
        </tbody>
      </table>`;
      const parsedExams = parseEamsExams(sevenColHtml, 1);
      assert.equal(parsedExams.length, 2);
      assert.equal(parsedExams[0]?.address, '品学楼C101');
      assert.equal(parsedExams[0]?.seat, '');
      const icsBuilt = buildExamIcsEvents(parsedExams);
      assert.equal(icsBuilt.events.length, 1);
      assert.equal(icsBuilt.skippedUnparseable, 1);
      const localized = buildExamIcsEvents([{ ...parsedExams[0]!, timeRange: '09：00–11：00' }]);
      assert.equal(localized.events[0]?.endTime, '1100');

      // Same-day finished exam is excluded from upcomingExams when nowMinutes is past endTime
      const sameDayUpcoming = computeUpcomingExams(
        [
          {
            courseName: '上午已考完',
            examType: 1,
            examTypeName: '期末考试',
            date: '2026-12-20',
            timeRange: '09:00-11:00',
            address: 'C101',
            seat: '1',
            status: '正常',
          },
          {
            courseName: '下午待考',
            examType: 1,
            examTypeName: '期末考试',
            date: '2026-12-20',
            timeRange: '14:30-16:30',
            address: 'C102',
            seat: '2',
            status: '正常',
          },
        ],
        '2026-12-20',
        12 * 60
      );
      assert.equal(sameDayUpcoming.length, 1);
      assert.equal(sameDayUpcoming[0]?.courseName, '下午待考');

      // renderDashboardHtml rejects malformed nonce
      assert.throws(() => renderDashboardHtml({ nonce: 'bad"nonce' }));

      // sendJson does not corrupt JSON when book title contains "Cookie: ..."
      const mockFetch: FetchLike = async (urlStr) => {
        if (String(urlStr).includes('getGroupCode')) {
          return new Response(JSON.stringify({ success: true, data: { groupCode: '800310' } }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            data: {
              numFound: 1,
              searchResult: [
                {
                  recordId: '10001',
                  title: 'HTTP Cookie: Deep Dive Guide',
                  author: 'Author A',
                  publisher: 'Press',
                  publishYear: '2025',
                  isbn: '123',
                  chiClassNo: ['TP3'],
                  physicalCount: 1,
                },
              ],
            },
          }),
          { status: 200 }
        );
      };
      const auth2 = new UestcAuth({ store, httpConfig: { fetchImpl: mockFetch } });
      const sub2 = new SubsystemManager(auth2);
      const life2 = new CampusLifeService(auth2, sub2);
      const power2 = new PowerService(auth2, sub2, store);
      const eams2 = new EamsService(auth2, sub2);
      const today2 = new TodayService(auth2, power2, life2);
      const ui2 = await startUiServer({ auth: auth2, eams: eams2, power: power2, life: life2, today: today2 }, { port: 0 });
      try {
        const login2 = await rawHttpGet(ui2.port, `/?token=${ui2.token}`, { Host: `127.0.0.1:${ui2.port}` });
        const cookie2 = String(login2.headers['set-cookie']?.[0] ?? '').split(';')[0]!;
        const searchRes = await rawHttpGet(ui2.port, '/api/lib/search?q=cookie', {
          Host: `127.0.0.1:${ui2.port}`,
          Cookie: cookie2,
        });
        assert.equal(searchRes.status, 200);
        const parsed = JSON.parse(searchRes.body) as { ok: boolean; data: { count: number } };
        assert.equal(parsed.ok, true);
        assert.equal(parsed.data.count, 1);
      } finally {
        await ui2.close();
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

it('isolates encrypted drafts by verified account, rejects stale tabs and signed-out reads', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-login-ui-'));
  const store = new ConfigStore(dir);
  const auth = new UestcAuth({ store, httpConfig: { fetchImpl: async () => { throw Error('offline'); } } });
  const sub = new SubsystemManager(auth);
  const life = new CampusLifeService(auth, sub);
  const power = new PowerService(auth, sub, store);
  const server = await startUiServer({ auth, life, power, today: new TodayService(auth, power, life),
    eams: new EamsService(auth, sub) }, { port: 0 });
  try {
    const launch = await rawHttpGet(server.port, server.launchUrl.slice(server.baseUrl.length));
    const Cookie = launch.headers['set-cookie']![0]!.split(';')[0]!;
    const headers = { Cookie, Origin: server.baseUrl, 'X-Uestc-Ui': '1' };

    const call = async (op: string, key = '', body?: unknown) => {
      const r = await fetch(server.baseUrl+'/api/selection?op='+op, {
        headers: {...headers, 'X-Selection-Owner': key},
        ...(body === undefined ? {} : {method:'POST',body:JSON.stringify(body)}),
      });
      return await r.json() as {ok:boolean;data:{owner:string;draft:unknown}};
    };
    assert.equal((await call('open')).ok,false);
    auth.setPrincipal('student-a');
    auth.cookies.setManual({name:'CASTGC',value:'example',domain:'idas.uestc.edu.cn',hostOnly:true,path:'/',secure:true,httpOnly:true});
    assert.equal((await call('open')).ok,false);
    const original = auth.http.clone;
    auth.http.clone = (() => ({get:async()=>({status:200,url:auth.personCenterUrl})})) as unknown as typeof original;
    const first = (await call('open')).data;
    assert.equal(first.draft,null);
    const draft = {courses:[{id:'Y.10',name:'private-example',teacher:'',platform:'A',slots:[],credits:3}]};
    assert.equal((await call('save',first.owner,draft)).ok,true);
    assert.deepEqual((await call('open')).data.draft,draft);
    const file = fs.readdirSync(dir).find(n=>n.startsWith('selection-'))!;
    assert.ok(!fs.readFileSync(path.join(dir,file),'utf8').includes('private-example'));
    auth.setPrincipal('student-b');
    assert.equal((await call('save',first.owner,draft)).ok,false);
    assert.equal((await call('check',first.owner)).ok,false);
    const second=(await call('open')).data;
    assert.equal(second.draft,null);
    assert.notEqual(second.owner,first.owner);
    auth.setPrincipal('student-a');
    assert.deepEqual((await call('open')).data.draft,draft);
    auth.http.clone=original;
    assert.equal((await call('open')).ok,false);
  } finally {
    await server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

it('offline planner isolates drafts without network', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-login-ui-'));
  const store = new ConfigStore(dir);
  let network = 0;
  const auth = new UestcAuth({ store, httpConfig: { fetchImpl: async () => { network++;throw Error('offline'); } } });
  const sub = new SubsystemManager(auth);
  const life = new CampusLifeService(auth, sub);
  const power = new PowerService(auth, sub, store);
  const server = await startUiServer({ auth, life, power, today: new TodayService(auth, power, life),
    eams: new EamsService(auth, sub) }, { port: 0, mode: 'offline' });
  try {
    const launch = await rawHttpGet(server.port, server.launchUrl.slice(server.baseUrl.length));
    const Cookie = launch.headers['set-cookie']![0]!.split(';')[0]!;
    const headers = { Cookie, Origin: server.baseUrl, 'X-Uestc-Ui': '1' };

    const call = async (action:string,name:string,passphrase:string,draft?:unknown) => {
      const r=await fetch(server.baseUrl+'/api/local-planner',{method:'POST',headers,
        body:JSON.stringify({action,name,passphrase,draft})});
      return await r.json() as {ok:boolean;data?:{draft:unknown}};
    };
    const password='unit-test-offline';
    const draft={courses:[{id:'X.02',name:'locally-private',teacher:'',credits:1,platform:'B',slots:[]}]};
    assert.equal((await call('create','one',password)).ok,true);
    assert.equal((await call('save','one',password,draft)).ok,true);
    assert.equal((await call('open','one','wrong-password')).ok,false);
    assert.equal((await call('save','one','wrong-password',null)).ok,false);
    assert.equal((await call('create','one','other-password')).ok,false);
    assert.equal((await call('create','two',password)).data?.draft,null);
    assert.equal((await call('open','two',password)).data?.draft,null);
    assert.deepEqual((await call('open','one',password)).data?.draft,draft);
    const disk=fs.readdirSync(dir).filter(n=>n.startsWith('local-plan-')).map(n=>fs.readFileSync(path.join(dir,n),'utf8')).join('');
    assert.ok(disk && !disk.includes(password) && !disk.includes('locally-private'));
    assert.equal((await call('save','one',password,null)).ok,true);
    assert.equal((await call('open','one',password)).data?.draft,null);
    await fetch(server.baseUrl+'/api/dashboard',{headers});
    assert.equal(network,0);
  } finally {
    await server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
