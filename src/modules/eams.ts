import { examDay, isActiveExam } from './examData.js';
import type { EamsElectLogItem } from './elect-results.js';
import { reconcileElections, type ElectionTable } from './elect-schedules.js';
export type { EamsElectLogItem } from './elect-results.js';
import type { UestcAuth } from '../auth/idas.js';
import {
  assertNotAntiBotChallenge,
  looksUnauthenticated,
  type SubsystemManager,
} from '../auth/subsystem.js';
import type { AcademicCacheStore } from '../core/config.js';
import { AppError, http202Outcome, type Http202Outcome } from '../core/errors.js';
import type { SafeHttpClient, SafeResponse } from '../core/http.js';
import {
  decodeHtmlEntities,
  extractHtmlTables,
  parseAttributes,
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
      const parts = inner.split(/[,，]/).map((p) => p.trim());
      // A rendered EAMS cell can contain multiple comma-separated week ranges before the room.
      let firstRoom = 1;
      while (firstRoom < parts.length - 1 && /^[单双连]?\d{1,2}(?:-\d{1,2})?周?$/.test(parts[firstRoom]!)) firstRoom++;
      const rawWeeks = parts.slice(0, firstRoom).join(',');
      const room = sanitizeExternalText(parts.slice(firstRoom).join(', ') || '待定', 120);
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

const noExamRows = /^(?:未安排考试|(?:暂无|没有|无)(?:考试安排|考试记录|考试|符合条件的记录|数据|记录))[。！!]?$/;

// An unknown page must never look like a valid empty exam category during sync.
export function parseEamsExams(html: string, examType: number, strict = false): ExamItem[] {
  const invalid = (): ExamItem[] => {
    if (strict) throw new AppError('service', '未识别完整的考试安排，已保留本地考表');
    return [];
  };
  if (noExamRows.test(stripHtmlTags(html))) return [];
  const tables = extractHtmlTables(html);
  const name = (h: string) => /课程名称|^课程$/.test(h);
  // Some EAMS tables put the week, date and time range under 考试安排.
  // Prefer a dedicated time column when both headings are present.
  const timeColumn = (cells: string[]) => {
    const index = cells.findIndex(h => /考试时间|^时间$/.test(h));
    return index >= 0 ? index : cells.indexOf('考试安排');
  };
  const legacyDate = (s = '') => !!examDay(s) || /^(待定|未安排)$/.test(s);
  const target = tables.find(t => {
    const header = t.headers.length ? t.headers : t.rows[0];
    return header?.some(name) && header.some(h => /考试日期|^日期$/.test(h)) &&
      timeColumn(header) >= 0;
  }) ?? tables.find(t => !t.headers.length && t.rows.some(r => r.length >= 7 && legacyDate(r[2])));
  if (!target) return invalid();
  const { headers, rows } = target;
  if (!headers.length && rows[0]?.some(name)) headers.push(...rows.shift()!);
  const named = headers.length > 0;
  const col = (re: RegExp, fallback: number) => named ? headers.findIndex(h => re.test(h)) : fallback;
  const code = col(/课程序号|课程代码|编号/, 0);
  const title = named ? headers.findIndex(name) : 1;
  const date = col(/考试日期|^日期$/, 2);
  const time = named ? timeColumn(headers) : 3;
  const room = col(/考试地点|考场|教室/, 4);
  if (title < 0 || date < 0 || time < 0) return invalid();
  const out: ExamItem[] = [];
  for (const row of rows) {
    const text = row.join('').trim();
    if (!text || noExamRows.test(text)) continue;
    const courseName = row[title];
    const day = examDay(row[date]);
    if (!courseName || (named ? row.length !== headers.length : row.length < 7 || !legacyDate(row[date]))) {
      return invalid();
    }
    if (strict && !day && !/^(待定|待安排|未安排|待通知|--?)$/.test(row[date] ?? '')) return invalid();
    const seat = col(/座位/, row.length >= 8 ? 5 : -1);
    const status = col(/情况|状态/, row.length >= 8 ? 6 : 5);
    out.push({
      ...(row[code] ? { courseCode: row[code] } : {}),
      courseName,
      examType,
      examTypeName: EXAM_TYPE_NAMES[examType] ?? '类型' + examType,
      date: day || row[date] || '',
      timeRange: (row[time] ?? '').replace(/\(.*?\)/g, '').trim(),
      address: row[room] || '待安排',
      seat: row[seat] ?? '',
      status: row[status] ?? '',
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
    if (!isActiveExam(ex)) continue;
    const iso = examDay(ex.date);
    const tm = /(\d{1,2}):(\d{2})\s*[-~至–—～]\s*(\d{1,2}):(\d{2})/.exec(ex.timeRange.replace(/：/g, ':'));
    if (!iso || !tm) {
      skipped++;
      continue;
    }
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
    const ymd = iso.replace(/-/g, '');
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

export function stopsAcademicBatch(err: unknown) {
  return err instanceof AppError && (http202Outcome(err) !== undefined ||
    ['captcha', 'unauthenticated', 'mfa_required', 'security'].includes(err.kind));
}

export class EamsService {
  private pausedRead?: { until: number; error: AppError; owner: string | undefined };

  private async read<T>(query: () => Promise<T>): Promise<T> {
    const owner = this.auth.getPrincipal();
    if (this.pausedRead && this.pausedRead.owner === owner && Date.now() < this.pausedRead.until) {
      throw this.pausedRead.error;
    }
    try {
      return await this.subsystems.withReadRetry('eams', query);
    } catch (error) {
      if (error instanceof AppError && http202Outcome(error)) {
        this.pausedRead = { owner, until: Date.now() + 60000, error };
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
    signal?: AbortSignal;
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
          options.signal?.throwIfAborted();
          const entry = await this.http.get(`${this.eamsBase}/courseTableForStd.action`, {
            channel: 'campus', ...(options.signal ? { signal: options.signal } : {}),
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
            { channel: 'campus', ...(options.signal ? { signal: options.signal } : {}) }
          );
          checkEamsResponse(resp);
          const parsed = parseEamsSchedule(resp.body);
          const markers = resp.body.match(/activity\s*=\s*new\s+TaskActivity\s*\(/g)?.length ?? 0;
          if ((markers > 0 && markers !== parsed.length) ||
              parsed.some(c => !c.weeks.length || c.slots.some(s => s.dayOfWeek > 7)) ||
              (!parsed.length && !/^(?:暂无|没有|无)(?:课程安排|课程|数据|记录)[。！!]?$/.test(stripHtmlTags(resp.body)))) {
            throw new AppError('service', '未识别完整的课程安排，已保留本地课表');
          }
          return parsed;
        });
        syncedAt = Date.now();
        const semMeta = this.auth.getCachedSemesters()?.items.find((s) => s.id === semesterId);
        const principal = this.auth.getPrincipal();
        const latestCache = this.loadOwnAcademicCache();
        if (!courses.length && (options.requireResults ||
            [latestCache.schedule, ...(latestCache.schedules ?? [])].some(s => s && s.semesterId === semesterId && s.courses.length))) {
          throw new AppError('service', '未返回课程，已保留本地课表');
        }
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
            all.push(...parseEamsExams(resp.body, t, true));
          }
          return all;
        });
        if (options.requireResults && !exams.length) throw new AppError('service', '未返回考试，已保留本地考表');
        syncedAt = Date.now();
        const principal = this.auth.getPrincipal();
        const latestCache = this.loadOwnAcademicCache();
        for (const t of types) {
          if (exams.some(e => e.examType === t)) continue;
          const prior = [latestCache.exams, ...(latestCache.papers ?? [])]
            .filter((p): p is Exams => !!p && p.semesterId === semesterId &&
              (p.examType === 'all' || p.examType === String(t)))
            .sort((a, b) => b.syncedAt - a.syncedAt)[0];
          if ((!options.preview || options.requireResults) && prior?.exams.some(e => e.examType === t)) {
            throw new AppError('service', (EXAM_TYPE_NAMES[t] || '考试') + '返回空表，已保留本地考表');
          }
        }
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
    http202?: Http202Outcome;
  }> {
    const warnings: string[] = [];
    let http202: Http202Outcome | undefined;
    let semestersCount = this.auth.getCachedSemesters()?.items.length ?? 0;
    let listSemFailed = false;
    try {
      const list = await this.listSemesters();
      semestersCount = list.length;
    } catch (err) {
      if (stopsAcademicBatch(err)) throw err;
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
      const s = await this.getSchedule({ semesterId: targetSem, refresh: true, requireResults: true, activate: !semesterId });
      coursesSynced = s.count;
    } catch (err) {
      if (stopsAcademicBatch(err)) throw err;
      warnings.push(`课表同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
    await new Promise((r) => setTimeout(r, 800));
    try {
      const e = await this.getExams({ semesterId: targetSem, examType, refresh: true, requireResults: true, activate: !semesterId });
      examsSynced = e.count;
    } catch (err) {
      if (!coursesSynced && stopsAcademicBatch(err)) throw err;
      http202 = http202Outcome(err);
      warnings.push(`考表同步失败：${err instanceof Error ? err.message : String(err)}`);
    }
    return {
      semesterId: targetSem,
      semestersCount,
      coursesSynced,
      examsSynced,
      warnings,
      ...(http202 ? { http202 } : {}),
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
            if (String(exam.examType) !== type || !isActiveExam(exam)) continue;
            exams.push(exam);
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

  async getPlanCompletion(): Promise<{
    summary: EamsPlanSummary;
    groups: EamsPlanGroup[];
    courses: EamsPlanCourse[];
    groupCount: number;
    courseCount: number;
  }> {
    return this.read(async () => {
      const resp = await this.http.get(`${this.eamsBase}/myPlanCompl.action`, {
        channel: 'campus',
      });
      checkEamsResponse(resp);
      const parsed = parseEamsPlanCompletion(resp.body);
      if (!parsed.summary.studentId && !parsed.groups.length && !parsed.courses.length) {
        throw new AppError('schema_changed', '未能解析培养方案完成情况页面，教务页面结构可能已变更');
      }
      return {
        ...parsed,
        groupCount: parsed.groups.length,
        courseCount: parsed.courses.length,
      };
    });
  }

  async searchPublicCourses(options: {
    signal?: AbortSignal;
    keyword?: string;
    teacher?: string;
    campusId?: string;
    weekday?: number;
    semesterId?: string;
    page?: number;
    pageSize?: number;
  } = {}): Promise<{
    semesterId: string;
    page: number;
    pageSize: number;
    total: number;
    count: number;
    items: EamsPublicCourseItem[];
    campuses: Array<{ id: string; label: string }>;
  }> {
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    if (!Number.isInteger(page) || page < 1 || page > 25) {
      throw new AppError('input', 'page 必须为 1 至 25 的整数');
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
      throw new AppError('input', 'pageSize 必须为 1 至 50 的整数');
    }
    if (options.weekday !== undefined && (!Number.isInteger(options.weekday) || options.weekday < 1 || options.weekday > 7)) {
      throw new AppError('input', 'weekday 必须为 1 至 7 的整数');
    }
    if (options.campusId && !/^\d{1,10}$/.test(options.campusId)) {
      throw new AppError('input', 'campusId 必须为纯数字编号');
    }
    if (options.semesterId && !/^\d{1,10}$/.test(options.semesterId)) {
      throw new AppError('input', 'semesterId 必须为纯数字编号');
    }

    // Route selection and sign-in may be shared. Only cancel this search's own reads.
    options.signal?.throwIfAborted();
    const request = { channel: 'campus' as const, ...(options.signal ? { signal: options.signal } : {}) };
    return this.read(async () => {
      const menuResp = await this.http.get(`${this.eamsBase}/publicSearch.action`, request);
      checkEamsResponse(menuResp);
      const semesters = parseSelectOptions(menuResp.body, 'semester.id');
      const campuses = parseSelectOptions(menuResp.body, 'lesson.campus.id').map(({ id, label }) => ({ id, label }));
      const resolvedSemester = options.semesterId
        ? semesters.find((s) => s.id === options.semesterId)?.id
        : semesters.find((s) => s.selected)?.id || semesters[0]?.id;
      if (!resolvedSemester) {
        throw new AppError(
          options.semesterId ? 'input' : 'schema_changed',
          options.semesterId ? `全校开课查询中未找到学期编号：${options.semesterId}` : '全校开课查询页面未返回学期列表'
        );
      }

      const params = new URLSearchParams({
        'lesson.semester.id': resolvedSemester,
        pageNo: String(page),
        pageSize: String(pageSize),
      });
      if (options.keyword?.trim()) params.set('lesson.course.name', options.keyword.trim().slice(0, 80));
      if (options.teacher?.trim()) params.set('teacher.name', options.teacher.trim().slice(0, 40));
      if (options.campusId) params.set('lesson.campus.id', options.campusId);
      if (options.weekday !== undefined) params.set('fake.time.weekday', String(options.weekday));

      const resp = await this.http.postForm(`${this.eamsBase}/publicSearch!search.action`, params, request);
      checkEamsResponse(resp);

      const table = extractHtmlTables(resp.body.replace(/<br\s*\/?>/gi, ' | ')).find(
        (t) => t.headers.includes('课程名称') || t.headers.includes('上课时间')
      );
      if (!table && /\.fillEmpty\([^)]*没有查询结果/.test(resp.body)) {
        return { semesterId: resolvedSemester, page, pageSize, total: 0, count: 0, items: [], campuses };
      }
      if (!table) {
        throw new AppError('schema_changed', '未能解析全校开课查询结果表');
      }

      const info = /\.pageInfo\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(resp.body);
      const total = info ? Number(info[3]) : table.rows.length;
      const idx = (name: string) => table.headers.findIndex((h) => h.includes(name));
      const noIdx = idx('课程序号');
      const codeIdx = idx('课程代码');
      const nameIdx = idx('课程名称');
      const creditIdx = idx('学分');
      const teacherIdx = idx('教师');
      const campusIdx = idx('校区');
      const deptIdx = idx('开课院系');
      const timeIdx = idx('上课时间');
      const roomIdx = idx('上课地点');

      // Applicant counts and actual enrolment are distinct. Only use unambiguous headers.
      const exactColumn=(pattern:RegExp)=>table.headers.findIndex(h=>pattern.test(h.replace(/\s+/g,'')));
      const capacity=exactColumn(/^(?:容量|课程容量|班级容量|人数上限|限选人数)$/);
      const applicants=exactColumn(/^(?:申请人数|报名人数|选课申请人数)$/);
      const enrolled=exactColumn(/^(?:已选人数|已选中人数|已选课人数)$/);
      const count=(row:string[],i:number)=>i>=0 && /^\d{1,6}$/.test(row[i]?.trim()??'') ? row[i]!.trim() : '';
      const items: EamsPublicCourseItem[] = table.rows.map((row) => ({
        ...(count(row,capacity)?{capacity:count(row,capacity)}:{}),
        ...(count(row,applicants)?{applicants:count(row,applicants)}:{}),
        ...(count(row,enrolled)?{enrolled:count(row,enrolled)}:{}),
        courseNo: noIdx >= 0 ? row[noIdx] ?? '' : '',
        courseCode: codeIdx >= 0 ? row[codeIdx] ?? '' : '',
        courseName: nameIdx >= 0 ? row[nameIdx] ?? '' : '',
        credits: creditIdx >= 0 ? row[creditIdx] ?? '' : '',
        teacher: teacherIdx >= 0 ? row[teacherIdx] ?? '' : '',
        campus: campusIdx >= 0 ? row[campusIdx] ?? '' : '',
        department: deptIdx >= 0 ? row[deptIdx] ?? '' : '',
        schedule: timeIdx >= 0 ? row[timeIdx] ?? '' : '',
        room: roomIdx >= 0 ? row[roomIdx] ?? '' : '',
      }));

      return {
        semesterId: resolvedSemester,
        page,
        pageSize,
        total,
        count: items.length,
        items,
        campuses,
      };
    });
  }

  async getEvaluationStatus(options: { semesterId?: string } = {}): Promise<{
    semesterId: string;
    open: boolean;
    message: string;
    total: number;
    pendingCount: number;
    completedCount: number;
    items: EamsEvalItem[];
  }> {
    if (options.semesterId && !/^\d{1,10}$/.test(options.semesterId)) {
      throw new AppError('input', 'semesterId 必须为纯数字编号');
    }
    return this.read(async () => {
      const semesterId = await this.resolveSemesterId(options.semesterId);
      const resp = await this.http.postForm(
        `${this.eamsBase}/evaluate!search.action?language=zh`,
        { 'semester.id': semesterId },
        { channel: 'campus' }
      );
      checkEamsResponse(resp);
      return parseEamsEvaluation(resp.body, semesterId);
    });
  }

  async getTextbooks(): Promise<{
    open: boolean;
    message: string;
    count: number;
    items: EamsTextbookItem[];
  }> {
    return this.read(async () => {
      const resp = await this.http.get(`${this.eamsBase}/stdTextbookOrderLine.action`, {
        channel: 'campus',
      });
      checkEamsResponse(resp);
      return parseEamsTextbooks(resp.body);
    });
  }

  private async electLogPage(semesterId: string, page: number, signal?: AbortSignal) {
    return this.read(async () => {
      signal?.throwIfAborted();
      const resp = await this.http.postForm(
        `${this.eamsBase}/stdElectLog!search.action`,
        { 'semester.id': semesterId, pageNo: String(page), pageSize: '50' },
        { channel: 'campus', ...(signal ? { signal } : {}) }
      );
      checkEamsResponse(resp);
      const items = parseEamsElectLogs(resp.body, this.auth.getPrincipal());
      const info = /\.pageInfo\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(resp.body);
      const range = info ? null : /(\d+)\s*[-–]\s*(\d+)\s+of\s+(\d+)/i.exec(stripHtmlTags(resp.body));
      const start = info ? (Number(info[1]) - 1) * Number(info[2]) : range ? Number(range[1]) - 1 : 0;
      const total = info ? Number(info[3]) : range ? Number(range[3]) : items.length;
      return { items, start, total };
    });
  }

  async getElectLogs(options: { semesterId?: string } = {}) {
    if (options.semesterId && !/^\d{1,10}$/.test(options.semesterId)) {
      throw new AppError('input', 'semesterId 必须为纯数字编号');
    }
    const semesterId = await this.resolveSemesterId(options.semesterId);
    const { items } = await this.electLogPage(semesterId, 1);
    return { semesterId, count: items.length, items };
  }

  private electionCache?: { owner: string; checkedAt: number; tables: ElectionTable[]; catalogRead: boolean };

  private async electionSchedules(semesterId: string, owner: string, check: () => void,
                                  reuse: boolean, signal?: AbortSignal) {
    const recent = this.electionCache;
    const age = recent ? Date.now() - recent.checkedAt : -1;
    if (reuse && recent?.owner === owner && age >= 0 && age < 3 * 60_000 &&
        recent.tables.some(t => t.semesterId === semesterId)) return recent;

    let terms = this.auth.getCachedSemesters()?.items;
    if (!terms?.length) {
      try {
        terms = await this.listSemesters();
      } catch (error) {
        check();
        if (stopsAcademicBatch(error) || (error instanceof AppError && /HTTP 429/.test(error.message))) throw error;
        terms = this.auth.getCachedSemesters(Infinity)?.items;
      }
    }
    const ids = new Map<string, string>();
    for (const term of terms || []) {
      if (/^\d{1,10}$/.test(term.id)) ids.set(term.id,term.label);
    }
    const catalogRead = ids.has(semesterId);
    if (!catalogRead) ids.set(semesterId, semesterId);
    const tables: ElectionTable[] = [];
    // Sequential previews keep the portal's term selection consistent and never
    // replace the dashboard's active timetable. Only retain fields needed here.
    for (const [id,label] of ids) {
      check();
      let courses: ElectionTable['courses'] = null;
      try {
        const table = await this.getSchedule({ semesterId:id, preview:true, refresh:true,
          ...(signal ? {signal} : {}) });
        check();
        if (table.semesterId === id && !table.fromCache && table.courses.length) {
          courses = table.courses.map(({courseId,courseName,teacher,room}) => ({courseId,courseName,teacher,room}));
        }
      } catch (error) {
        check();
        if (stopsAcademicBatch(error) || (error instanceof AppError && /HTTP 429/.test(error.message))) throw error;
      }
      tables.push({semesterId:id,label,courses});
    }
    check();
    this.electionCache = {owner,checkedAt:Date.now(),tables,catalogRead};
    return this.electionCache;
  }

  async getElectResults(options: { semesterId?: string; signal?: AbortSignal; reuseSchedules?: boolean } = {}) {
    const owner = this.auth.getPrincipal();
    options.signal?.throwIfAborted();
    if (!owner) throw new AppError('unauthenticated', '请登录同一校园账号后查询');
    const check = () => {
      options.signal?.throwIfAborted();
      if (owner !== this.auth.getPrincipal()) throw new AppError('unauthenticated', '请登录同一校园账号后查询');
    };
    const semesterId = await this.resolveSemesterId(options.semesterId);
    if (!/^\d{1,10}$/.test(semesterId)) throw new AppError('input', '学期编号无效');
    check();
    const { tables, catalogRead } = await this.electionSchedules(
      semesterId, owner, check, !!options.reuseSchedules, options.signal
    );
    const history: EamsElectLogItem[] = [];
    let complete = false, expected: number | undefined;
    try {
      // A changed total or repeated page can mean a new round arrived mid-query.
      const pages = new Set<string>();
      for (let page = 1; page <= 20; page++) {
        check();
        const {items, start, total} = await this.electLogPage(semesterId, page, options.signal);
        check();
        expected ??= total;
        const signature = JSON.stringify(items);
        if (total !== expected || (total && start !== history.length) || pages.has(signature)) break;
        pages.add(signature);
        history.push(...items);
        if (history.length === total) { complete = true; break; }
        if (!items.length || history.length > total) break;
      }
    } catch (error) {
      check();
      if (stopsAcademicBatch(error) || (expected === undefined && !tables.some(t => t.courses))) throw error;
    }
    check();
    return reconcileElections(semesterId, tables, expected === undefined ? null : history, complete, catalogRead);
  }

  async getRestudyApplies(options: { semesterId?: string } = {}): Promise<{
    semesterId: string;
    count: number;
    items: EamsRestudyApplyItem[];
  }> {
    if (options.semesterId && !/^\d{1,10}$/.test(options.semesterId)) {
      throw new AppError('input', 'semesterId 必须为纯数字编号');
    }
    return this.read(async () => {
      const semesterId = await this.resolveSemesterId(options.semesterId);
      const resp = await this.http.postForm(
        `${this.eamsBase}/stdRestudyApplySearch!search.action`,
        { 'semester.id': semesterId },
        { channel: 'campus' }
      );
      checkEamsResponse(resp);
      const items = parseEamsRestudyApplies(resp.body);
      return { semesterId, count: items.length, items };
    });
  }

  async getPaymentStatus(): Promise<EamsPaymentStatus> {
    return this.read(async () => {
      const resp = await this.http.postForm(`${this.eamsBase}/myPayment!search.action`, {}, { channel: 'campus' });
      checkEamsResponse(resp);
      return parseEamsPayment(resp.body);
    });
  }
}

export interface EamsPlanSummary {
  studentId: string;
  name: string;
  grade: string;
  level: string;
  category: string;
  department: string;
  major: string;
  requiredCredits: number | null;
  earnedCredits: number | null;
  gpa: string;
  aestheticResult: string;
  auditResult: string;
  auditTime: string;
}

export interface EamsPlanGroup {
  title: string;
  requiredCredits: string;
  earnedCredits: string;
  gapNote: string;
}

export interface EamsPlanCourse {
  group?: string;
  prerequisite?: string;
  index: string;
  code: string;
  name: string;
  credits: string;
  earnedCredits: string;
  score: string;
  passed: string;
  note: string;
}

export interface EamsPublicCourseItem {
  capacity?: string;
  applicants?: string;
  enrolled?: string;
  courseNo: string;
  courseCode: string;
  courseName: string;
  credits: string;
  teacher: string;
  campus: string;
  department: string;
  schedule: string;
  room: string;
}

export interface EamsEvalItem {
  courseName: string;
  teacher: string;
  status: string;
  pending: boolean;
}

export interface EamsTextbookItem {
  courseNo: string;
  courseName: string;
  title: string;
  author: string;
  publisher: string;
  ordered: string;
  orderTime: string;
}

function parseSelectOptions(html: string, selectName: string): Array<{ id: string; label: string; selected: boolean }> {
  const out: Array<{ id: string; label: string; selected: boolean }> = [];
  for (const m of html.matchAll(/(<select\b[^>]*>)([\s\S]*?)<\/select>/gi)) {
    if (parseAttributes(m[1]!).name !== selectName) continue;
    for (const opt of m[2]!.matchAll(/(<option\b[^>]*>)([\s\S]*?)<\/option>/gi)) {
      const attrs = parseAttributes(opt[1]!);
      const id = attrs.value ?? '';
      const label = sanitizeExternalText(stripHtmlTags(opt[2]!), 80);
      if (/^\d+$/.test(id) && label) {
        out.push({ id, label, selected: Object.hasOwn(attrs, 'selected') });
      }
    }
  }
  return out;
}

function extractRawTableRows(tableHtml: string): string[][] {
  const rows: string[][] = [];
  for (const tr of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) =>
      sanitizeExternalText(stripHtmlTags(c[1]!).replace(/\u00a0/g, ' '), 200)
    );
    if (cells.length) rows.push(cells);
  }
  return rows;
}

export function parseEamsPlanCompletion(html: string): {
  summary: EamsPlanSummary;
  groups: EamsPlanGroup[];
  courses: EamsPlanCourse[];
} {
  const tables = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map((m) => m[0]);
  const kv = new Map<string, string>();
  if (tables[0]) {
    for (const row of extractRawTableRows(tables[0])) {
      for (let i = 0; i + 1 < row.length; i += 2) {
        const k = row[i]!.replace(/[:：\s]+$/g, '').trim();
        const v = row[i + 1]!.trim();
        if (k) kv.set(k, v);
      }
    }
  }
  const creditPair = (kv.get('要求学分/实修学分') ?? '').split('/').map((s) => Number.parseFloat(s.trim()));
  const summary: EamsPlanSummary = {
    studentId: kv.get('学号') ?? '',
    name: kv.get('姓名') ?? '',
    grade: kv.get('年级') ?? '',
    level: kv.get('学历层次') ?? '',
    category: kv.get('学生类别') ?? '',
    department: kv.get('院系') ?? '',
    major: kv.get('专业/方向') ?? '',
    requiredCredits: Number.isFinite(creditPair[0]) ? creditPair[0]! : null,
    earnedCredits: Number.isFinite(creditPair[1]) ? creditPair[1]! : null,
    gpa: kv.get('GPA') ?? '',
    aestheticResult: kv.get('美育课程审核结果') ?? '',
    auditResult: kv.get('审核结果') ?? '',
    auditTime: kv.get('审核时间') ?? '',
  };

  const groups: EamsPlanGroup[] = [];
  const courses: EamsPlanCourse[] = [];
  const detailTable = tables.find((t) => t.includes('课程') && t.includes('完成学分')) ?? tables[1];
  if (detailTable) {
    let group = '', prerequisite = -1, notes = 7;
    for (const row of extractRawTableRows(detailTable)) {
      if (row[0] === '课程' && row[1] === '代码') {
        prerequisite = row.findIndex(h => /先修|前置/.test(h));
        const index = row.findIndex(h => /备注/.test(h));
        if (index >= 0) notes = index;
        continue;
      }
      if (row.length >= 8 && /^\d+$/.test(row[0]!)) {
        courses.push({
          index: row[0]!,
          code: row[1]!,
          name: row[2]!,
          credits: row[3]!,
          earnedCredits: row[4]!,
          score: row[5]!,
          passed: row[6]!,
          note: row[notes] ?? '',
          ...(group ? { group } : {}),
          ...(prerequisite >= 0 && row[prerequisite] ? { prerequisite: row[prerequisite]! } : {}),
        });
      } else if (row.length >= 5 && row[0]) {
        group = row[0];
        groups.push({
          title: group,
          requiredCredits: row[1] ?? '',
          earnedCredits: row[2] ?? '',
          gapNote: row[4] ?? row[3] ?? '',
        });
      }
    }
  }
  return { summary, groups, courses };
}

export function parseEamsEvaluation(html: string, semesterId: string): {
  semesterId: string;
  open: boolean;
  message: string;
  total: number;
  pendingCount: number;
  completedCount: number;
  items: EamsEvalItem[];
} {
  const plain = sanitizeExternalText(stripHtmlTags(html), 400);
  if (/未找到评教配置|未开放|暂无评教|不在评教/.test(plain)) {
    return {
      semesterId,
      open: false,
      message: '当前未开放评教或未找到评教配置',
      total: 0,
      pendingCount: 0,
      completedCount: 0,
      items: [],
    };
  }
  const table = extractHtmlTables(html).find((t) => t.headers.some((h) => /课程|教师|评教/.test(h)));
  if (!table) {
    throw new AppError('schema_changed', '未能解析教学评教页面结构');
  }
  const courseIdx = table.headers.findIndex((h) => /课程/.test(h));
  const teacherIdx = table.headers.findIndex((h) => /教师|授课/.test(h));
  const statusIdx = table.headers.findIndex((h) => /状态|是否|评教|操作/.test(h));
  if (courseIdx < 0) {
    throw new AppError('schema_changed', '评教表格缺少课程列');
  }
  const items: EamsEvalItem[] = table.rows
    .map((row) => {
      const status = (statusIdx >= 0 ? row[statusIdx] : '') ?? '';
      const pending = /未评|进行评教|去评教|待评/.test(status) && !/已评/.test(status);
      return {
        courseName: row[courseIdx] ?? '',
        teacher: (teacherIdx >= 0 ? row[teacherIdx] : '') ?? '',
        status,
        pending,
      };
    })
    .filter((item) => item.courseName);
  const pendingCount = items.filter((item) => item.pending).length;
  return {
    semesterId,
    open: true,
    message: pendingCount > 0 ? `尚有 ${pendingCount} 门课程待评教` : '当前学期评教已全部完成',
    total: items.length,
    pendingCount,
    completedCount: items.length - pendingCount,
    items,
  };
}

export function parseEamsTextbooks(html: string): {
  open: boolean;
  message: string;
  count: number;
  items: EamsTextbookItem[];
} {
  const closedBanner = html.includes('当前未开放教材选购');
  const tables = extractHtmlTables(html).filter((t) => t.headers.includes('教材名称'));
  if (!tables.length && !closedBanner) {
    throw new AppError('schema_changed', '未能解析教材选购页面结构');
  }
  const open = !closedBanner && tables.length > 0;
  const items: EamsTextbookItem[] = [];
  for (const table of tables) {
    const noIdx = table.headers.indexOf('课程序号');
    const courseIdx = table.headers.indexOf('课程名称');
    const titleIdx = table.headers.indexOf('教材名称');
    const authorIdx = table.headers.indexOf('教材作者');
    const pubIdx = table.headers.findIndex((h) => h.includes('出版社'));
    const orderedIdx = table.headers.indexOf('是否订购');
    const timeIdx = table.headers.indexOf('订购时间');
    for (const row of table.rows) {
      const title = titleIdx >= 0 ? row[titleIdx] ?? '' : '';
      const courseName = courseIdx >= 0 ? row[courseIdx] ?? '' : '';
      if (!title && !courseName) continue;
      items.push({
        courseNo: noIdx >= 0 ? row[noIdx] ?? '' : '',
        courseName,
        title,
        author: authorIdx >= 0 ? row[authorIdx] ?? '' : '',
        publisher: pubIdx >= 0 ? row[pubIdx] ?? '' : '',
        ordered: orderedIdx >= 0 ? row[orderedIdx] ?? '' : '',
        orderTime: timeIdx >= 0 ? row[timeIdx] ?? '' : '',
      });
    }
  }
  return {
    open,
    message: open ? `教材选购已开放（${items.length} 条记录）` : '当前未开放教材选购',
    count: items.length,
    items,
  };
}

export interface EamsRestudyApplyItem {
  semester: string;
  courseCode: string;
  courseName: string;
  appliedAt: string;
  status: string;
}

export interface EamsPaymentStatus {
  arrears: string;
  aidAmount: string;
  totalAmount: string;
  hasArrears: boolean;
  rows: Array<Record<string, string>>;
}

export function parseEamsElectLogs(html: string, principal?: string): EamsElectLogItem[] {
  const table = extractHtmlTables(html).find((t) => t.headers.includes('课程名称') && t.headers.includes('选课时间'));
  if (!table) {
    if (/\.fillEmpty\([^)]*没有查询结果/.test(html)) return [];
    throw new AppError('schema_changed', '未能解析选课日志表格结构');
  }
  const idx = (name: string) => table.headers.findIndex((h) => h.includes(name));
  const noIdx = idx('课程序号') >= 0 ? idx('课程序号') : idx('课序号');
  const nameIdx = idx('课程名称');
  const roundIdx = idx('选课轮次');
  const actionIdx = idx('操作类别');
  const modeIdx = idx('选课方式');
  const studyIdx = idx('修读类别');
  const timeIdx = idx('选课时间');
  const yearIdx = table.headers.indexOf('学年');
  const termIdx = table.headers.findIndex(h => /^(学年学期|学期|学期编号|学期ID)$/i.test(h.trim()));
  const semesterOf = (row: string[]) => {
    const value = row[termIdx]?.trim();
    if (!value) return {};
    const year = row[yearIdx]?.trim();
    return { semester: year && !value.includes(year) ? year + '-' + value : value };
  };
  // Keep only the role. Neither the operator's account nor their IP leaves this parser.
  const actorIdx = table.headers.findIndex(h => /操作(?:者|人)?[账帐][号户]/.test(h));
  const actor = (raw = ''): EamsElectLogItem['actor'] => {
    const value = raw.trim();
    return /^system$/i.test(value) ? 'system' : value && value === principal ? 'self' : 'unknown';
  };
  return table.rows
    .map((row) => ({
      ...semesterOf(row),
      actor: actor(row[actorIdx]),
      courseNo: noIdx >= 0 ? row[noIdx] ?? '' : '',
      courseName: nameIdx >= 0 ? row[nameIdx] ?? '' : '',
      round: roundIdx >= 0 ? row[roundIdx] ?? '' : '',
      action: actionIdx >= 0 ? row[actionIdx] ?? '' : '',
      mode: modeIdx >= 0 ? row[modeIdx] ?? '' : '',
      studyType: studyIdx >= 0 ? row[studyIdx] ?? '' : '',
      operatedAt: timeIdx >= 0 ? row[timeIdx] ?? '' : '',
    }))
    .filter((item) => item.courseName || item.courseNo);
}

export function parseEamsRestudyApplies(html: string): EamsRestudyApplyItem[] {
  const table = extractHtmlTables(html).find((t) => t.headers.includes('课程名称') && t.headers.includes('申请时间'));
  if (!table) {
    throw new AppError('schema_changed', '未能解析重修申请表格结构');
  }
  const idx = (name: string) => table.headers.findIndex((h) => h.includes(name));
  const semIdx = idx('学年学期');
  const codeIdx = idx('课程代码');
  const nameIdx = idx('课程名称');
  const timeIdx = idx('申请时间');
  const statusIdx = idx('状态') >= 0 ? idx('状态') : idx('操作');
  return table.rows
    .map((row) => ({
      semester: semIdx >= 0 ? row[semIdx] ?? '' : '',
      courseCode: codeIdx >= 0 ? row[codeIdx] ?? '' : '',
      courseName: nameIdx >= 0 ? row[nameIdx] ?? '' : '',
      appliedAt: timeIdx >= 0 ? row[timeIdx] ?? '' : '',
      status: statusIdx >= 0 ? row[statusIdx] ?? '' : '',
    }))
    .filter((item) => item.courseName || item.courseCode);
}

export function parseEamsPayment(html: string): EamsPaymentStatus {
  const table = extractHtmlTables(html).find((t) => t.headers.some((h) => h.includes('欠费')));
  if (!table) {
    throw new AppError('schema_changed', '未能解析缴费与资助表格结构');
  }
  if (!table.rows.length) {
    return { arrears: '0', aidAmount: '0', totalAmount: '0', hasArrears: false, rows: [] };
  }
  // 列白名单：仅保留财务汇总列，禁止透出身份证/银行卡/联系方式等隐私列
  const allowedHeaders = table.headers.filter((h) => /欠费|贷款|资助|合计|学年|学期|状态|项目/.test(h));
  const rows = table.rows.map((row) => {
    const rec: Record<string, string> = {};
    for (let i = 0; i < row.length; i++) {
      const header = table.headers[i] ?? '';
      if (allowedHeaders.includes(header)) {
        rec[header] = row[i] ?? '';
      }
    }
    return rec;
  });
  const first = rows[0]!;
  const arrearsKey = table.headers.find((h) => h.includes('欠费')) ?? '';
  const aidKey = table.headers.find((h) => h.includes('贷款') || h.includes('资助')) ?? '';
  const totalKey = table.headers.find((h) => h.includes('合计')) ?? '';
  const arrears = (arrearsKey && first[arrearsKey]) || '0';
  const aidAmount = (aidKey && first[aidKey]) || '0';
  const totalAmount = (totalKey && first[totalKey]) || '0';
  const numericArrears = Number.parseFloat(arrears.replace(/[^\d.-]/g, ''));
  return {
    arrears,
    aidAmount,
    totalAmount,
    hasArrears: Number.isFinite(numericArrears) && numericArrears > 0,
    rows,
  };
}

export function extractPlainTextPreview(html: string, maxLen = 200): string {
  return sanitizeExternalText(stripHtmlTags(html), maxLen);
}
