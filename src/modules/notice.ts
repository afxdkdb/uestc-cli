import { decodeHtmlEntities, parseAttributes } from '../core/html.js';
import { sanitizeExternalText, sanitizeTerminalControlsPreservingNewlines } from '../core/redact.js';

export interface NoticePart {
  text: string;
  href?: string;
}

// Never fetch embedded resources or pass the portal's markup to the dashboard.
function campusLink(raw: unknown, base = 'https://online.uestc.edu.cn/'): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    if (url.hostname === 'uestc.edu.cn' || url.hostname.endsWith('.uestc.edu.cn')) return url.href;
  } catch {
    // Keep the label of an invalid link as plain text.
  }
}

export function noticeParts(content: string, files?: unknown, base?: string): NoticePart[] {
  const parts: NoticePart[] = [];
  function append(text: string, href?: string) {
    if (!text) return;
    const last = parts.at(-1);
    if (last && last.href === href) last.text += text;
    else parts.push(href ? { text, href } : { text });
  }

  const html = content
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  let link: string | undefined;
  for (const token of html.split(/(<\/?[a-z][^<>]*>)/i)) {
    if (/^<a\b/i.test(token)) {
      link = campusLink(parseAttributes(token).href, base);
    } else if (/^<\/a\b/i.test(token)) {
      link = undefined;
    } else if (/^<img\b/i.test(token)) {
      const attrs = parseAttributes(token);
      const src = campusLink(attrs.src, base);
      if (src || attrs.alt) append(attrs.alt || '查看图片', src);
    } else if (/^<(?:br\b|\/(?:p|div|li|tr|h[1-6])\b)/i.test(token)) {
      append('\n');
    } else if (/^<\/(?:td|th)\b/i.test(token)) {
      append('\t');
    } else if (!/^<\/?[a-z]/i.test(token)) {
      append(sanitizeTerminalControlsPreservingNewlines(decodeHtmlEntities(token)), link);
    }
  }

  // The portal can serialize its file list as a JSON string.
  if (typeof files === 'string') {
    try {
      files = JSON.parse(files);
    } catch {
      files = [];
    }
  }
  if (Array.isArray(files)) {
    for (const file of files) {
      const url = campusLink(file?.url, base);
      if (!url) continue;
      append('\n');
      append(sanitizeExternalText(String(file.name || '查看附件'), 180), url);
    }
  }

  for (const part of parts) {
    part.text = part.text.replace(/\r\n?/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n');
  }
  if (parts.length) {
    parts[0]!.text = parts[0]!.text.trimStart();
    parts.at(-1)!.text = parts.at(-1)!.text.trimEnd();
  }
  return parts.filter(part => part.text);
}

const messageUrl = /https?:\/\/[^\s<>"'，。；！？、（）【】\u4e00-\u9fff]+/gi;

// Some portal titles consist of a short source label followed by the entire message.
export function inboxTitle(raw: unknown, body: unknown): { title: string; preview: string } {
  const title = sanitizeExternalText(String(raw ?? '').replace(messageUrl, '〔链接〕'), 1000);
  const text = typeof body === 'string' ? sanitizeExternalText(body.replace(messageUrl, '〔链接〕'), 1000) : '';
  if (text && title.endsWith(text)) {
    const prefix = title.slice(0, -text.length).trim();
    if (!prefix || /^【[^】]+】$/.test(prefix)) {
      return { title: prefix || '群发消息', preview: sanitizeExternalText(title, 60) };
    }
  }
  const heading = sanitizeExternalText(title, 240) || '群发消息';
  return { title: heading, preview: heading };
}

// Inbox content may include an HTML anchor, a bare URL, or a separate original article.
// Keep private query strings in the link target, never in the link label.
export function inboxContent(body: unknown, url: unknown): { parts: NoticePart[]; originalUrl?: string } {
  const parts: NoticePart[] = [];
  for (const part of noticeParts(typeof body === 'string' ? body : '')) {
    if (part.href) {
      const label = part.text.replace(messageUrl, new URL(part.href).hostname);
      parts.push({ text: label, href: part.href });
      continue;
    }
    let start = 0;
    for (const match of part.text.matchAll(messageUrl)) {
      const raw = match[0].replace(/[.,;:!?)\]]+$/, '');
      const href = campusLink(raw);
      if (!href) continue;
      const index = match.index!;
      if (index > start) parts.push({ text: part.text.slice(start, index) });
      parts.push({ text: new URL(href).hostname, href });
      start = index + raw.length;
    }
    if (start < part.text.length) parts.push({ text: part.text.slice(start) });
  }
  const originalUrl = campusLink(url);
  return originalUrl ? { parts, originalUrl } : { parts };
}
