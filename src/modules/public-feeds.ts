import { CookieJar } from '../core/cookies.js';
import { AppError } from '../core/errors.js';
import { extractElementById, parseAttributes, stripHtmlTags } from '../core/html.js';
import type { SafeHttpClient } from '../core/http.js';
import { sanitizeExternalText } from '../core/redact.js';
import type { PortalNoticeItem } from './life.js';
import { noticeParts } from './notice.js';

export interface PublicNoticeItem extends PortalNoticeItem {
  source: string;
  originalUrl: string;
}

const GR_ORIGIN = 'https://gr.uestc.edu.cn';
const GR_SECTIONS = [
  { source: '研究生院·重要公告', path: '/tongzhi/133' },
  { source: '研究生院·教学管理', path: '/tongzhi/119' },
  { source: '研究生院·招生信息', path: '/tongzhi/130' },
] as const;

const NEWS_ORIGIN = 'https://news.uestc.edu.cn';
const NEWS_SECTIONS = [
  { source: '成电信息公告', path: '/xxgg/gg.htm' },
  { source: '科研学术与讲座', path: '/kyxs.htm' },
] as const;

export async function readPublicPage(http: SafeHttpClient, url: string, label: string): Promise<string> {
  const client = http.clone({ cookies: new CookieJar(), useWebVpn: false, timeoutMs: 6000 });
  const response = await client.get(url, { followRedirects: false, maxBodyBytes: 2 * 1024 * 1024 });
  if (response.status !== 200) {
    throw new AppError('service', `${label}暂时无法访问（HTTP ${response.status}）`);
  }
  return response.body;
}

function normalizeCnDate(raw: string): string {
  const m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(raw);
  if (!m) return '';
  return `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}`;
}

export async function getGradSchoolNotices(http: SafeHttpClient): Promise<{
  notices: PublicNoticeItem[];
  unavailable: string[];
}> {
  const results = await Promise.allSettled(
    GR_SECTIONS.map(async (section) => {
      const pageUrl = `${GR_ORIGIN}${section.path}`;
      const html = await readPublicPage(http, pageUrl, section.source);
      const items: PublicNoticeItem[] = [];
      let cursor = 0;
      while (cursor < html.length && items.length < 100) {
        const start = html.indexOf('<div class="topic_item', cursor);
        if (start < 0) break;
        const snippet = html.slice(start, start + 1400);
        cursor = start + 22;
        const anchor = /<a\b[^>]*href="(\/tongzhi\/([1-9]\d{0,5})\/([1-9]\d{0,11}))"[^>]*>([\s\S]*?)<\/a>/i.exec(
          snippet
        );
        if (!anchor) continue;
        const title = sanitizeExternalText(stripHtmlTags(anchor[4]!), 240);
        if (!title || title === '更多') continue;
        const timeRaw = /<div class="time"[^>]*>([\s\S]{0,80}?)<\/div>/i.exec(snippet)?.[1] ?? '';
        items.push({
          id: `gr:${anchor[2]}:${anchor[3]}`,
          source: section.source,
          title,
          publishTime: normalizeCnDate(stripHtmlTags(timeRaw)),
          isTop: false,
          originalUrl: `${GR_ORIGIN}${anchor[1]}`,
        });
      }
      if (!items.length) {
        throw new AppError('schema_changed', `未能解析${section.source}列表`);
      }
      return items;
    })
  );

  const notices = new Map<string, PublicNoticeItem>();
  const unavailable: string[] = [];
  results.forEach((result, idx) => {
    if (result.status === 'rejected') {
      const reason = result.reason;
      if (reason instanceof AppError && (reason.kind === 'security' || reason.kind === 'input')) {
        throw reason;
      }
      unavailable.push(GR_SECTIONS[idx]!.source);
    } else {
      for (const item of result.value) {
        if (!notices.has(item.id)) notices.set(item.id, item);
      }
    }
  });
  return { notices: [...notices.values()], unavailable };
}

export async function getGradSchoolNoticeDetail(http: SafeHttpClient, id: string) {
  const m = /^gr:([1-9]\d{0,5}):([1-9]\d{0,11})$/.exec(id);
  if (!m) throw new AppError('input', '无效的研究生院公告编号');
  const url = `${GR_ORIGIN}/tongzhi/${m[1]}/${m[2]}`;
  const html = await readPublicPage(http, url, '研究生院官网');
  const detailMatch =
    /<div class="topic_detail">([\s\S]*?)(?:<div class="web_footer|<div class="topic_detail_footer|<\/body>|$)/i.exec(
      html
    );
  if (!detailMatch) {
    throw new AppError('schema_changed', '研究生院公告详情页结构已变更，请查看学校原文');
  }
  const detail = detailMatch[1]!;
  const contentMatch = /<div class="topic_detail_content"[^>]*>([\s\S]*?)<\/div>\s*(?:<\/div>|<div)/i.exec(detail);
  const block = contentMatch?.[1] ?? detail;
  const parts = noticeParts(block, undefined, url);
  if (!parts.length) {
    throw new AppError('service', '公告暂无可显示的正文，请查看研究生院原文');
  }
  const publishTime = /发布于：\s*(\d{4}-\d{2}-\d{2})/.exec(stripHtmlTags(detail))?.[1] ?? '';
  return { id, publishTime, parts };
}

export async function getCampusNewsLectures(http: SafeHttpClient): Promise<{
  notices: PublicNoticeItem[];
  unavailable: string[];
}> {
  const results = await Promise.allSettled(
    NEWS_SECTIONS.map(async (section) => {
      const pageUrl = `${NEWS_ORIGIN}${section.path}`;
      const html = await readPublicPage(http, pageUrl, section.source);
      const items = new Map<string, PublicNoticeItem>();
      for (const match of html.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)) {
        const attrs = parseAttributes(match[1]!);
        if (!attrs.href) continue;
        let resolved: URL;
        try {
          resolved = new URL(attrs.href, pageUrl);
        } catch {
          continue;
        }
        if (resolved.origin !== NEWS_ORIGIN || resolved.username || resolved.password) continue;
        const art = /^\/info\/([1-9]\d{3})\/([1-9]\d{0,11})\.htm$/.exec(resolved.pathname);
        if (!art) continue;
        const text = sanitizeExternalText(stripHtmlTags(match[2]!) || attrs.title || '', 240);
        // 跳过页面里的短栏目角标（如 "学 术"、"文 化"）
        if (!text || text.replace(/\s+/g, '').length <= 4) continue;
        const id = `news:${art[1]}:${art[2]}`;
        const existing = items.get(id);
        if (!existing || text.length > existing.title.length) {
          const tail = html.slice(match.index! + match[0].length, match.index! + match[0].length + 180);
          const date = /(\d{4}-\d{2}-\d{2})/.exec(stripHtmlTags(tail))?.[1] ?? '';
          items.set(id, {
            id,
            source: section.source,
            title: text,
            publishTime: date,
            isTop: false,
            originalUrl: `${NEWS_ORIGIN}${resolved.pathname}`,
          });
        }
      }
      if (!items.size) {
        throw new AppError('schema_changed', `未能解析${section.source}列表`);
      }
      return [...items.values()];
    })
  );

  const notices = new Map<string, PublicNoticeItem>();
  const unavailable: string[] = [];
  results.forEach((result, idx) => {
    if (result.status === 'rejected') {
      const reason = result.reason;
      if (reason instanceof AppError && (reason.kind === 'security' || reason.kind === 'input')) {
        throw reason;
      }
      unavailable.push(NEWS_SECTIONS[idx]!.source);
    } else {
      for (const item of result.value) {
        if (!notices.has(item.id)) notices.set(item.id, item);
      }
    }
  });
  return { notices: [...notices.values()], unavailable };
}

export async function getCampusNewsDetail(http: SafeHttpClient, id: string) {
  const m = /^news:([1-9]\d{3}):([1-9]\d{0,11})$/.exec(id);
  if (!m) throw new AppError('input', '无效的成电新闻公告编号');
  const url = `${NEWS_ORIGIN}/info/${m[1]}/${m[2]}.htm`;
  const html = await readPublicPage(http, url, '成电新闻网');
  const content = extractElementById(html, 'vsb_content');
  if (!content) {
    throw new AppError('schema_changed', '未能读取公告正文，请查看成电新闻网原文');
  }
  const parts = noticeParts(content, undefined, url);
  if (!parts.length) {
    throw new AppError('service', '公告暂无可显示的正文，请查看成电新闻网原文');
  }
  const headText = stripHtmlTags(html.slice(0, Math.max(0, html.indexOf('vsb_content')) || 2000));
  const dateMatch = /(\d{4})[年-](\d{1,2})[月-](\d{1,2})/.exec(headText);
  const publishTime = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2]!.padStart(2, '0')}-${dateMatch[3]!.padStart(2, '0')}`
    : '';
  return { id, publishTime, parts };
}
