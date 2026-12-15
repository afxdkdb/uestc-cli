import { decodeHtmlEntities } from '../core/html.js';
import { sanitizeExternalText, sanitizeTerminalControlsPreservingNewlines } from '../core/redact.js';

function decode(bytes: Buffer, charset = 'utf-8') {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return bytes.toString('utf8');
  }
}
function quoted(value: string) {
  return Buffer.from(
    value.replace(/=\r?\n/g, '').replace(/=([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))),
    'latin1'
  );
}
function words(value: string) {
  const text = value.replace(/(\?=)[ \t]+(?==\?)/g, '$1');
  return decode(Buffer.from(text, 'latin1')).replace(
    /=\?([^?\s]{1,40})\?([bq])\?([^?]+)\?=/gi,
    (_, cs, enc, data) =>
      decode(enc.toLowerCase() === 'b' ? Buffer.from(data, 'base64') : quoted(data.replace(/_/g, ' ')), cs)
  );
}
function parts(raw: string) {
  const pos = raw.indexOf('\r\n\r\n');
  const header = (pos === -1 ? raw : raw.slice(0, pos)).slice(0, 65536).replace(/\r\n[ \t]+/g, ' ');
  const fields = new Map<string, string>();
  for (const l of header.split('\r\n')) {
    const i = l.indexOf(':');
    if (i > 0) fields.set(l.slice(0, i).toLowerCase(), l.slice(i + 1).trim());
  }
  return { field: (k: string) => fields.get(k) || '', body: pos === -1 ? '' : raw.slice(pos + 4) };
}
export function mailHeader(bytes: Buffer) {
  const { field } = parts(bytes.toString('latin1'));
  const stamp = Date.parse(field('date'));
  return {
    subject: sanitizeExternalText(words(field('subject')), 250) || '无主题',
    from: sanitizeExternalText(words(field('from')), 200) || '未知发件人',
    date: Number.isFinite(stamp) ? new Date(stamp + 28800000).toISOString().slice(0, 16).replace('T', ' ') : '',
  };
}

// Decode only inline text. Do not resolve external references, images, links or attachments.
export function mailText(bytes: Buffer): string {
  let count = 0;
  function parse(raw: string, depth: number): string {
    if (depth > 8 || ++count > 100) return '';
    const { field, body } = parts(raw);
    const type = field('content-type') || 'text/plain';
    if (
      /^attachment\b/i.test(field('content-disposition')) ||
      /;\s*(?:name|filename)\*?\s*=/i.test(type + ';' + field('content-disposition'))
    )
      return '';
    if (/^multipart\//i.test(type)) {
      const boundary = /;\s*boundary\s*=\s*(?:"([^"]{1,160})"|([^;\s]{1,160}))/i.exec(type);
      if (!boundary) return '';
      const items = ('\r\n' + body).split('\r\n--' + (boundary[1] || boundary[2]), 102).slice(1);
      const texts: string[] = [];
      for (const item of items) {
        if (item.startsWith('--')) break;
        const value = parse(item.replace(/^[\t ]*\r\n/, ''), depth + 1);
        if (value) {
          if (/^multipart\/alternative/i.test(type)) return value;
          texts.push(value);
        }
      }
      return texts.join('\n\n');
    }
    if (!/^text\/(?:plain|html)\b/i.test(type)) return '';
    const enc = field('content-transfer-encoding').toLowerCase();
    const data =
      enc === 'base64'
        ? Buffer.from(body, 'base64')
        : enc === 'quoted-printable'
          ? quoted(body)
          : Buffer.from(body, 'latin1');
    const content = decode(data, /;\s*charset\s*=\s*["']?([a-z0-9_.-]+)/i.exec(type)?.[1]);
    if (!/^text\/html/i.test(type)) return content.trim();
    return decodeHtmlEntities(
      content
        .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/<(?:br\b[^>]*|\/(?:div|p|li|tr|h[1-6]))>/gi, '\n')
        .replace(/<[^<>]*>/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
    ).trim();
  }
  return sanitizeTerminalControlsPreservingNewlines(parse(bytes.toString('latin1'), 0)).trim();
}
