import { CookieJar } from '../core/cookies.js';
import { AppError } from '../core/errors.js';
import { extractElementById, parseAttributes, stripHtmlTags } from '../core/html.js';
import type { SafeHttpClient } from '../core/http.js';
import { sanitizeExternalText } from '../core/redact.js';
import type { PortalNoticeItem } from './life.js';
import { noticeParts } from './notice.js';

const origin = 'https://www.jwc.uestc.edu.cn';
const sections = [
  { source: '学生事务公告', path: '/tzgg/xsswgg.htm' },
  { source: '教师事务公告', path: '/tzgg/jsswgg.htm' },
] as const;

export interface JwcNotice extends PortalNoticeItem {
  source: typeof sections[number]['source'] | '学科竞赛' | '大创' | '学工部';
  originalUrl: string;
}

// Public pages must neither receive campus credentials nor change the user's session.
export async function readPage(http: SafeHttpClient, url: string) {
  const client = http.clone({ cookies: new CookieJar(), useWebVpn: false, timeoutMs: 4500 });
  const response = await client.get(url, { followRedirects: false, maxBodyBytes: 2 * 1024 * 1024 });
  if (response.status !== 200) throw new AppError('service', '教务处网站暂时无法访问');
  return response.body;
}

export async function readSection(http: SafeHttpClient, { source, path }: { source: JwcNotice['source']; path: string }) {
  const page = origin + path;
  const html = await readPage(http, page);
  const notices: JwcNotice[] = [];
  // A section collects several article directories, so use the list, not the directory, for its label.
  for (const match of html.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)) {
    const attrs = parseAttributes(match[1]!);
    if (!attrs.href) continue;
    const body = match[2]!;
    const publishTime = /<span\b[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/span>/i.exec(body)?.[1];
    if (!publishTime) continue;
    let url: URL;
    try { url = new URL(attrs.href, page); } catch { continue; }
    const article = /^\/info\/([1-9]\d{3})\/([1-9]\d{0,11})\.htm$/.exec(url.pathname);
    if (!article || url.origin !== origin || url.username || url.password) continue;
    const heading = /<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(body)?.[1];
    const title = sanitizeExternalText(heading ? stripHtmlTags(heading) : attrs.title || '', 240);
    if (!title) continue;
    notices.push({
      id: 'jwc:' + article[1] + ':' + article[2], source, title, publishTime, isTop: false,
      originalUrl: origin + url.pathname,
    });
  }
  if (!notices.length) throw new AppError('service', '未能解析教务处公告列表');
  return notices;
}

export async function getJwcNotices(http: SafeHttpClient) {
  const results = await Promise.allSettled(sections.map(section => readSection(http, section)));
  const notices = new Map<string, JwcNotice>();
  const unavailable: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'rejected') unavailable.push(sections[index]!.source);
    else for (const notice of result.value) notices.set(notice.id, notice);
  });
  return { notices: [...notices.values()], unavailable };
}

export async function getJwcNoticeDetail(http: SafeHttpClient, id: string) {
  const article = /^jwc:([1-9]\d{3}):([1-9]\d{0,11})$/.exec(id);
  if (!article) throw new AppError('input', '无效的教务处公告编号');
  const url = origin + '/info/' + article[1] + '/' + article[2] + '.htm';
  const html = await readPage(http, url);
  const content = extractElementById(html, 'vsb_content');
  if (!content) throw new AppError('service', '未能读取公告内容，请查看教务处原文');
  const parts = noticeParts(content, undefined, url);
  if (!parts.length) throw new AppError('service', '公告暂无可显示的正文，请查看教务处原文');
  return { id, parts };
}
