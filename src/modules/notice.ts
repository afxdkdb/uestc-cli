import { decodeHtmlEntities, parseAttributes } from '../core/html.js';
import { sanitizeExternalText, sanitizeTerminalControlsPreservingNewlines } from '../core/redact.js';

export interface NoticePart {
  text: string;
  href?: string;
}

// Never fetch embedded resources or pass the portal's markup to the dashboard.
function campusLink(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return;
  try {
    const url = new URL(raw, 'https://online.uestc.edu.cn/');
    if (url.protocol !== 'https:' || url.username || url.password) return;
    if (url.hostname === 'uestc.edu.cn' || url.hostname.endsWith('.uestc.edu.cn')) return url.href;
  } catch {
    // Keep the label of an invalid link as plain text.
  }
}

export function noticeParts(content: string, files: unknown): NoticePart[] {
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
      link = campusLink(parseAttributes(token).href);
    } else if (/^<\/a\b/i.test(token)) {
      link = undefined;
    } else if (/^<img\b/i.test(token)) {
      const attrs = parseAttributes(token);
      const src = campusLink(attrs.src);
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
      const url = campusLink(file?.url);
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
