import assert from 'node:assert/strict';
import test from 'node:test';
import { CookieJar } from '../src/core/cookies.js';
import { AppError } from '../src/core/errors.js';
import { SafeHttpClient } from '../src/core/http.js';
import {
  getCampusNewsDetail,
  getCampusNewsLectures,
  getGradSchoolNoticeDetail,
  getGradSchoolNotices,
} from '../src/modules/public-feeds.js';

function createPublicHttp(routes: Record<string, { status?: number; body: string }>) {
  return new SafeHttpClient({
    cookies: new CookieJar(),
    allowLoopbackForTest: true,
    fetchImpl: async (input) => {
      const url = String(input);
      const hit = routes[url];
      if (!hit) return new Response('Not Found', { status: 404 });
      return new Response(hit.body, { status: hit.status ?? 200 });
    },
  });
}

test('getGradSchoolNotices and getGradSchoolNoticeDetail parse list and detail cleanly', async () => {
  const http = createPublicHttp({
    'https://gr.uestc.edu.cn/tongzhi/133': {
      body: `<div class="topic_item"><div class="cf topic_item_c"><div class="title"><a href="/tongzhi/133/15096">重要评选通知</a></div><div class="time">2026年12月15日</div></div></div>`,
    },
    'https://gr.uestc.edu.cn/tongzhi/119': {
      body: `<div class="topic_item"><div class="cf topic_item_c"><div class="title"><a href="/tongzhi/119/15111">研究生评教通知</a></div><div class="time">2026年12月16日</div></div></div>`,
    },
    'https://gr.uestc.edu.cn/tongzhi/130': {
      status: 503,
      body: 'unavailable',
    },
    'https://gr.uestc.edu.cn/tongzhi/119/15111': {
      body: `<div class="topic_detail"><div class="info">发布于：2026-12-16 09:44:58</div><div class="topic_detail_content"><p>请各位同学按时完成评教。</p></div></div>`,
    },
    'https://gr.uestc.edu.cn/tongzhi/119/99999': {
      body: `<div>页面结构已改版</div>`,
    },
  });

  const list = await getGradSchoolNotices(http);
  assert.equal(list.notices.length, 2);
  assert.equal(list.unavailable.length, 1);
  assert.equal(list.notices[0]?.id, 'gr:133:15096');
  assert.equal(list.notices[1]?.publishTime, '2026-12-16');

  const detail = await getGradSchoolNoticeDetail(http, 'gr:119:15111');
  assert.equal(detail.publishTime, '2026-12-16');
  assert.ok(detail.parts.some((p) => p.text?.includes('按时完成评教')));

  await assert.rejects(() => getGradSchoolNoticeDetail(http, 'gr:119:99999'), (err: unknown) => err instanceof AppError && err.kind === 'schema_changed');
  await assert.rejects(() => getGradSchoolNoticeDetail(http, 'gr:../../etc/passwd'), (err: unknown) => err instanceof AppError && err.kind === 'input');
});

test('getCampusNewsLectures and getCampusNewsDetail skip short tag links and enforce origin', async () => {
  const http = createPublicHttp({
    'https://news.uestc.edu.cn/xxgg/gg.htm': {
      body: `<a href="../info/1017/45820.htm">校历放假安排通知</a> <span>2026-12-10</span><a href="https://evil.example/info/1017/999.htm">钓鱼链接</a>`,
    },
    'https://news.uestc.edu.cn/kyxs.htm': {
      body: `<a href="info/1016/46455.htm">文　化</a><a href="info/1016/46455.htm">成电讲坛：人工智能前沿报告</a><span>2026-12-16</span>`,
    },
    'https://news.uestc.edu.cn/info/1016/46455.htm': {
      body: `<div>2026年12月16日</div><div id="vsb_content"><p>欢迎全校师生参加。</p></div>`,
    },
  });

  const list = await getCampusNewsLectures(http);
  assert.equal(list.notices.length, 2);
  assert.equal(list.notices[1]?.title, '成电讲坛：人工智能前沿报告');

  const detail = await getCampusNewsDetail(http, 'news:1016:46455');
  assert.equal(detail.publishTime, '2026-12-16');
  assert.ok(detail.parts.some((p) => p.text?.includes('欢迎全校师生参加')));
});
