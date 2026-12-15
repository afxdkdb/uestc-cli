import { renderCalendarXlsx } from './calendar-xlsx.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AppError } from './errors.js';
import { sanitizeTerminalControlsPreservingNewlines } from './redact.js';

export interface PeriodTime {
  section: number;
  start: string; // HHMM
  end: string; // HHMM
}

/** 电子科技大学标准 12 节次作息时间表（清水河 / 沙河通用） */
export const UESTC_PERIOD_TIMES: readonly PeriodTime[] = [
  { section: 1, start: '0830', end: '0915' },
  { section: 2, start: '0920', end: '1005' },
  { section: 3, start: '1020', end: '1105' },
  { section: 4, start: '1110', end: '1155' },
  { section: 5, start: '1430', end: '1515' },
  { section: 6, start: '1520', end: '1605' },
  { section: 7, start: '1620', end: '1705' },
  { section: 8, start: '1710', end: '1755' },
  { section: 9, start: '1930', end: '2015' },
  { section: 10, start: '2020', end: '2105' },
  { section: 11, start: '2110', end: '2155' },
  { section: 12, start: '2200', end: '2245' },
];

export interface IcsEvent {
  uidSeed: string;
  summary: string;
  description?: string;
  location?: string;
  /** YYYYMMDD */
  date: string;
  /** HHMM（省略则为全天事件） */
  startTime?: string;
  /** HHMM */
  endTime?: string;
  /** 全天事件结束日 YYYYMMDD（非包含） */
  endDateExclusive?: string;
}

function escapeIcsText(raw: string): string {
  const cleaned = sanitizeTerminalControlsPreservingNewlines(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  const bounded = cleaned.length <= 500 ? cleaned : `${cleaned.slice(0, 500)}…`;
  return bounded
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function foldIcsLine(line: string): string {
  // RFC 5545 建议 75 octets 折行，按字符安全切分
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  const limitFirst = 75;
  const limitCont = 74;
  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = parts.length === 0 ? limitFirst : limitCont;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts.join('\r\n ');
}

export function parseIsoDate(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) {
    throw new AppError('input', `日期格式应为 YYYY-MM-DD，收到：${dateStr}`);
  }
  const y = Number.parseInt(m[1]!, 10);
  const mo = Number.parseInt(m[2]!, 10);
  const d = Number.parseInt(m[3]!, 10);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    throw new AppError('input', `非法日历日期：${dateStr}`);
  }
  return dt;
}

export function addDaysUtc(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 3600 * 1000);
}

export function formatUtcYmd(dt: Date): string {
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function renderIcs(calendarName: string, events: readonly IcsEvent[]): string {
  const now = new Date();
  const dtStamp = `${formatUtcYmd(now)}T${String(now.getUTCHours()).padStart(2, '0')}${String(
    now.getUTCMinutes()
  ).padStart(2, '0')}${String(now.getUTCSeconds()).padStart(2, '0')}Z`;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//uestc-cli//UESTC Campus CLI//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Shanghai',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Shanghai',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:CST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const ev of events) {
    if (!/^\d{8}$/.test(ev.date)) {
      throw new AppError('input', `ICS 事件日期格式非法：${ev.date}`);
    }
    if (ev.startTime !== undefined && !/^\d{4}$/.test(ev.startTime)) {
      throw new AppError('input', `ICS 事件开始时间格式非法：${ev.startTime}`);
    }
    if (ev.endTime !== undefined && !/^\d{4}$/.test(ev.endTime)) {
      throw new AppError('input', `ICS 事件结束时间格式非法：${ev.endTime}`);
    }
    if (ev.endDateExclusive !== undefined && !/^\d{8}$/.test(ev.endDateExclusive)) {
      throw new AppError('input', `ICS 事件结束日期格式非法：${ev.endDateExclusive}`);
    }
    const uid = `${crypto.createHash('sha256').update(ev.uidSeed).digest('hex').slice(0, 24)}@uestc-cli`;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    if (ev.startTime && ev.endTime) {
      lines.push(`DTSTART;TZID=Asia/Shanghai:${ev.date}T${ev.startTime}00`);
      lines.push(`DTEND;TZID=Asia/Shanghai:${ev.date}T${ev.endTime}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${ev.date}`);
      if (ev.endDateExclusive) {
        lines.push(`DTEND;VALUE=DATE:${ev.endDateExclusive}`);
      }
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
    if (ev.location) {
      lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    }
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

const DARWIN_SYSTEM_ROOT_SYMLINKS = new Set(['/tmp', '/var', '/etc']);

function assertPathNotSymlink(targetPath: string): void {
  try {
    if (fs.lstatSync(targetPath).isSymbolicLink()) {
      throw new AppError('security', `拒绝写入符号链接路径：${targetPath}`);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }
}

function assertAncestorsNotSymlink(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  const parsed = path.parse(resolved);
  const parts = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let cur = parsed.root;
  for (const part of parts) {
    cur = path.join(cur, part);
    if (process.platform === 'darwin' && DARWIN_SYSTEM_ROOT_SYMLINKS.has(cur)) {
      continue;
    }
    assertPathNotSymlink(cur);
  }
}

export function writeCalendarFile(
  options: { icsPath?: string; xlsxPath?: string }, name: string, events: readonly IcsEvent[]
): string {
  if (options.xlsxPath) return writeIcsFile(options.xlsxPath, renderCalendarXlsx(events), 0o600);
  if (!options.icsPath) throw new AppError('input', '缺少日程导出路径');
  return writeIcsFile(options.icsPath, renderIcs(name, events), 0o600);
}

export function writeIcsFile(filePath: string, content: string | Buffer, mode = 0o644): string {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  assertAncestorsNotSymlink(resolved);
  fs.mkdirSync(dir, { recursive: true });
  assertAncestorsNotSymlink(resolved);
  const tmpPath = path.join(
    dir,
    `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  const fd = fs.openSync(tmpPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, mode);
  try {
    try {
      fs.writeFileSync(fd, content, { encoding: 'utf8' });
    } finally {
      fs.closeSync(fd);
    }
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(tmpPath, mode);
      } catch {
        // ignore if filesystem lacks POSIX chmod
      }
    }
    fs.renameSync(tmpPath, resolved);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
  return resolved;
}
