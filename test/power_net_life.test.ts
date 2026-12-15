import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { ConfigStore, type PowerSnapshot } from '../src/core/config.js';
import { AppError } from '../src/core/errors.js';
import { SafeHttpClient, type FetchLike } from '../src/core/http.js';
import { CampusLifeService } from '../src/modules/life.js';
import { CampusNetService, parseSrunJsonp, resolveSrunProfile } from '../src/modules/net.js';
import { calculatePowerTrend, PowerService } from '../src/modules/power.js';

describe('modules/power + modules/net + modules/life', () => {
  it('PowerService queries portal directly, supports SSRF-validated cookie-free gateway retry, and blocks malicious retry URL', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-pwr-test-'));
    try {
      let scenario: 'direct' | 'gateway' | 'ssrf' = 'direct';
      let gatewaySawCookie: string | null = null;

      const mockFetch: FetchLike = async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);

        if (url.includes('actionCasLogin')) {
          return new Response('ok', { status: 200 });
        }
        if (url.includes('/site/user_info')) {
          return new Response(JSON.stringify({ e: 0, d: { user_name: '测试同学' } }), { status: 200 });
        }
        if (url.includes('/site/bedroom')) {
          if (scenario === 'direct') {
            return new Response(
              JSON.stringify({
                e: 0,
                d: {
                  roomName: '清水河本科15栋302',
                  roomId: 'R15302',
                  sydl: '45.50',
                  syje: '24.57',
                  msg: '正常',
                },
              }),
              { status: 200 }
            );
          }
          if (scenario === 'gateway') {
            return new Response(
              JSON.stringify({
                e: 1,
                m: 'forward',
                d: '失败{"url":"http://222.197.164.98:7000/zxapi/services/query/findeletric?sign=S1&data=D1"}',
              }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              e: 1,
              m: 'evil',
              d: '失败{"url":"http://169.254.169.254/latest/meta-data/?sign=S1&data=D1"}',
            }),
            { status: 200 }
          );
        }
        if (url.startsWith('http://222.197.164.98:7000/zxapi/services/query/findeletric')) {
          gatewaySawCookie = headers.get('cookie');
          return new Response(
            JSON.stringify({
              roomName: '清水河本科15栋302',
              sydl: '8.20',
              syje: '4.43',
              msg: '网关直查成功',
            }),
            { status: 200 }
          );
        }
        return new Response('not found', { status: 404 });
      };

      const store = new ConfigStore(tmp);
      const auth = new UestcAuth({ store, httpConfig: { fetchImpl: mockFetch } });
      auth.cookies.setManual({
        name: 'CASTGC',
        value: 'TGT-must-not-leak-to-gateway',
        domain: 'online.uestc.edu.cn',
        hostOnly: true,
        path: '/',
        secure: false,
        httpOnly: true,
      });
      const sub = new SubsystemManager(auth);
      const power = new PowerService(auth, sub, store);

      // 1) Direct portal response
      const r1 = await power.query();
      assert.equal(r1.source, 'portal');
      assert.equal(r1.remainingEnergyKwh, 45.5);
      assert.equal(r1.lowEnergyWarning, false);

      // 2) Gateway retry -> verifies ZERO cookies sent to gateway + lowEnergyWarning
      scenario = 'gateway';
      const r2 = await power.query();
      assert.equal(r2.source, 'gateway_retry');
      assert.equal(r2.remainingEnergyKwh, 8.2);
      assert.equal(r2.lowEnergyWarning, true);
      assert.equal(gatewaySawCookie, null, 'campus cookies MUST NEVER be sent to power gateway');

      // History was recorded; prototype keys like "toString" / "__proto__" do not crash
      const hist = power.getHistory();
      assert.equal(hist.snapshots.length, 2);
      assert.equal(power.getHistory('toString').total, 0);
      assert.equal(power.getTrend('__proto__').sampleCount, 0);

      // 3) Malicious SSRF retry URL blocked with security error
      scenario = 'ssrf';
      await assert.rejects(
        () => power.query(),
        (e: unknown) => e instanceof AppError && e.kind === 'security'
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('calculatePowerTrend skips recharge spikes and estimates remaining days accurately', () => {
    const snapshots: PowerSnapshot[] = [
      { ts: Date.parse('2026-03-01T12:00:00Z'), date: '2026-03-01', roomName: '15-302', remainingEnergy: 50, remainingMoney: 27 },
      { ts: Date.parse('2026-03-02T12:00:00Z'), date: '2026-03-02', roomName: '15-302', remainingEnergy: 45, remainingMoney: 24.3 },
      // Recharge +100 kWh on 03-03 -> must be skipped from consumption average
      { ts: Date.parse('2026-03-03T12:00:00Z'), date: '2026-03-03', roomName: '15-302', remainingEnergy: 140, remainingMoney: 75.6 },
      { ts: Date.parse('2026-03-04T12:00:00Z'), date: '2026-03-04', roomName: '15-302', remainingEnergy: 135, remainingMoney: 72.9 },
    ];
    const trend = calculatePowerTrend('15-302', snapshots, 30);
    assert.equal(trend.dayCount, 4);
    assert.equal(trend.rechargeDaysSkipped, 1);
    assert.equal(trend.totalConsumedEnergyKwh, 10);
    assert.equal(trend.avgDailyEnergyKwh, 5);
    assert.equal(trend.estimatedDaysRemaining, 27);
  });

  it('CampusNetService handles 7 profiles, strict JSONP, dry-run, and mock login/status/logout', async () => {
    assert.equal(resolveSrunProfile('qsh-edu').acid, '1');
    assert.equal(resolveSrunProfile('sh-cmcc').domain, '@cmccgx');
    assert.throws(
      () => resolveSrunProfile('invalid-type'),
      (e: unknown) => e instanceof AppError && e.kind === 'input'
    );

    assert.deepEqual(parseSrunJsonp('cb({"error":"ok","v":1})', 'cb'), { error: 'ok', v: 1 });
    assert.throws(
      () => parseSrunJsonp('alert(1)', 'cb'),
      (e: unknown) => e instanceof AppError && e.kind === 'schema_changed'
    );

    let netCalls = 0;
    const mockFetch: FetchLike = async (input) => {
      netCalls++;
      const url = String(input);
      if (url.includes('/cgi-bin/rad_user_info')) {
        return new Response('uestccli({"error":"ok","user_name":"20230001@dx-uestc","online_ip":"10.253.1.9","sum_bytes":1024})', { status: 200 });
      }
      if (url.includes('/cgi-bin/get_challenge')) {
        return new Response('uestccli({"error":"ok","challenge":"chal_token_123","client_ip":"10.253.1.9"})', { status: 200 });
      }
      if (url.includes('/cgi-bin/srun_portal')) {
        return new Response('uestccli({"error":"ok","suc_msg":"login_ok"})', { status: 200 });
      }
      return new Response('not found', { status: 404 });
    };

    const http = new SafeHttpClient({ fetchImpl: mockFetch });
    const net = new CampusNetService(http);

    // Dry-run makes zero network calls
    const dry = await net.login({ username: '20230001', password: 'pw', type: 'qsh-edu', dryRun: true });
    assert.equal(dry.dryRun, true);
    assert.equal(netCalls, 0);

    const st = await net.status({ type: 'qsh-edu' });
    assert.equal(st.online, true);
    assert.equal(st.clientIp, '10.253.1.9');

    const loginRes = await net.login({ username: '20230001', password: 'pw', type: 'qsh-edu' });
    assert.equal(loginRes.dryRun, false);
    assert.equal(loginRes.usernameWithDomain, '20230001@dx-uestc');

    const logoutRes = await net.logout({ username: '20230001', type: 'qsh-edu' });
    assert.equal(logoutRes.dryRun, false);

    // Malicious --server injection attempting arbitrary port/path SSRF must be blocked
    await assert.rejects(
      () => net.status({ type: 'qsh-edu', server: '10.0.0.1:8080/internal/api#' }),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
    await assert.rejects(
      () => net.login({ username: '20230001', password: 'pw', type: 'qsh-edu', server: '192.168.1.5/evil#' }),
      (e: unknown) => e instanceof AppError && e.kind === 'security'
    );
  });

  it('loads the matching portal notice and keeps paragraphs, safe links and attachments as text parts', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-notice-'));
    try {
      let requests = 0;
      const content = '<p>通知&amp;说明</p><p>请<a href="https://www.uestc.edu.cn/info?a=1&amp;b=2">查看详情</a></p>' +
        '<script>ignored()</script><a href="javascript:void(0)">普通文字</a><br>' +
        '<img src="https://other.example/image.jpg" alt="示意图">' + '长'.repeat(2200);
      const mockFetch: FetchLike = async input => {
        requests++;
        const url = new URL(String(input));
        if (url.pathname.endsWith('/user_info')) return Response.json({ e: 0, d: {} });
        if (!url.pathname.endsWith('/school_notice/detail')) return new Response('ok');
        const id = url.searchParams.get('id');
        const files = JSON.stringify([{name:'附件',url:'/notice/file.pdf'}, {name:'ignore',url:'https://other.example/'}]);
        return Response.json({
          e: 0,
          d: {
            id: id === '2' ? 99 : Number(id),
            title: '学校通知',
            content: id === '3' ? '' : content,
            files: id === '3' ? '[]' : files,
          },
        });
      };
      const auth = new UestcAuth({ store: new ConfigStore(tmp), httpConfig: { fetchImpl: mockFetch } });
      const life = new CampusLifeService(auth, new SubsystemManager(auth));
      await assert.rejects(life.getPortalNoticeDetail('1&other=2'), /无效的通知编号/);
      assert.equal(requests, 0);
      const detail = await life.getPortalNoticeDetail('1');
      assert.equal(detail.id, '1');
      assert.equal(detail.parts.map(p => p.text).join(''),
        '通知&说明\n请查看详情\n普通文字\n示意图' + '长'.repeat(2200) + '\n附件');
      assert.deepEqual(detail.parts.filter(p => p.href), [
        { text: '查看详情', href: 'https://www.uestc.edu.cn/info?a=1&b=2' },
        { text: '附件', href: 'https://online.uestc.edu.cn/notice/file.pdf' },
      ]);
      await assert.rejects(life.getPortalNoticeDetail('2'), /不存在或已下架/);
      await assert.rejects(life.getPortalNoticeDetail('3'), /暂无可展示的正文/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('CampusLifeService enforces --confirm gate on ecard loss, supports portal ecard/notices/loans, OPAC search, and calendar/bus/webvpn', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-life-test-'));
    try {
      let fetchCount = 0;
      const mockFetch: FetchLike = async (input) => {
        fetchCount++;
        const url = String(input);
        if (url.includes('actionCasLogin')) return new Response('ok', { status: 200 });
        if (url.includes('/site/user_info')) {
          return new Response(JSON.stringify({ e: 0, d: { account: '2026310208026', user_name: '测试同学' } }), { status: 200 });
        }
        if (url.includes('/site/get_ykt')) {
          return new Response(
            JSON.stringify({ e: 0, d: { YHZH: '2026310208026', KH: '906273', KYE: 17.7, KYXQ: '20300710', KZTDM: '1' } }),
            { status: 200 }
          );
        }
        if (url.includes('/site/school_notice/lists')) {
          return new Response(
            JSON.stringify({ e: 0, d: { total: 1, list: [{ id: 85, title: '校内通知测试', publish_time: '2026-12-07 10:00:00', is_top: 1 }] } }),
            { status: 200 }
          );
        }
        if (url.includes('/site/get_book_num')) {
          return new Response(JSON.stringify({ e: 0, d: { count: 2 }, m: '操作成功' }), { status: 200 });
        }
        if (url.includes('/find/homePage/getGroupCode')) {
          return new Response(JSON.stringify({ success: true, data: { groupCode: '800310' } }), { status: 200 });
        }
        if (url.includes('/find/unify/search')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                numFound: 100,
                searchResult: [
                  {
                    recordId: 718389,
                    title: '信号与系统',
                    author: '于庆',
                    publisher: '中国纺织出版社',
                    publishYear: '2019',
                    isbn: '978-7-5180-5762-7',
                    chiClassNo: ['TN911.6'],
                    physicalCount: 3,
                  },
                ],
              },
            }),
            { status: 200 }
          );
        }
        return new Response('ok', { status: 200 });
      };
      const auth = new UestcAuth({ store: new ConfigStore(tmp), httpConfig: { fetchImpl: mockFetch } });
      const sub = new SubsystemManager(auth);
      const life = new CampusLifeService(auth, sub);

      // Ecard loss without --confirm MUST NOT make any HTTP request
      const preview = await life.reportEcardLoss({ confirm: false });
      assert.equal(preview.dryRun, true);
      assert.equal(fetchCount, 0);

      // Portal-backed ecard info works without legacy ecard portal and backfills principal
      const ecard = await life.getEcardInfo();
      assert.equal(ecard.source, 'portal');
      assert.equal(ecard.balanceCny, 17.7);
      assert.equal(ecard.statusText, '正常');
      assert.equal(auth.getPrincipal(), '2026310208026');

      // Portal notices and library loan count
      const notices = await life.getPortalNotices(5);
      assert.equal(notices.count, 1);
      assert.equal(notices.notices[0]?.title, '校内通知测试');
      const loans = await life.getLibraryLoans();
      assert.equal(loans.currentLoanCount, 2);

      // OPAC JSON library search
      const books = await life.searchLibrary('信号与系统', 5);
      assert.equal(books.total, 100);
      assert.equal(books.count, 1);
      assert.equal(books.results[0]?.title, '信号与系统');
      assert.equal(books.results[0]?.physicalCount, 3);

      // Calendar + ICS export
      const icsOut = path.join(tmp, 'cal.ics');
      const cal = life.getCalendar({ icsPath: icsOut });
      assert.ok(cal.terms.length >= 2);
      assert.ok(cal.ics && fs.existsSync(cal.ics.file));

      // Bus schedule filter
      const bus = life.getBusSchedule('sh-qsh');
      assert.ok(bus.routes.length >= 1);

      // WebVPN URL conversion
      const vpn = life.buildWebVpnProxyUrl('https://eams.uestc.edu.cn/eams/home.action');
      assert.ok(vpn.webvpnUrl.startsWith('https://webvpn.uestc.edu.cn/https/'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
