import type { UestcAuth } from '../auth/idas.js';
import {
  assertNotAntiBotChallenge,
  looksUnauthenticated,
  type SubsystemManager,
} from '../auth/subsystem.js';
import type { AcademicCacheStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import type { SafeHttpClient, SafeResponse } from '../core/http.js';
import {
  decodeHtmlEntities,
  extractHtmlTables,
  parseSafeJsLiteral,
  stripHtmlTags,
} from '../core/html.js';
import {
  addDaysUtc,
  formatUtcYmd,
  parseIsoDate,
  UESTC_PERIOD_TIMES,
  writeCalendarFile,
  type IcsEvent,
} from '../core/ics.js';
import { sanitizeExternalText } from '../core/redact.js';
import { WEBVPN_HOST } from '../core/webvpn.js';
import { labelOf } from './terms.js';
import { StudentLoans, excludeOccupancy } from './roomOccupancy.js';
import { RoomSchedule } from './rooms.js';
import { CampusLifeService, UESTC_CALENDAR_REFERENCE } from './life.js';

export const EAMS_BASE = 'https://eams.uestc.edu.cn/eams';

// A query for another term must not evict the dashboard's working set.
type Schedule = NonNullable<AcademicCacheStore['schedule']>;
type Exams = NonNullable<AcademicCacheStore['exams']>;

export function updateAcademic(cache: AcademicCacheStore, patch: AcademicCacheStore, activate = true) {
  const next = { ...cache, ...patch };
  const schedules = [cache.schedule, ...(cache.schedules ?? [])].filter((s): s is Schedule => !!s);
  const papers = [cache.exams, ...(cache.papers ?? [])].filter((e): e is Exams => !!e);
  if (!activate && cache.schedule && patch.schedule?.semesterId !== cache.schedule.semesterId) {
    next.schedule = cache.schedule;
    if (patch.schedule) schedules.unshift(patch.schedule);
  }
  if (!activate && cache.exams && patch.exams?.semesterId !== cache.exams.semesterId) {
    next.exams = cache.exams;
    if (patch.exams) papers.unshift(patch.exams);
  }
  next.schedules = schedules.filter((s, i) => s.semesterId !== next.schedule?.semesterId &&
    schedules.findIndex(t => t.semesterId === s.semesterId) === i);
  const same = (a: Exams, b?: Exams) => a.semesterId === b?.semesterId && a.examType === b.examType;
  next.papers = papers.filter((s, i) => !same(s, next.exams) && papers.findIndex(t => same(t, s)) === i);
  return next;
}

export function selectAcademic(cache: AcademicCacheStore, term?: string, type?: string) {
  const selected = { ...cache };
  const s = [cache.schedule, ...(cache.schedules ?? [])].find(item =>
    item && (!term || term === item.semesterId || term === item.semesterLabel));
  if (s) selected.schedule = s;
  const id = term ? s?.semesterId ?? term : cache.exams?.semesterId;
  const e = [cache.exams, ...(cache.papers ?? [])].find(item =>
    item && item.semesterId === id && (!type || type === item.examType));
  if (e) selected.exams = e;
  return selected;
}

export interface SemesterInfo {
  id: string;
  schoolYear: string;
  termName: string;
  label: string;
}

export interface CourseSlot {
  dayOfWeek: number; // 1=Mon .. 7=Sun
  startSection: number; // 1..12
  endSection: number; // 1..12
}

export interface CourseItem {
  courseId: string;
  courseName: string;
  teacher: string;
  room: string;
  weeks: number[];
  weeksText: string;
  slots: CourseSlot[];
}

interface GradeCourse {
  semester?: string;
  courseCode?: string;
  courseSerial?: string;
  courseName: string;
  courseType: string;
  credit: string;
}

export interface GradeItem extends GradeCourse {
  examScore?: string;
  overall: string;
  resit: string;
  finalScore: string;
  gpa: string;
}

export interface UsualGradeItem extends GradeCourse {
  usualScore: string;
}

export interface GpaSummaryItem {
  schoolYear: string;
  semester: string;
  courseCount: string;
  totalCredits: string;
  gpa: string;
  isTotal: boolean;
}

export interface ExamItem {
  courseCode?: string;
  courseName: string;
  examType: number;
  examTypeName: string;
  date: string;
  timeRange: string;
  address: string;
  seat: string;
  status: string;
}

const EXAM_TYPE_NAMES: Record<number, string> = {
  1: '期末考试',
  2: '期中考试',
  3: '补考',
  4: '缓考',
};

const SCHEDULE_CACHE_TTL_MS = 7 * 24 * 3600 * 1000;
const EXAMS_CACHE_TTL_MS = 24 * 3600 * 1000;
const EMPTY_EXAMS_CACHE_TTL_MS = 3600 * 1000;

/**
 * 剥离成电 WebVPN（WEngine）在响应文本中自动注入的代理脚本，避免破坏 EAMS JS 字面量字符串。
 * 逐个匹配完整 <script>...</script> 块，防止跨标签误删正常脚本。
 */
function stripWebVpnInjectedScripts(raw: string): string {
  return raw.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (full, attrs: string, body: string) => {
      if (/__vpn_hostname_data/.test(body) || /\/wengine-vpn\//i.test(attrs)) {
        return '';
      }
      return full;
    }
  );
}

/**
 * 提取形如 `semesters:{...}` 的平衡对象子串作为回退输入，避免相邻 DOM 字符串中的异常引号干扰解析。
 */
function extractSemestersSubObject(raw: string): string | null {
  const m = /\bsemesters\s*:\s*\{/.exec(raw);
  if (!m) return null;
  let i = m.index + m[0].length - 1;
  let depth = 0;
  let quote: '"' | "'" | null = null;
  const start = i;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
    } else {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return `{semesters:${raw.slice(start, i + 1)}}`;
        }
      }
    }
    i++;
  }
  return null;
}

/**
 * 解析 EAMS dataQuery.action 返回的无引号 JS 对象字面量（零 eval，兼容 WebVPN 注入脚本）。
 */
export function parseSemestersLiteral(raw: string): SemesterInfo[] {
  const cleaned = stripWebVpnInjectedScripts(raw);
  let parsed: unknown;
  try {
    parsed = parseSafeJsLiteral(cleaned);
  } catch (err) {
    const fallback = extractSemestersSubObject(cleaned);
    if (!fallback) throw err;
    parsed = parseSafeJsLiteral(fallback);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new AppError('schema_changed', 'EAMS 学期数据根结构不是对象');
  }
  const semestersObj = (parsed as Record<string, unknown>).semesters;
  if (!semestersObj || typeof semestersObj !== 'object') {
    throw new AppError('schema_changed', 'EAMS 学期数据缺少 semesters 字段');
  }

  const out: SemesterInfo[] = [];
  for (const group of Object.values(semestersObj as Record<string, unknown>)) {
    if (!Array.isArray(group)) continue;
    for (const item of group) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = rec.id !== undefined && rec.id !== null ? String(rec.id) : '';
      const schoolYear = typeof rec.schoolYear === 'string' ? sanitizeExternalText(rec.schoolYear, 32) : '';
      const termName = rec.name !== undefined && rec.name !== null ? sanitizeExternalText(String(rec.name), 16) : '';
      if (!id || !schoolYear) continue;
      out.push({
        id,
        schoolYear,
        termName,
        label: termName ? `${schoolYear}-${termName}` : schoolYear,
      });
    }
  }

  out.sort((a, b) => Number.parseInt(b.id, 10) - Number.parseInt(a.id, 10));
  return out;
}

export function extractEamsStdIds(html: string): string {
  const m1 = /bg\.form\.addInput\s*\([^,]+,\s*["']ids["']\s*,\s*["'](\d+)["']\s*\)/.exec(html);
  if (m1?.[1]) return m1[1];
  const m2 = /["']ids["']\s*[,:=]\s*["']?(\d{3,})["']?/.exec(html);
  if (m2?.[1]) return m2[1];
  throw new AppError('schema_changed', '未能从 EAMS 课表入口页提取学生 ids 编号');
}

export function parseWeekBitmap(bitmap: string): number[] {
  const weeks: number[] = [];
  for (let i = 1; i < bitmap.length; i++) {
    if (bitmap[i] === '1') weeks.push(i);
  }
  return weeks;
}

export function formatWeeksCompact(weeks: readonly number[]): string {
  if (weeks.length === 0) return '';
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0]!;
  let prev = sorted[0]!;
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return `${ranges.join(',')}周`;
}

function parseQuotedJsArgs(argStr: string): string[] {
  const args: string[] = [];
  let i = 0;
  while (i < argStr.length) {
    while (i < argStr.length && /[\s,]/.test(argStr[i]!)) i++;
    if (i >= argStr.length) break;
    const ch = argStr[i]!;
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let val = '';
      while (i < argStr.length && argStr[i] !== quote) {
        if (argStr[i] === '\\' && i + 1 < argStr.length) {
          i++;
          val += argStr[i]!;
        } else {
          val += argStr[i]!;
        }
        i++;
      }
      if (i < argStr.length) i++;
      args.push(val);
    } else {
      const start = i;
      while (i < argStr.length && argStr[i] !== ',') i++;
      args.push(argStr.slice(start, i).trim());
    }
  }
  return args;
}

function mergeContiguousSlots(rawIndices: Array<{ day: number; unit: number }>): CourseSlot[] {
  const byDay = new Map<number, number[]>();
  for (const { day, unit } of rawIndices) {
    const list = byDay.get(day) ?? [];
    list.push(unit);
    byDay.set(day, list);
  }
  const slots: CourseSlot[] = [];
  for (const [day, units] of byDay.entries()) {
    const sorted = [...new Set(units)].sort((a, b) => a - b);
    let start = sorted[0]!;
    let prev = sorted[0]!;
    for (let i = 1; i < sorted.length; i++) {
      const cur = sorted[i]!;
      if (cur === prev + 1) {
        prev = cur;
      } else {
        slots.push({ dayOfWeek: day, startSection: start, endSection: prev });
        start = cur;
        prev = cur;
      }
    }
    slots.push({ dayOfWeek: day, startSection: start, endSection: prev });
  }
  return slots.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startSection - b.startSection);
}

/**
 * 引号/括号感知扫描 `activity = new TaskActivity(...)`，避免课程名中含 `&amp;`/`&nbsp;` 等分号实体时被正则截断丢课。
 */
function scanTaskActivities(html: string): Array<{ argsRaw: string; tail: string }> {
  const markerRe = /activity\s*=\s*new\s+TaskActivity\s*\(/g;
  const starts: Array<{ openParenEnd: number; matchStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(html)) !== null) {
    starts.push({ matchStart: m.index, openParenEnd: m.index + m[0].length });
  }
  const results: Array<{ argsRaw: string; tail: string }> = [];
  for (let idx = 0; idx < starts.length; idx++) {
    const start = starts[idx]!;
    const limit = idx + 1 < starts.length ? starts[idx + 1]!.matchStart : html.length;
    let i = start.openParenEnd;
    let depth = 1;
    let quote: '"' | "'" | null = null;
    while (i < limit && depth > 0) {
      const ch = html[i]!;
      if (quote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      i++;
    }
    if (depth !== 0) continue;
    const argsRaw = html.slice(start.openParenEnd, i - 1);
    const tailSlice = html.slice(i, limit);
    const endMarker = tailSlice.search(/table0\.marshalTable|<\/script>/i);
    const tail = endMarker >= 0 ? tailSlice.slice(0, endMarker) : tailSlice;
    results.push({ argsRaw, tail });
  }
  return results;
}

/**
 * 解析 EAMS 课表 HTML：优先解析 `new TaskActivity(...)` 脚本块，自动回退到表格 TD title 属性。
 */
export function parseEamsSchedule(html: string): CourseItem[] {
  const courses: CourseItem[] = [];
  for (const { argsRaw, tail } of scanTaskActivities(html)) {
    const args = parseQuotedJsArgs(argsRaw);
    // TaskActivity(teacherId, teacherName, courseId, courseName(code), roomId, roomName, validWeeksBitmap)
    const teacher = sanitizeExternalText(decodeHtmlEntities(args[1] ?? ''), 120);
    const rawCourse = sanitizeExternalText(decodeHtmlEntities(args[3] ?? ''), 200);
    const room = sanitizeExternalText(decodeHtmlEntities(args[5] ?? ''), 120);
    const bitmap = (args[6] ?? '').trim();

    let courseName = rawCourse;
    let courseId = sanitizeExternalText(args[2] ?? '', 64);
    const nameCodeMatch = /^(.+?)\(([^()]+)\)$/.exec(rawCourse);
    if (nameCodeMatch) {
      courseName = sanitizeExternalText(nameCodeMatch[1] ?? rawCourse, 160);
      courseId = sanitizeExternalText(nameCodeMatch[2] ?? courseId, 64);
    }

    const rawSlots: Array<{ day: number; unit: number }> = [];
    const idxRe = /index\s*=\s*(\d+)\s*\*\s*unitCount\s*\+\s*(\d+)\s*;/g;
    let im: RegExpExecArray | null;
    while ((im = idxRe.exec(tail)) !== null) {
      const day = Number.parseInt(im[1]!, 10) + 1; // 0-based -> 1..7
      const unit = Number.parseInt(im[2]!, 10) + 1; // 0-based -> 1..12
      if (day >= 1 && day <= 7 && unit >= 1 && unit <= 12) {
        rawSlots.push({ day, unit });
      }
    }

    const weeks = parseWeekBitmap(bitmap);
    const slots = mergeContiguousSlots(rawSlots);
    if (courseName && slots.length > 0) {
      courses.push({
        courseId,
        courseName,
        teacher,
        room,
        weeks,
        weeksText: formatWeeksCompact(weeks),
        slots,
      });
    }
  }

  if (courses.length > 0) {
    return courses;
  }

  // 回退路径：解析渲染后的 <td id="TD{i}_0" rowspan="..." title="...">
  const tdRe = /<td\b[^>]*\bid=["']TD(\d+)_0["'][^>]*>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tdRe.exec(html)) !== null) {
    const cellIndex = Number.parseInt(tm[1]!, 10);
    const tag = tm[0];
    const titleMatch = /\btitle=["']([^"']+)["']/i.exec(tag);
    if (!titleMatch?.[1]) continue;
    const rowspanMatch = /\browspan=["'](\d+)["']/i.exec(tag);
    const span = Math.max(1, Number.parseInt(rowspanMatch?.[1] ?? '1', 10));
    const dayOfWeek = Math.floor(cellIndex / 12) + 1;
    const startSection = (cellIndex % 12) + 1;
    const endSection = Math.min(12, startSection + span - 1);

    const tokens = decodeHtmlEntities(titleMatch[1])
      .split(';')
      .map((t) => t.trim())
      .filter(Boolean);
    for (let i = 0; i + 1 < tokens.length; i += 2) {
      const coursePart = tokens[i]!;
      const weekLocPart = tokens[i + 1]!;
      if (!weekLocPart.startsWith('(') || !weekLocPart.endsWith(')')) continue;
      const cm = /^(\S+)\s+(.+?)\(([^)]+)\)$/.exec(coursePart);
      if (!cm) continue;
      const teacher = sanitizeExternalText(cm[1]!, 120);
      const courseName = sanitizeExternalText(cm[2]!, 160);
      const courseId = sanitizeExternalText(cm[3]!, 64);
      const inner = weekLocPart.slice(1, -1);
      const parts = inner.split(',').map((p) => p.trim());
      const rawWeeks = parts[0] ?? '';
      const room = sanitizeExternalText(parts.slice(1).join(', ') || '待定', 120);
      const weeks = parseChineseWeekSpec(rawWeeks);
      if (weeks.length === 0) continue;
      courses.push({
        courseId,
        courseName,
        teacher,
        room,
        weeks,
        weeksText: formatWeeksCompact(weeks),
        slots: [{ dayOfWeek, startSection, endSection }],
      });
    }
  }

  return courses;
}

const MAX_ACADEMIC_WEEK = 60;

export function parseChineseWeekSpec(spec: string): number[] {
  const weeks = new Set<number>();
  const addRange = (s: number, e: number, parity?: 0 | 1): void => {
    if (!Number.isFinite(s) || !Number.isFinite(e)) return;
    const start = Math.max(1, Math.min(MAX_ACADEMIC_WEEK, Math.floor(s)));
    const end = Math.max(1, Math.min(MAX_ACADEMIC_WEEK, Math.floor(e)));
    if (start > end) return;
    for (let w = start; w <= end; w++) {
      if (parity === undefined || w % 2 === parity) {
        weeks.add(w);
      }
    }
  };
  for (const rawSeg of spec.split(/[\s,]+/)) {
    const seg = rawSeg.replace(/周$/, '').trim();
    if (!seg) continue;
    if (seg.startsWith('单') || seg.startsWith('双')) {
      const parity = seg.startsWith('单') ? 1 : 0;
      const [s, e] = seg.slice(1).split('-').map((n) => Number.parseInt(n, 10));
      if (s !== undefined && Number.isFinite(s)) {
        addRange(s, e !== undefined && Number.isFinite(e) ? e : s, parity);
      }
    } else if (seg.startsWith('连')) {
      const [s, e] = seg.slice(1).split('-').map((n) => Number.parseInt(n, 10));
      if (s !== undefined && Number.isFinite(s)) {
        addRange(s, e !== undefined && Number.isFinite(e) ? e : s);
      }
    } else if (seg.includes('-')) {
      const [s, e] = seg.split('-').map((n) => Number.parseInt(n, 10));
      if (s !== undefined && e !== undefined && Number.isFinite(s) && Number.isFinite(e)) {
        addRange(s, e);
      }
    } else if (/^\d+$/.test(seg)) {
      const n = Number.parseInt(seg, 10);
      if (n >= 1 && n <= MAX_ACADEMIC_WEEK) weeks.add(n);
    }
  }
  return [...weeks].sort((a, b) => a - b);
}

export function parseEamsGrades(html: string): GradeItem[] {
  const tables = extractHtmlTables(html);
  // The history page starts with a GPA summary and omits individual GPAs.
  const target = tables.find((t) => t.headers.some((h) => h.includes('课程名称'))) ??
    tables.find((t) => t.rows.some((r) => r.length >= 8));
  if (!target) return [];

  const idxOf = (keywords: string[], fallback: number): number => {
    const idx = target.headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));
    return idx >= 0 ? idx : fallback;
  };

  const iSemester = idxOf(['学年学期', '学期'], 0);
  const iCode = idxOf(['课程代码'], 1);
  const iSerial = idxOf(['课程序号'], target.headers.length ? -1 : 2);
  const iName = idxOf(['课程名称'], 3);
  const iType = idxOf(['课程类别'], 4);
  const iCredit = idxOf(['学分'], 5);
  const iExam = idxOf(['期末成绩', '期末考试'], -1);
  const iOverall = target.headers.findIndex((h) => h.includes('总评') && !/补考|缓考/.test(h));
  const iResit = idxOf(['补考'], -1);
  const iFinal = idxOf(['最终'], -1);
  const iGpa = idxOf(['绩点'], -1);

  const out: GradeItem[] = [];
  for (const row of target.rows) {
    if (row.length < 7) continue;
    const courseName = row[iName] ?? '';
    if (!courseName || courseName === '课程名称') continue;
    const legacy = !target.headers.length;
    const resitVal = row[legacy && row.length >= 10 ? 7 : iResit];
    const finalVal = row[legacy ? (row.length >= 10 ? 8 : 7) : iFinal] ?? '';
    const gpaVal = row[legacy && row.length >= 9 ? row.length - 1 : iGpa] ?? '';
    out.push({
      ...(row[iSemester] ? { semester: row[iSemester] } : {}),
      ...(row[iCode] ? { courseCode: row[iCode] } : {}),
      ...(row[iSerial] ? { courseSerial: row[iSerial] } : {}),
      ...(iExam >= 0 ? { examScore: row[iExam] ?? '' } : {}),
      courseName,
      courseType: row[iType] ?? '',
      credit: row[iCredit] ?? '',
      overall: row[legacy ? 6 : iOverall] ?? '',
      resit: resitVal || '--',
      finalScore: finalVal,
      gpa: gpaVal,
    });
  }
  return out;
}

export function parseEamsUsualGrades(html: string): UsualGradeItem[] {
  const tables = extractHtmlTables(html);
  const target = tables.find((t) => t.rows.some((r) => r.length >= 7));
  if (!target) return [];
  const out: UsualGradeItem[] = [];
  for (const row of target.rows) {
    if (row.length < 7) continue;
    const courseName = row[3] ?? '';
    if (!courseName || courseName === '课程名称') continue;
    out.push({
      ...(row[0] ? { semester: row[0] } : {}),
      ...(row[1] ? { courseCode: row[1] } : {}),
      ...(row[2] ? { courseSerial: row[2] } : {}),
      courseName,
      courseType: row[4] ?? '',
      credit: row[5] ?? '',
      usualScore: row[6] ?? '',
    });
  }
  return out;
}

export function parseEamsGpa(html: string): GpaSummaryItem[] {
  const tables = extractHtmlTables(html);
  const target = tables.find(
    (t) =>
      t.headers.some((h) => h.includes('门数') || h.includes('平均绩点') || h.includes('总学分')) ||
      t.rows.some((r) => r.some((c) => c.includes('总计') || c.includes('在校汇总')))
  );
  if (!target) return [];
  const out: GpaSummaryItem[] = [];
  for (const row of target.rows) {
    if (row.length < 4) continue;
    const first = row[0] ?? '';
    const isTotal = first.includes('总') || first.includes('汇总') || row.length === 4;
    if (isTotal) {
      out.push({
        schoolYear: '总计',
        semester: '全部',
        courseCount: row[1] ?? '',
        totalCredits: row[2] ?? '',
        gpa: row[3] ?? '',
        isTotal: true,
      });
    } else if (row.length >= 5) {
      out.push({
        schoolYear: row[0] ?? '',
        semester: row[1] ?? '',
        courseCount: row[2] ?? '',
        totalCredits: row[3] ?? '',
        gpa: row[4] ?? '',
        isTotal: false,
      });
    }
  }
  return out;
}

export function parseEamsExams(html: string, examType: number): ExamItem[] {
  const tables = extractHtmlTables(html);
  const target = tables.find(
    (t) =>
      t.headers.some((h) => h.includes('考试日期') || h.includes('考试地点') || h.includes('座位')) ||
      t.rows.some((r) => r.length >= 7)
  );
  if (!target) return [];

  const headers = target.headers;
  const findCol = (preds: string[], fallback: number): number => {
    const idx = headers.findIndex((h) => preds.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };
  const hasHeaders = headers.length >= 6;
  const colCode = hasHeaders ? findCol(['课程序号', '课程代码', '编号'], 0) : 0;
  const colName = hasHeaders ? findCol(['课程名称', '课程'], 1) : 1;
  const colDate = hasHeaders ? findCol(['考试日期', '日期'], 2) : 2;
  const colTime = hasHeaders ? findCol(['考试时间', '时间'], 3) : 3;
  const colAddr = hasHeaders ? findCol(['考试地点', '考场', '教室'], 4) : 4;
  const seatHeaderIdx = hasHeaders ? headers.findIndex((h) => h.includes('座位')) : -1;
  const statusHeaderIdx = hasHeaders ? headers.findIndex((h) => h.includes('情况') || h.includes('状态')) : -1;

  const out: ExamItem[] = [];
  for (const row of target.rows) {
    if (row.length < 7) continue;
    const courseName = row[colName] ?? '';
    if (!courseName || courseName === '课程名称' || courseName.includes('没有考试')) continue;
    const seatIdx = seatHeaderIdx >= 0 ? seatHeaderIdx : row.length >= 8 ? 5 : -1;
    const statusIdx = statusHeaderIdx >= 0 ? statusHeaderIdx : row.length >= 8 ? 6 : 5;
    out.push({
      ...(row[colCode] ? { courseCode: row[colCode] } : {}),
      courseName,
      examType,
      examTypeName: EXAM_TYPE_NAMES[examType] ?? `类型${examType}`,
      date: row[colDate] ?? '',
      timeRange: (row[colTime] ?? '').replace(/\(.*?\)/g, '').trim(),
      address: row[colAddr] ?? '待安排',
      seat: seatIdx >= 0 ? (row[seatIdx] ?? '') : '',
      status: statusIdx >= 0 ? (row[statusIdx] ?? '') : '',
    });
  }
  return out;
}

export function parseEamsProfile(html: string): Record<string, string> {
  const tables = extractHtmlTables(html);
  const info: Record<string, string> = {};
  for (const t of tables) {
    for (const row of t.rows) {
      for (let i = 0; i + 1 < row.length; i += 2) {
        const key = (row[i] ?? '').replace(/[：:]+$/, '').trim();
        const val = (row[i + 1] ?? '').trim();
        if (key && val && key.length <= 24 && !key.includes('照片')) {
          info[key] = val;
        }
      }
    }
  }
  return info;
}

export function buildScheduleIcsEvents(
  courses: readonly CourseItem[],
  firstMondayIso: string
): IcsEvent[] {
  const firstMonday = parseIsoDate(firstMondayIso);
  if (firstMonday.getUTCDay() !== 1) {
    throw new AppError('input', `--start-date 必须是第 1 周的周一（收到 ${firstMondayIso}）`);
  }
  const events: IcsEvent[] = [];
  for (const c of courses) {
    for (const slot of c.slots) {
      const startInfo = UESTC_PERIOD_TIMES[slot.startSection - 1];
      const endInfo = UESTC_PERIOD_TIMES[slot.endSection - 1];
      if (!startInfo || !endInfo) continue;
      for (const week of c.weeks) {
        const offsetDays = (week - 1) * 7 + (slot.dayOfWeek - 1);
        const dt = addDaysUtc(firstMonday, offsetDays);
        const ymd = formatUtcYmd(dt);
        events.push({
          uidSeed: `${c.courseId}|${c.courseName}|${ymd}|${startInfo.start}|${endInfo.end}`,
          summary: c.courseName,
          location: c.room || '待定',
          description: `教师：${c.teacher || '未知'} | 课号：${c.courseId || '-'} | 第${week}周 第${slot.startSection}-${slot.endSection}节`,
          date: ymd,
          startTime: startInfo.start,
          endTime: endInfo.end,
        });
      }
    }
  }
  return events;
}

export function buildExamIcsEvents(exams: readonly ExamItem[]): {
  events: IcsEvent[];
  skippedUnparseable: number;
} {
  const events: IcsEvent[] = [];
  let skipped = 0;
  for (const ex of exams) {
    const dm = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(ex.date);
    const tm = /(\d{1,2}):(\d{2})\s*[-~至–—～]\s*(\d{1,2}):(\d{2})/.exec(ex.timeRange.replace(/：/g, ':'));
    if (!dm || !tm) {
      skipped++;
      continue;
    }
    const iso = `${dm[1]}-${dm[2]!.padStart(2, '0')}-${dm[3]!.padStart(2, '0')}`;
    const sh = Number.parseInt(tm[1]!, 10);
    const sm = Number.parseInt(tm[2]!, 10);
    const eh = Number.parseInt(tm[3]!, 10);
    const em = Number.parseInt(tm[4]!, 10);
    try {
      parseIsoDate(iso);
    } catch {
      skipped++;
      continue;
    }
    if (sh > 23 || sm > 59 || eh > 23 || em > 59 || eh * 60 + em <= sh * 60 + sm) {
      skipped++;
      continue;
    }
    const ymd = `${dm[1]}${dm[2]!.padStart(2, '0')}${dm[3]!.padStart(2, '0')}`;
    const startTime = `${tm[1]!.padStart(2, '0')}${tm[2]}`;
    const endTime = `${tm[3]!.padStart(2, '0')}${tm[4]}`;
    events.push({
      uidSeed: `exam|${ex.courseName}|${ymd}|${startTime}`,
      summary: `[${ex.examTypeName}] ${ex.courseName}`,
      location: `${ex.address}${ex.seat && ex.seat !== ex.address ? `（座位 ${ex.seat}）` : ''}`,
      description: `状态：${ex.status || '正常'} | 课程代码：${ex.courseCode ?? '-'}`,
      date: ymd,
      startTime,
      endTime,
    });
  }
  return { events, skippedUnparseable: skipped };
}

function checkEamsResponse(response: SafeResponse) {
  // A challenge can itself be served at a login URL. Never try a silent login for it.
  assertNotAntiBotChallenge(response, '本科教务系统 (EAMS)');
  if (looksUnauthenticated(response)) throw new AppError('unauthenticated', 'EAMS 会话已过期');
  if (response.status === 403) throw new AppError('security', '教务系统拒绝了本次查询（403），请到教务系统确认权限。');
  if (response.status !== 200) {
    throw new AppError('service', '教务系统暂时不可用（HTTP ' + response.status + '）');
  }
}

function needsUserAction(err: unknown) {
  return err instanceof AppError && ['captcha', 'unauthenticated', 'mfa_required', 'security'].includes(err.kind);
}

export class EamsService {
  private challenge?: { until: number; error: AppError; owner: string | undefined };

  private async read<T>(query: () => Promise<T>): Promise<T> {
    const owner = this.auth.getPrincipal();
    if (this.challenge && this.challenge.owner === owner && Date.now() < this.challenge.until) {
      throw this.challenge.error;
    }
    try {
      return await this.subsystems.withReadRetry('eams', query);
    } catch (error) {
      if (error instanceof AppError && error.kind === 'captcha' && error.details?.status === 202) {
        this.challenge = { owner, until: Date.now() + 60000, error };
      }
      throw error;
    }
  }

  private readonly http: SafeHttpClient;

  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    private readonly eamsBase = EAMS_BASE,
    httpClient?: SafeHttpClient
  ) {
    this.http = httpClient ?? auth.http;
  }

  private loadOwnAcademicCache(): AcademicCacheStore {
    const cache = this.auth.store.loadAcademicCache();
    const currentPrincipal = this.auth.getPrincipal();
    if (currentPrincipal && cache.principal && cache.principal !== currentPrincipal) {
      return { v: 1 };
    }
    return cache;
  }

  async listSemesters(seedValue = '183'): Promise<SemesterInfo[]> {
    const list = await this.read(async () => {
      const resp = await this.http.postForm(
        `${this.eamsBase}/dataQuery.action`,
        {
          tagId: 'semesterBar00000000000Semester',
          dataType: 'semesterCalendar',
          value: seedValue,
          empty: 'false',
        },
        { channel: 'campus' }
      );
      checkEamsResponse(resp);
      return parseSemestersLiteral(resp.body);
    });
    if (list.length > 0) {
      this.auth.setCachedSemesters(list);
    }
    return list;
  }

  private async resolveSemesterId(semesterId?: string): Promise<string> {
    if (semesterId && /^\d+$/.test(semesterId.trim())) {
      return semesterId.trim();
    }
    const cached = this.auth.getCachedSemesters();
    const list = cached ? cached.items : await this.listSemesters();
    if (semesterId) {
      const matched = list.find((s) => s.label === semesterId || s.id === semesterId);
      if (matched) return matched.id;
      // 缓存未命中时刷新一次远端学期表
      if (cached) {
        const fresh = await this.listSemesters();
        const freshMatch = fresh.find((s) => s.label === semesterId || s.id === semesterId);
        if (freshMatch) return freshMatch.id;
      }
      throw new AppError('input', `未找到学期：${semesterId}`, {
        hint: '请先运行 `uestc eams semesters` 查看可用学期编号',
      });
    }
    if (list.length === 0) {
      throw new AppError('schema_changed', '未能从教务系统发现任何可用学期');
    }
    // 按当前北京时间优先匹配正在进行的学年学期，避免误选系统已预建的下一未来学期
    const bjNow = new Date(Date.now() + 8 * 3600 * 1000);
    const y = bjNow.getUTCFullYear();
    const m = bjNow.getUTCMonth() + 1;
    const expectedLabel = m >= 8 ? `${y}-${y + 1}-1` : m === 1 ? `${y - 1}-${y}-1` : `${y - 1}-${y}-2`;
    const current = list.find((s) => s.label === expectedLabel);
    return current ? current.id : list[0]!.id;
  }

  async getSchedule(options: {
    preview?: boolean;
    requireResults?: boolean;
    activate?: boolean;
    semesterId?: string;
    icsPath?: string;
    xlsxPath?: string;
    startDate?: string;
    offline?: boolean;
    refresh?: boolean;
  } = {}): Promise<{
    semesterId: string;
    count: number;
    fromCache: boolean;
    syncedAt?: number;
    courses: CourseItem[];
    ics?: { file: string; events: number };
    xlsx?: { file: string; events: number };
  }> {
    if (options.offline && options.refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    const cache = selectAcademic(this.loadOwnAcademicCache(), options.semesterId);
    let semesterId = options.semesterId;
    let courses: CourseItem[] | undefined;
    let fromCache = false;
    let syncedAt: number | undefined;

    if (options.offline) {
      if (!cache.schedule) {
        throw new AppError('config', '本地尚无离线课表缓存', {
          hint: '请先运行 `uestc eams schedule --webvpn` 或 `uestc eams sync --webvpn` 同步一次课表',
        });
      }
      if (
        options.semesterId &&
        options.semesterId !== cache.schedule.semesterId &&
        options.semesterId !== cache.schedule.semesterLabel
      ) {
        throw new AppError(
          'input',
          `离线缓存仅包含学期 ${cache.schedule.semesterId}${cache.schedule.semesterLabel ? `（${cache.schedule.semesterLabel}）` : ''}，与请求的 --semester ${options.semesterId} 不匹配`
        );
      }
      semesterId = cache.schedule.semesterId;
      courses = cache.schedule.courses;
      fromCache = true;
      syncedAt = cache.schedule.syncedAt;
    } else {
      semesterId = await this.resolveSemesterId(options.semesterId);
      const cacheFresh =
        cache.schedule &&
        Date.now() - cache.schedule.syncedAt >= 0 &&
        Date.now() - cache.schedule.syncedAt < SCHEDULE_CACHE_TTL_MS;
      if (
        !options.refresh &&
        cacheFresh &&
        cache.schedule &&
        cache.schedule.semesterId === semesterId &&
        cache.schedule.courses.length > 0
      ) {
        courses = cache.schedule.courses;
        fromCache = true;
        syncedAt = cache.schedule.syncedAt;
      } else {
        courses = await this.read(async () => {
          const entry = await this.http.get(`${this.eamsBase}/courseTableForStd.action`, {
            channel: 'campus',
          });
          checkEamsResponse(entry);
          const ids = extractEamsStdIds(entry.body);
          const isWebVpn = this.http.useWebVpn;
          if (/^\d+$/.test(semesterId!)) {
            this.auth.cookies.setManual({
              name: 'semester.id',
              value: semesterId!,
              domain: isWebVpn ? WEBVPN_HOST : new URL(this.eamsBase).hostname,
              hostOnly: true,
              path: isWebVpn ? '/' : '/eams',
              secure: isWebVpn,
              httpOnly: false,
            });
          }
          const resp = await this.http.postForm(
            `${this.eamsBase}/courseTableForStd!courseTable.action`,
            {
              ignoreHead: '1',
              'setting.kind': 'std',
              startWeek: '',
              'semester.id': semesterId!,
              ids,
            },
            { channel: 'campus' }
          );
          checkEamsResponse(resp);
          return parseEamsSchedule(resp.body);
        });
        if (options.requireResults && !courses.length) throw new AppError('service', '未返回课程，已保留本地课表');
        syncedAt = Date.now();
        const semMeta = this.auth.getCachedSemesters()?.items.find((s) => s.id === semesterId);
        const principal = this.auth.getPrincipal();
        const latestCache = this.loadOwnAcademicCache();
        if (!options.preview) this.auth.store.saveAcademicCache(updateAcademic(latestCache, {
          v: 1,
          ...(principal ? { principal } : {}),
          schedule: {
            semesterId,
            ...(semMeta?.label ? { semesterLabel: semMeta.label } : {}),
            syncedAt,
            courses,
          },
        }, !options.semesterId || options.activate === true));
      }
    }

    let exportMeta: { file: string; events: number } | undefined;
    if (options.icsPath || options.xlsxPath) {
      let resolvedStartDate = options.startDate;
      if (!resolvedStartDate) {
        const cachedSem = this.auth.getCachedSemesters()?.items.find((s) => s.id === semesterId);
        const label = cachedSem?.label ?? cache.schedule?.semesterLabel;
        const lm = label ? /^(\d{4}-\d{4})-([12])$/.exec(label.trim()) : null;
        if (lm) {
          const termNum = lm[2] === '1' ? '第1学期' : '第2学期';
          const matchedTerm = UESTC_CALENDAR_REFERENCE.find(
            (t) => t.academicYear === lm[1] && t.semester.includes(termNum)
          );
          if (matchedTerm) {
            resolvedStartDate = matchedTerm.startDate;
          }
        }
      }
      if (!resolvedStartDate) {
        throw new AppError('input', '导出课表需要通过 --start-date YYYY-MM-DD 指定第 1 周周一日期');
      }
      const events = buildScheduleIcsEvents(courses, resolvedStartDate);
      const saved = writeCalendarFile(options, `UESTC 课表 (${semesterId})`, events);
      exportMeta = { file: saved, events: events.length };
    }

    return {
      semesterId: semesterId!,
      count: courses.length,
      fromCache,
      ...(syncedAt !== undefined ? { syncedAt } : {}),
      courses,
      ...(exportMeta ? (options.xlsxPath ? { xlsx: exportMeta } : { ics: exportMeta }) : {}),
    };
  }

  async getGrades(options: {
    semesterId?: string;
    all?: boolean;
    usual?: boolean;
  } = {}): Promise<{
    mode: 'semester' | 'all' | 'usual';
    semesterId?: string;
    count: number;
    items: GradeItem[] | UsualGradeItem[];
    summary?: GpaSummaryItem[];
  }> {
    if (options.all) {
      // Both tables belong to the same EAMS response. Keep the official term totals with the rows.
      const html = await this.gradeHistoryPage();
      const items = parseEamsGrades(html);
      return { mode: 'all', count: items.length, items, summary: parseEamsGpa(html) };
    }

    const semesterId = await this.resolveSemesterId(options.semesterId);
    if (options.usual) {
      const items = await this.read(async () => {
        const resp = await this.http.postForm(
          `${this.eamsBase}/teach/grade/usual/usual-grade-std!search.action`,
          { 'semester.id': semesterId },
          { channel: 'campus' }
        );
        checkEamsResponse(resp);
        return parseEamsUsualGrades(resp.body);
      });
      return { mode: 'usual', semesterId, count: items.length, items };
    }

    const items = await this.read(async () => {
      const resp = await this.http.get(
        `${this.eamsBase}/teach/grade/course/person!search.action?semesterId=${encodeURIComponent(semesterId)}&projectType=`,
        { channel: 'campus' }
      );
      checkEamsResponse(resp);
      return parseEamsGrades(resp.body);
    });
    return { mode: 'semester', semesterId, count: items.length, items };
  }

  private async gradeHistoryPage(): Promise<string> {
    return this.read(async () => {
      const resp = await this.http.get(
        `${this.eamsBase}/teach/grade/course/person!historyCourseGrade.action?projectType=MAJOR`,
        { channel: 'campus' }
      );
      checkEamsResponse(resp);
      return resp.body;
    });
  }

  async getGpa(): Promise<{ items: GpaSummaryItem[] }> {
    return { items: parseEamsGpa(await this.gradeHistoryPage()) };
  }

  async getExams(options: {
    preview?: boolean;
    requireResults?: boolean;
    activate?: boolean;
    semesterId?: string;
    examType?: '1' | '2' | '3' | '4' | 'all';
    icsPath?: string;
    xlsxPath?: string;
    offline?: boolean;
    refresh?: boolean;
  } = {}): Promise<{
    semesterId: string;
    count: number;
    fromCache: boolean;
    syncedAt?: number;
    exams: ExamItem[];
    ics?: { file: string; events: number; skippedUnparseable: number };
    xlsx?: { file: string; events: number; skippedUnparseable: number };
  }> {
    if (options.offline && options.refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    const requestedType = options.examType ?? '1';
    const cache = selectAcademic(this.loadOwnAcademicCache(), options.semesterId, options.offline ? options.examType : requestedType);
    let semesterId = options.semesterId;
    let exams: ExamItem[] | undefined;
    let fromCache = false;
    let syncedAt: number | undefined;

    if (options.offline) {
      if (!cache.exams) {
        throw new AppError('config', '本地尚无离线考表缓存', {
          hint: '请先运行 `uestc eams exams --webvpn` 或 `uestc eams sync --webvpn` 同步一次考表',
        });
      }
      if (options.semesterId && options.semesterId !== cache.exams.semesterId &&
          !(cache.schedule?.semesterLabel === options.semesterId && cache.schedule.semesterId === cache.exams.semesterId)) {
        throw new AppError(
          'input',
          `离线考表缓存仅包含学期 ${cache.exams.semesterId}，与请求的 --semester ${options.semesterId} 不匹配`
        );
      }
      if (options.examType && options.examType !== cache.exams.examType) {
        throw new AppError(
          'input',
          `离线考表缓存类型为 ${cache.exams.examType}，与请求的 --type ${options.examType} 不匹配`
        );
      }
      semesterId = cache.exams.semesterId;
      exams = cache.exams.exams;
      fromCache = true;
      syncedAt = cache.exams.syncedAt;
    } else {
      semesterId = await this.resolveSemesterId(options.semesterId);
      const examTtl =
        cache.exams && cache.exams.exams.length > 0 ? EXAMS_CACHE_TTL_MS : EMPTY_EXAMS_CACHE_TTL_MS;
      const examCacheFresh =
        cache.exams &&
        Date.now() - cache.exams.syncedAt >= 0 &&
        Date.now() - cache.exams.syncedAt < examTtl;
      if (
        !options.refresh &&
        examCacheFresh &&
        cache.exams &&
        cache.exams.semesterId === semesterId &&
        cache.exams.examType === requestedType
      ) {
        exams = cache.exams.exams;
        fromCache = true;
        syncedAt = cache.exams.syncedAt;
      } else {
        // 默认仅查期末考试（type=1），避免无故 4 连发触发教务限流；显式 --type all 时按礼貌间隔查询 1..4
        const types =
          requestedType === 'all' ? [1, 2, 3, 4] : [Number.parseInt(requestedType, 10)];

        exams = await this.read(async () => {
          const all: ExamItem[] = [];
          for (let i = 0; i < types.length; i++) {
            if (i > 0) {
              await new Promise((r) => setTimeout(r, 350));
            }
            const t = types[i]!;
            const resp = await this.http.get(
              `${this.eamsBase}/stdExamTable!examTable.action?examType.id=${t}&semester.id=${encodeURIComponent(semesterId!)}`,
              { channel: 'campus' }
            );
            checkEamsResponse(resp);
            all.push(...parseEamsExams(resp.body, t));
          }
          return all;
        });
        if (options.requireResults && !exams.length) throw new AppError('service', '未返回考试，已保留本地考表');
        syncedAt = Date.now();
        const principal = this.auth.getPrincipal();
        const latestCache = this.loadOwnAcademicCache();
        if (!options.preview) this.auth.store.saveAcademicCache(updateAcademic(latestCache, {
          v: 1,
          ...(principal ? { principal } : {}),
          exams: {
            semesterId,
            examType: requestedType,
            syncedAt,
            exams,
          },
        }, !options.semesterId || options.activate === true));
      }
    }

    let exportMeta: { file: string; events: number; skippedUnparseable: number } | undefined;
    if (options.icsPath || options.xlsxPath) {
      const built = buildExamIcsEvents(exams);
      const saved = writeCalendarFile(options, `UESTC 考表 (${semesterId})`, built.events);
      exportMeta = {
        file: saved,
        events: built.events.length,
        skippedUnparseable: built.skippedUnparseable,
      };
    }

    return {
      semesterId: semesterId!,
      count: exams.length,
      fromCache,
      ...(syncedAt !== undefined ? { syncedAt } : {}),
      exams,
      ...(exportMeta ? (options.xlsxPath ? { xlsx: exportMeta } : { ics: exportMeta }) : {}),
    };
  }

  /**
   * 一键同步当前学期的学期列表、课表与所选类型考表到本地加密缓存，后续支持离线毫秒级查询。
   */
  async syncAcademicCache(semesterId?: string, examType: '1' | '2' | '3' | '4' | 'all' = 'all'): Promise<{
    semesterId: string;
    semestersCount: number;
    coursesSynced: number;
    examsSynced: number;
    warnings: string[];
  }> {
    const warnings: string[] = [];
    let semestersCount = this.auth.getCachedSemesters()?.items.length ?? 0;
    let listSemFailed = false;
    try {
      const list = await this.listSemesters();
      semestersCount = list.length;
    } catch (err) {
      if (needsUserAction(err)) throw err;
      listSemFailed = true;
      warnings.push(`学期表同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
    if (listSemFailed && !semesterId && !this.auth.getCachedSemesters()) {
      return {
        semesterId: '',
        semestersCount,
        coursesSynced: 0,
        examsSynced: 0,
        warnings,
      };
    }
    const targetSem = await this.resolveSemesterId(semesterId);
    let coursesSynced = 0;
    let examsSynced = 0;
    try {
      const s = await this.getSchedule({ semesterId: targetSem, refresh: true, activate: !semesterId });
      coursesSynced = s.count;
    } catch (err) {
      if (needsUserAction(err)) throw err;
      warnings.push(`课表同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
    await new Promise((r) => setTimeout(r, 800));
    try {
      const e = await this.getExams({ semesterId: targetSem, examType, refresh: true, activate: !semesterId });
      examsSynced = e.count;
    } catch (err) {
      if (!coursesSynced && needsUserAction(err)) throw err;
      warnings.push(`考表同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
    return {
      semesterId: targetSem,
      semestersCount,
      coursesSynced,
      examsSynced,
      warnings,
    };
  }

  async getProfile(): Promise<{ profile: Record<string, string> }> {
    const profile = await this.read(async () => {
      const resp = await this.http.get(`${this.eamsBase}/stdDetail.action`, {
        channel: 'campus',
      });
      checkEamsResponse(resp);
      return parseEamsProfile(resp.body);
    });
    return { profile };
  }

  private readonly roomSchedule = new RoomSchedule();
  private readonly studentLoans = new StudentLoans();

  async queryFreeClassrooms(options: {
    date?: string;
    campusId?: string;
    buildingId?: string;
    sections?: string;
  } = {}): Promise<{
    date: string;
    queryUrl: string;
    classrooms: Array<Record<string, string>>;
    note?: string;
    examNotice?: { title: string; url: string };
  }> {
    const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const date = options.date ?? today;
    const day = parseIsoDate(date);
    if (![options.campusId, options.buildingId].every(id => !id || /^\d{1,10}$/.test(id)))
      throw new AppError('input', '校区或楼栋编号无效');

    let timeBegin = 1;
    let timeEnd = 2;
    if (options.sections) {
      const sm = /^(\d{1,2})(?:\s*[-~]\s*(\d{1,2}))?$/.exec(options.sections.trim());
      if (!sm) {
        throw new AppError('input', `--sections 格式应为 <节次> 或 <开始>-<结束>（1-12），收到：${options.sections}`);
      }
      timeBegin = Number.parseInt(sm[1]!, 10);
      timeEnd = sm[2] ? Number.parseInt(sm[2], 10) : timeBegin;
      if (timeBegin < 1 || timeBegin > 12 || timeEnd < 1 || timeEnd > 12 || timeBegin > timeEnd) {
        throw new AppError('input', `--sections 节次范围须在 1-12 且开始不大于结束，收到：${options.sections}`);
      }
    }

    const cache = this.loadOwnAcademicCache();
    const { currentTerm, currentWeek } = new CampusLifeService(this.auth, this.subsystems).getCalendar({
      nowDate: day,
      overrides: cache.calendar ?? [],
    });
    const filter = async (
      owner: string | undefined, classrooms: Record<string, string>[], prefix: string, semester?: string
    ) => {
      const sameAccount = () => {
        if (this.auth.getPrincipal() !== owner) throw new AppError('input', '账号已切换，请重新查询。');
      };
      sameAccount();
      const loans = owner ? await this.studentLoans.get(owner, async page => {
        sameAccount();
        const response = await this.http.postForm(
          this.eamsBase + '/classroom/apply/student-activity!search.action',
          { pageNo: String(page), pageSize: '100' },
          { channel: 'campus', timeoutMs: 5000 }
        );
        checkEamsResponse(response);
        return response.body;
      }) : { items: [], complete: false };
      sameAccount();
      // A newer snapshot of one exam type supersedes that part of a previous "all" snapshot.
      const fresh = this.loadOwnAcademicCache();
      const label = currentTerm && labelOf(currentTerm);
      const papers = [fresh.exams, ...(fresh.papers ?? [])]
        .filter((p): p is Exams => !!owner && fresh.principal === owner && !!p &&
          (!semester || p.semesterId === semester || p.semesterId === label))
        .sort((a, b) => b.syncedAt - a.syncedAt);
      const seen = new Set<string>();
      const exams: ExamItem[] = [];
      for (const paper of papers) {
        for (const type of paper.examType === 'all' ? ['1', '2', '3', '4'] : [paper.examType]) {
          const key = (semester ?? paper.semesterId) + '/' + type;
          if (seen.has(key)) continue;
          seen.add(key);
          for (const exam of paper.exams) {
            if (String(exam.examType) !== type || /取消|作废/.test(exam.status)) continue;
            exams.push({ ...exam, date: exam.date.replace(/[年月]/g, '-') });
          }
        }
      }
      const events = papers.length ? buildExamIcsEvents(exams).events : undefined;
      const result = excludeOccupancy(classrooms, date, currentWeek, timeBegin, timeEnd, events, loans);
      return { ...result, note: prefix + result.note };
    };

    // The student loan form has a minimum booking date and does not describe today's occupancy.
    // The campus-wide course list covers today. EAMS building IDs only exist on the separate
    // permissioned room search, so never drop an explicit building constraint or retry a 403.
    if (!options.buildingId) {
      if (!currentTerm || !currentWeek)
        throw new AppError('input', '该日期不在已知教学周内，请选择学期内的日期或校正校历。');
      const term = currentTerm.academicYear + '学年' + currentTerm.semester.slice(0, 4);
      const queryUrl = this.eamsBase + '/publicSearch.action';
      return this.read(async () => {
        const owner = this.auth.getPrincipal();
        const result = await this.roomSchedule.query(
          { date, term, week: currentWeek, weekday: day.getUTCDay() || 7 },
          owner, options.campusId ?? '', timeBegin, timeEnd, async (params) => {
            if (this.auth.getPrincipal() !== owner) throw new AppError('input', '账号已切换，请重新查询。');
            const response = params
              ? await this.http.postForm(this.eamsBase + '/publicSearch!search.action', params, { channel: 'campus' })
              : await this.http.get(queryUrl, { channel: 'campus' });
            checkEamsResponse(response);
            return response.body;
          }
        );
        return { date, queryUrl, ...(await filter(owner, result.classrooms, result.note, result.semester)) };
      });
    }

    return this.read(async () => {
      const owner = this.auth.getPrincipal();
      const params = new URLSearchParams({
        'classroom.campus.id': options.campusId ?? '',
        'classroom.building.id': options.buildingId ?? '',
        dateBegin: date,
        dateEnd: date,
        timeBegin: String(timeBegin),
        timeEnd: String(timeEnd),
      });
      const url = `${this.eamsBase}/classroom/apply/free!search.action`;
      const resp = await this.http.postForm(url, params, { channel: 'campus' });
      if (resp.status === 403) {
        throw new AppError('security', '教务系统未允许按楼栋编号查询（403）。请清空楼栋编号，按楼名筛选未排课教室。');
      }
      checkEamsResponse(resp);
      const tables = extractHtmlTables(resp.body);
      const target = tables.find((t) => t.headers.some((h) => h.includes('教室') || h.includes('容量')));
      if (!target) {
        return {
          date,
          queryUrl: url,
          classrooms: [],
          note: '教务系统未返回可识别的教室表，暂时无法核实空闲情况。',
        };
      }
      const classrooms = target.rows.map((row) => {
        const rec: Record<string, string> = {};
        for (let i = 0; i < row.length; i++) {
          const header = target.headers[i] || `col_${i + 1}`;
          rec[header] = row[i] ?? '';
        }
        return rec;
      });
      return { date, queryUrl: url, ...(await filter(owner, classrooms, '按教务楼栋编号查询。')) };
    });
  }
}

export function extractPlainTextPreview(html: string, maxLen = 200): string {
  return sanitizeExternalText(stripHtmlTags(html), maxLen);
}
