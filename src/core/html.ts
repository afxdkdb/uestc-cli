import { AppError } from './errors.js';
import { sanitizeExternalText } from './redact.js';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const cp = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    if (body.startsWith('#')) {
      const cp = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    return Object.hasOwn(NAMED_ENTITIES, body) ? NAMED_ENTITIES[body]! : full;
  });
}

export function stripHtmlTags(html: string): string {
  const withoutScripts = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
  const text = decodeHtmlEntities(withoutScripts.replace(/<[^>]+>/g, ' '));
  return sanitizeExternalText(text, 2000);
}

export function parseAttributes(tagOpen: string): Record<string, string> {
  const attrs = Object.create(null) as Record<string, string>;
  const attrRe = /([a-zA-Z0-9_:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  // 跳过标签名本身
  const body = tagOpen.replace(/^<\s*[a-zA-Z0-9_:-]+/, '').replace(/\/?>$/, '');
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(body)) !== null) {
    const key = m[1]?.toLowerCase();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

export function extractInputs(html: string): Array<Record<string, string>> {
  const results: Array<Record<string, string>> = [];
  const inputRe = /<input\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = inputRe.exec(html)) !== null) {
    results.push(parseAttributes(m[0]));
  }
  return results;
}

const HTML_VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export function extractElementById(html: string, id: string): string | null {
  const targetId = id.toLowerCase();
  const tagRe = /<([a-zA-Z][a-zA-Z0-9:-]*)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
  let startMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html)) !== null) {
    if (!m[0].toLowerCase().includes('id')) continue;
    const attrs = parseAttributes(m[0]);
    if (attrs.id?.toLowerCase() === targetId) {
      startMatch = m;
      break;
    }
  }
  if (!startMatch || startMatch.index === undefined) return null;
  const tag = startMatch[1]!.toLowerCase();
  if (HTML_VOID_TAGS.has(tag) || startMatch[0].endsWith('/>')) {
    return startMatch[0];
  }
  const openRe = new RegExp(`<${tag}\\b(?:"[^"]*"|'[^']*'|[^>"'])*>`, 'gi');
  const closeRe = new RegExp(`</${tag}\\s*>`, 'gi');
  let depth = 1;
  let cursor = startMatch.index + startMatch[0].length;
  while (depth > 0 && cursor < html.length) {
    openRe.lastIndex = cursor;
    closeRe.lastIndex = cursor;
    const nextOpen = openRe.exec(html);
    const nextClose = closeRe.exec(html);
    if (!nextClose) return null;
    if (nextOpen && nextOpen.index < nextClose.index) {
      if (!nextOpen[0].endsWith('/>')) depth++;
      cursor = nextOpen.index + nextOpen[0].length;
    } else {
      depth--;
      cursor = nextClose.index + nextClose[0].length;
      if (depth === 0) {
        return html.slice(startMatch.index, cursor);
      }
    }
  }
  return null;
}

export interface ParsedHtmlTable {
  headers: string[];
  rows: string[][];
}

export function extractHtmlTables(html: string): ParsedHtmlTable[] {
  const tables: ParsedHtmlTable[] = [];
  const tableRe = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tableRe.exec(html)) !== null) {
    const inner = tm[1] ?? '';
    const headers: string[] = [];
    const rows: string[][] = [];
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let trm: RegExpExecArray | null;
    while ((trm = trRe.exec(inner)) !== null) {
      const rowHtml = trm[1] ?? '';
      const cells: string[] = [];
      let thCount = 0;
      const cellRe = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(rowHtml)) !== null) {
        if ((cm[1] ?? '').toLowerCase() === 'th') thCount++;
        cells.push(stripHtmlTags(cm[2] ?? ''));
      }
      if (cells.length === 0) continue;
      if (headers.length === 0 && thCount === cells.length) {
        headers.push(...cells);
      } else {
        rows.push(cells);
      }
    }
    if (headers.length > 0 || rows.length > 0) {
      tables.push({ headers, rows });
    }
  }
  return tables;
}

/**
 * 纯词法、无 eval 的安全 JS 对象字面量解析器。
 * 专为 EAMS `dataQuery.action` 等返回无引号键（`{semesters:{y0:[{id:183,...}]}}`）或单引号字符串的接口设计，
 * 严格限定仅接受对象/数组/字符串/数字/布尔/null，杜绝任意代码执行。
 */
export function parseSafeJsLiteral(input: string): unknown {
  const src = input.trim();
  let pos = 0;
  const maxDepth = 32;

  function skipWs(): void {
    while (pos < src.length) {
      const ch = src[pos]!;
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        pos++;
      } else if (ch === '/' && src[pos + 1] === '/') {
        pos += 2;
        while (pos < src.length && src[pos] !== '\n') pos++;
      } else if (ch === '/' && src[pos + 1] === '*') {
        pos += 2;
        const closeIdx = src.indexOf('*/', pos);
        if (closeIdx < 0) {
          throw new AppError('schema_changed', 'JS 字面量块注释未闭合');
        }
        pos = closeIdx + 2;
      } else {
        break;
      }
    }
  }

  function parseString(quote: '"' | "'"): string {
    pos++; // skip opening quote
    let out = '';
    while (pos < src.length) {
      const ch = src[pos]!;
      if (ch === quote) {
        pos++;
        return out;
      }
      if (ch === '\\') {
        pos++;
        if (pos >= src.length) throw new AppError('schema_changed', 'JS 字面量字符串未闭合');
        const esc = src[pos]!;
        pos++;
        if (esc === 'n') out += '\n';
        else if (esc === 'r') out += '\r';
        else if (esc === 't') out += '\t';
        else if (esc === 'b') out += '\b';
        else if (esc === 'f') out += '\f';
        else if (esc === 'x') {
          const hex = src.slice(pos, pos + 2);
          if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
            throw new AppError('schema_changed', 'JS 字面量包含非法十六进制转义');
          }
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 2;
        } else if (esc === 'u') {
          const hex = src.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            throw new AppError('schema_changed', 'JS 字面量包含非法 Unicode 转义');
          }
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 4;
        } else {
          out += esc;
        }
      } else {
        out += ch;
        pos++;
      }
    }
    throw new AppError('schema_changed', 'JS 字面量字符串未闭合');
  }

  function parseKey(): string {
    skipWs();
    const ch = src[pos];
    if (ch === '"' || ch === "'") return parseString(ch);
    const start = pos;
    while (pos < src.length && /[A-Za-z0-9_$-]/.test(src[pos]!)) pos++;
    if (pos === start) {
      throw new AppError('schema_changed', `JS 字面量键解析失败（位置 ${pos}）`);
    }
    return src.slice(start, pos);
  }

  function parseValue(depth: number): unknown {
    if (depth > maxDepth) {
      throw new AppError('security', 'JS 字面量嵌套层级超过安全上限');
    }
    skipWs();
    if (pos >= src.length) {
      throw new AppError('schema_changed', 'JS 字面量意外结束');
    }
    const ch = src[pos]!;
    if (ch === '{') {
      pos++;
      const obj: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      skipWs();
      if (src[pos] === '}') {
        pos++;
        return obj;
      }
      while (pos < src.length) {
        const key = parseKey();
        skipWs();
        if (src[pos] !== ':') {
          throw new AppError('schema_changed', `JS 字面量缺少冒号（位置 ${pos}）`);
        }
        pos++;
        const val = parseValue(depth + 1);
        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
          obj[key] = val;
        }
        skipWs();
        if (src[pos] === ',') {
          pos++;
          skipWs();
          if (src[pos] === '}') {
            pos++;
            return obj;
          }
          continue;
        }
        if (src[pos] === '}') {
          pos++;
          return obj;
        }
        throw new AppError('schema_changed', `JS 字面量对象缺少分隔符（位置 ${pos}）`);
      }
      throw new AppError('schema_changed', 'JS 字面量对象未闭合');
    }

    if (ch === '[') {
      pos++;
      const arr: unknown[] = [];
      skipWs();
      if (src[pos] === ']') {
        pos++;
        return arr;
      }
      while (pos < src.length) {
        arr.push(parseValue(depth + 1));
        skipWs();
        if (src[pos] === ',') {
          pos++;
          skipWs();
          if (src[pos] === ']') {
            pos++;
            return arr;
          }
          continue;
        }
        if (src[pos] === ']') {
          pos++;
          return arr;
        }
        throw new AppError('schema_changed', `JS 字面量数组缺少分隔符（位置 ${pos}）`);
      }
      throw new AppError('schema_changed', 'JS 字面量数组未闭合');
    }

    if (ch === '"' || ch === "'") {
      return parseString(ch);
    }

    if (src.startsWith('true', pos) && !/[A-Za-z0-9_$]/.test(src[pos + 4] ?? '')) {
      pos += 4;
      return true;
    }
    if (src.startsWith('false', pos) && !/[A-Za-z0-9_$]/.test(src[pos + 5] ?? '')) {
      pos += 5;
      return false;
    }
    if (src.startsWith('null', pos) && !/[A-Za-z0-9_$]/.test(src[pos + 4] ?? '')) {
      pos += 4;
      return null;
    }
    if (src.startsWith('undefined', pos) && !/[A-Za-z0-9_$]/.test(src[pos + 9] ?? '')) {
      pos += 9;
      return null;
    }

    const numRe = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    numRe.lastIndex = pos;
    const numMatch = numRe.exec(src);
    if (numMatch) {
      pos += numMatch[0].length;
      const num = Number(numMatch[0]);
      if (!Number.isFinite(num)) {
        throw new AppError('schema_changed', 'JS 字面量数字非法');
      }
      return num;
    }

    throw new AppError('schema_changed', `JS 字面量遇到不支持的词法标记（位置 ${pos}）`);
  }

  const parsed = parseValue(0);
  skipWs();
  if (src[pos] === ';') {
    pos++;
    skipWs();
  }
  if (pos !== src.length) {
    throw new AppError('schema_changed', `JS 字面量尾部存在多余字符（位置 ${pos}）`);
  }
  return parsed;
}
