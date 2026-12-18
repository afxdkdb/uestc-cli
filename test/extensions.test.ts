import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { UestcAuth } from '../src/auth/idas.js';
import { SubsystemManager } from '../src/auth/subsystem.js';
import { ConfigStore } from '../src/core/config.js';
import {
  EamsService,
  parseEamsElectLogs,
  parseEamsEvaluation,
  parseEamsPayment,
  parseEamsPlanCompletion,
  parseEamsRestudyApplies,
  parseEamsTextbooks,
} from '../src/modules/eams.js';
import { CampusLifeService } from '../src/modules/life.js';
import { PowerService } from '../src/modules/power.js';
import { TodayService } from '../src/modules/today.js';
import { startUiServer } from '../src/ui/server.js';

test('EAMS plan completion, evaluation, textbook parsers & public course search', async () => {
  const planHtml = `
    <table>
      <tr><td>学号:</td><td>2026000000001</td><td>姓名:</td><td>测试同学</td></tr>
      <tr><td>要求学分/实修学分:</td><td>153.5 / 42</td><td>GPA:</td><td>3.65</td></tr>
      <tr><td>美育课程审核结果:</td><td>通过</td><td>审核结果:</td><td>未通过</td></tr>
    </table>
    <table>
      <tr><td>课程</td><td>代码</td><td>名称</td><td>学分</td><td>完成学分</td><td>成绩</td><td>通过否</td><td>备注</td></tr>
      <tr><td>一 通识教育课</td><td>41</td><td>12</td><td></td><td>缺29分</td><td></td></tr>
      <tr><td>1</td><td>M1001</td><td>高等数学</td><td>5</td><td>5</td><td>90</td><td>是</td><td></td></tr>
    </table>`;
  const plan = parseEamsPlanCompletion(planHtml);
  assert.equal(plan.summary.requiredCredits, 153.5);
  assert.equal(plan.summary.earnedCredits, 42);
  assert.equal(plan.groups.length, 1);
  assert.equal(plan.courses.length, 1);
  assert.equal(plan.courses[0]?.name, '高等数学');

  const evalClosed = parseEamsEvaluation('<div>未找到评教配置，请联系管理员</div>', '543');
  assert.equal(evalClosed.open, false);

  const evalOpen = parseEamsEvaluation(
    '<table><thead><tr><th>课程名称</th><th>教师</th><th>状态</th></tr></thead><tbody><tr><td>操作系统</td><td>李老师</td><td>未评教</td></tr></tbody></table>',
    '543'
  );
  assert.equal(evalOpen.open, true);
  assert.equal(evalOpen.pendingCount, 1);

  const tb = parseEamsTextbooks(
    '<div>当前未开放教材选购</div><table><thead><tr><th>课程序号</th><th>课程名称</th><th>教材名称</th><th>教材作者</th><th>教材出版社</th><th>是否订购</th><th>订购时间</th></tr></thead><tbody><tr><td>01</td><td>数据结构</td><td>算法导论</td><td>CLRS</td><td>机械工业</td><td>是</td><td>2026-09-01</td></tr></tbody></table>'
  );
  assert.equal(tb.open, false);
  assert.equal(tb.items.length, 1);
  assert.equal(tb.items[0]?.title, '算法导论');

  const electLogs = parseEamsElectLogs(
    '<table><thead><tr><th>课程序号</th><th>课程名称</th><th>选课轮次</th><th>操作类别</th><th>操作者账号</th><th>Operator IP</th><th>选课方式</th><th>修读类别</th><th>选课时间</th></tr></thead><tbody><tr><td>A001</td><td>经典赏析</td><td>4</td><td>选课</td><td>2026000000001</td><td>198.51.100.1</td><td>自选</td><td>正常</td><td>2026-09-04 12:30</td></tr></tbody></table>'
  );
  assert.equal(electLogs.length, 1);
  assert.equal(electLogs[0]?.courseName, '经典赏析');
  assert.equal(JSON.stringify(electLogs).includes('198.51.100.1'), false);

  const restudy = parseEamsRestudyApplies(
    '<table><thead><tr><th>学年学期</th><th>课程代码</th><th>课程名称</th><th>申请时间</th><th>状态</th></tr></thead><tbody><tr><td>2026-2027-1</td><td>C101</td><td>线性代数</td><td>2026-09-10</td><td>已通过</td></tr></tbody></table>'
  );
  assert.equal(restudy.length, 1);
  assert.equal(restudy[0]?.status, '已通过');

  const pay = parseEamsPayment(
    '<table><thead><tr><th>欠费金额</th><th>贷款/资助金额</th><th>合计金额</th><th>银行卡号</th></tr></thead><tbody><tr><td>0</td><td>0</td><td>0</td><td>622200001234</td></tr></tbody></table>'
  );
  assert.equal(pay.hasArrears, false);
  assert.equal(JSON.stringify(pay).includes('622200001234'), false);
  assert.throws(() => parseEamsPayment('<div>空白页</div>'), /schema_changed|未能解析/);
});

test('CampusLifeService new portal endpoints & UI demo/public routes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uestc-ext-test-'));
  const store = new ConfigStore(tmpDir);
  const auth = new UestcAuth({
    store,
    httpConfig: {
      allowLoopbackForTest: true,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/site/schedule/get_schedule_term')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: [{ year: '2026-2027', term: 1, startday: '2026-08-31', countweek: 20 }],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/site/get_officeflow_inst')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: { total: 1, data: [{ id: 77, third_app_name: '体测免测申请', department_name: '体育部', inst_status: 1, node_name: '已归档' }] },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/site/media-7days-rewen-list')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: { total: 1, list: [{ id: 10, name: '成电微生活', title: '校园春季活动合集', url: 'https://www.uestc.edu.cn/', readnum_newest: 1234 }] },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/site/app_all_lists')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: [
                { id: 1, name: '成绩单自助打印', pc_url: 'https://online.uestc.edu.cn/', click: 500, tishi_content: '校内直连' },
                {
                  id: 2, name: '教务系统（移动端）', mobile_url: 'https://eams.uestc.edu.cn/eams/?ticket=removed',
                  tishi_content: '<p>请使用手机浏览器</p><img src="http://example.org/image.png" style="' +
                    'x'.repeat(240) + '"><script>ignored()</script><p>访问</p>',
                },
                { id: 3, name: '学生邮箱', pc_url: 'http://mail.std.uestc.edu.cn/?id=removed' },
                { id: 4, name: '校园VPN系统', tishi_content: '&lt;p&gt;登录&amp;使用&lt;/p&gt;&lt;img src="icon"&gt;' },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/site/schedule/get_schedule_calendar')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: [{ date: '2026-12-19', short_desc: '周末', long_desc: '休息', is_holiday: 1, color: '#E53935' }],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/site/Resource/getList')) {
          return new Response(
            JSON.stringify({
              e: 0,
              d: [
                { id: 1, name: '正版软件', url: 'https://soft.uestc.cn/index.jsp?gid_=secret_token' },
                { id: 2, name: '校园图库', url: 'http://www.photo.uestc.edu.cn/home?ticket=remove#x' },
                { id: 3, name: '校园图库', url: 'http://www.photo.uestc.edu.cn.example.org/home' },
                { id: 4, name: '其他', url: 'https://user@example.org/path' },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ e: 0, d: {} }), { status: 200 });
      },
    },
  });
  auth.markSubsystemReady('online');
  const subs = new SubsystemManager(auth);
  const life = new CampusLifeService(auth, subs, 'https://online.uestc.edu.cn');
  const eams = new EamsService(auth, subs);
  const power = new PowerService(auth, subs, store);
  const today = new TodayService(auth, power, life);

  try {
    const terms = await life.syncCalendarTerms('2026-2027');
    assert.equal(terms.count, 1);
    assert.equal(terms.terms[0]?.startDate, '2026-08-31');

    const flows = await life.getPortalWorkflows(5, 1);
    assert.equal(flows.items[0]?.appName, '体测免测申请');

    const hot = await life.getCampusHotArticles(5);
    assert.equal(hot.items[0]?.readCount, 1234);

    const apps = await life.searchPortalApps('成绩单', 5);
    assert.equal(apps.matched, 1);
    const mobile = (await life.searchPortalApps('手机浏览器')).items[0];
    assert.equal(mobile?.mobileUrl, 'https://eams.uestc.edu.cn/eams/');
    assert.equal(mobile?.tip, '请使用手机浏览器 访问');
    assert.equal((await life.searchPortalApps('image.png')).matched, 0);
    assert.equal((await life.searchPortalApps('学生邮箱')).items[0]?.pcUrl, 'https://edu.icoremail.net/');
    assert.equal((await life.searchPortalApps('VPN')).items[0]?.tip, '登录&使用');

    const calAnn = await life.getCalendarAnnotations('2026-12-01', '2026-12-31');
    assert.equal(calAnn.count, 1);
    assert.equal(calAnn.items[0]?.isHoliday, true);

    const resList = await life.getCampusResources(10, 1);
    assert.equal(resList.count, 4);
    assert.equal(resList.items[1]?.url, 'https://www.photo.uestc.edu.cn/home');
    assert.equal(resList.items[2]?.url, 'http://www.photo.uestc.edu.cn.example.org/home');
    assert.equal(resList.items[3]?.url, undefined);
    assert.equal(resList.items[0]?.url, 'https://soft.uestc.cn/index.jsp');

    const ui = await startUiServer({ auth, eams, power, life, today }, { port: 0, mode: 'demo' });
    try {
      const boot = await fetch(ui.launchUrl, { redirect: 'manual' });
      const cookie = boot.headers.get('set-cookie')?.split(';')[0] ?? '';
      assert.ok(cookie.includes('uestc_ui_token='), 'launchUrl should set session cookie');
      for (const p of ['/api/campus/mooc-courses', '/api/campus/mooc-todos', '/api/campus/plan', '/api/campus/courses', '/api/campus/flows', '/api/campus/grad-notices', '/api/campus/lectures', '/api/campus/lib-seats', '/api/campus/lib-rooms', '/api/campus/elect-log', '/api/campus/restudy', '/api/campus/payment', '/api/campus/calendar-holidays', '/api/campus/resources']) {
        const res = await fetch(`${ui.baseUrl}${p}`, {
          headers: { cookie },
        });
        assert.equal(res.status, 200, `demo route ${p} should return 200`);
      }
    } finally {
      await ui.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
