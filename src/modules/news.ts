import { AppError } from '../core/errors.js';
import type { SafeHttpClient } from '../core/http.js';
import { stripHtmlTags } from '../core/html.js';
import { readPage, readSection, type JwcNotice } from './jwc.js';
import { noticeParts } from './notice.js';

const xgb = 'https://xgb.uestc.edu.cn';
export async function studentNotice(http: SafeHttpClient, id: string) {
  if (!/^xgb:[0-9a-f]{32}$/.test(id)) throw new AppError('input', '学工部公告编号无效');
  const url = xgb + '/notice/detail/' + id.slice(4);
  const page = await readPage(http, url);
  const content = /<div class="detail-content">([\s\S]*?)<\/div>/i.exec(page)?.[1];
  if (!content) throw new AppError('service', '请打开学工部原文查看');
  const publishTime = /<div class="info">[\s\S]*?(\d{4}-\d\d-\d\d)/.exec(page)?.[1] ?? '';
  return { id, publishTime, parts: noticeParts(content, undefined, url) };
}

async function students(http: SafeHttpClient) {
  const html = await readPage(http, xgb + '/');
  const anchors = [...html.matchAll(/<a [^>]*href="(\/notice\/detail\/([a-f0-9]{32}))"[^>]*>([\s\S]*?)<\/a>/gi)];
  if (!anchors.length) throw new AppError('service', '学工部暂时没有可读取的公告');
  return Promise.all(
    anchors.slice(0, 5).map(async (m) => {
      const id = 'xgb:' + m[2];
      const meta = await studentNotice(http, id).catch(() => null);
      const row: JwcNotice = {
        id,
        title: stripHtmlTags(m[3]!).trim().slice(0, 240),
        source: '学工部',
        isTop: false,
        originalUrl: xgb + m[1],
        publishTime: meta?.publishTime ?? '',
      };
      return row;
    })
  );
}

export async function extraNotices(http: SafeHttpClient) {
  const results = await Promise.allSettled([
    students(http),
    readSection(http, { source: '学科竞赛', path: '/sjjx/cxjy/xkjs.htm' }),
    readSection(http, { source: '大创', path: '/tzgg/xsswgg/sjjx_dwhzjl_gg.htm' }),
  ]);
  const notices: JwcNotice[] = [];
  const unavailable: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'rejected') unavailable.push(['学工部', '学科竞赛', '大创'][i]!);
    else
      for (const item of r.value) {
        if (item.source !== '大创' || /大创|创新创业训练|创新训练|创新计划/.test(item.title)) notices.push(item);
        else if (/竞赛|大赛/.test(item.title)) notices.push({ ...item, source: '学科竞赛' });
      }
  });
  return { notices, unavailable };
}
