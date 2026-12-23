import type { UestcAuth } from '../auth/idas.js';
import { looksUnauthenticated, type SubsystemManager } from '../auth/subsystem.js';
import { AppError } from '../core/errors.js';
import { extractHtmlTables } from '../core/html.js';
import { writeCalendarFile } from '../core/ics.js';
import { redactUrl, sanitizeExternalText } from '../core/redact.js';
import {
  buildScheduleIcsEvents,
  parseChineseWeekSpec,
  type CourseItem,
  type ExamItem,
} from './eams.js';

export const YJSJY_BASE = 'https://yjsjy.uestc.edu.cn/pyxx';

export interface GradGradeItem {
  semester: string;
  courseCode: string;
  courseName: string;
  courseType: string;
  credit: string;
  score: string;
  gpa: string;
}

/**
 * 通用自适应表格/JSON 解析器：
 * 研究生系统在近年存在 ASP.NET WebForms 表格与 GMIS JSON 两种形态，
 * 通过表头语义关键字自动映射列索引；结构不匹配时显式抛出 schema_changed 诊断。
 */
export function parseAdaptiveRecords(
  body: string,
  expectedKeywords: readonly string[],
  sourceUrl: string
): Array<Record<string, string>> {
  const trimmed = body.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : ((parsed as Record<string, unknown>).rows ??
          (parsed as Record<string, unknown>).data ??
          (parsed as Record<string, unknown>).list);
      if (Array.isArray(arr)) {
        return arr
          .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
          .map((item) => {
            const rec: Record<string, string> = {};
            for (const [k, v] of Object.entries(item)) {
              if (v !== undefined && v !== null) {
                rec[sanitizeExternalText(k, 64)] = sanitizeExternalText(String(v), 200);
              }
            }
            return rec;
          });
      }
    } catch {
      // 不是合法 JSON，继续按 HTML 表格解析
    }
  }

  const tables = extractHtmlTables(body);
  const matched = tables.find(
    (t) =>
      t.headers.some((h) => expectedKeywords.some((kw) => h.includes(kw))) ||
      t.rows.some((r) => r.some((cell) => expectedKeywords.some((kw) => cell.includes(kw))))
  );
  if (!matched) {
    throw new AppError('schema_changed', '研究生系统页面未命中预期数据结构', {
      hint: '请真机登录后核对当前研究生培养系统路径（GMIS / yjsjy）并反馈脱敏表头结构',
      details: {
        url: redactUrl(sourceUrl),
        tablesFound: tables.length,
        headersPreview: tables.slice(0, 3).map((t) => t.headers.slice(0, 8)),
      },
    });
  }

  let headers = matched.headers;
  let dataRows = matched.rows;
  if (headers.length === 0 && dataRows.length > 0) {
    headers = dataRows[0]!;
    dataRows = dataRows.slice(1);
  }

  const records: Array<Record<string, string>> = [];
  for (const row of dataRows) {
    if (row.every((c) => !c)) continue;
    const rec: Record<string, string> = {};
    for (let i = 0; i < row.length; i++) {
      const key = headers[i] || `col_${i + 1}`;
      rec[key] = row[i] ?? '';
    }
    records.push(rec);
  }
  return records;
}

function pickField(rec: Record<string, string>, candidates: readonly string[]): string {
  const entries = Object.entries(rec).filter(([, v]) => Boolean(v));
  // 优先按候选顺序精确匹配，避免如“课程编号”提前命中泛化词“课程”
  for (const cand of candidates) {
    const lowerCand = cand.toLowerCase();
    for (const [k, v] of entries) {
      if (k.trim().toLowerCase() === lowerCand) {
        return v;
      }
    }
  }
  for (const cand of candidates) {
    const lowerCand = cand.toLowerCase();
    for (const [k, v] of entries) {
      if (k.toLowerCase().includes(lowerCand)) {
        return v;
      }
    }
  }
  return '';
}

export function parseGradGrades(body: string, sourceUrl: string): GradGradeItem[] {
  const rows = parseAdaptiveRecords(body, ['课程名称', '成绩', '学分', 'courseName'], sourceUrl);
  return rows
    .map((r) => ({
      semester: pickField(r, ['学期', '学年', 'semester', 'term']),
      courseCode: pickField(r, ['课程编号', '课程代码', 'courseCode']),
      courseName: pickField(r, ['课程名称', '课程', 'courseName']),
      courseType: pickField(r, ['课程性质', '类别', 'courseType']),
      credit: pickField(r, ['学分', 'credit']),
      score: pickField(r, ['成绩', '总评', 'score', 'grade']),
      gpa: pickField(r, ['绩点', 'gpa']),
    }))
    .filter((item) => item.courseName.length > 0);
}

export function parseGradSchedule(body: string, sourceUrl: string): CourseItem[] {
  const rows = parseAdaptiveRecords(body, ['课程名称', '节次', '周次', '教室', 'courseName'], sourceUrl);
  const out: CourseItem[] = [];
  for (const r of rows) {
    const courseName = pickField(r, ['课程名称', '课程', 'courseName']);
    if (!courseName) continue;
    const courseId = pickField(r, ['课程编号', '课号', 'courseId']);
    const teacher = pickField(r, ['任课教师', '教师', 'teacher']);
    const room = pickField(r, ['上课地点', '教室', '地点', 'room']);
    const rawWeeks = pickField(r, ['起止周', '周次', 'weeks']);
    const rawDay = pickField(r, ['星期', '周几', 'day']);
    const rawSec = pickField(r, ['节次', '时间', 'section']);

    const dayMap: Record<string, number> = {
      一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7,
      '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
    };
    const dayKey =
      /(?:星期|周)([一二三四五六日天1-7])/.exec(rawDay)?.[1] ??
      /[一二三四五六日天]/.exec(rawDay)?.[0] ??
      /^[1-7]$/.exec(rawDay.trim())?.[0] ??
      '';
    const dayOfWeek = dayMap[dayKey] ?? 1;
    const secMatch = /(\d{1,2})\s*[-~至–—～]\s*(\d{1,2})/.exec(rawSec);
    const singleSecMatch = secMatch ? null : /(\d{1,2})/.exec(rawSec);
    const startSection = secMatch
      ? Number.parseInt(secMatch[1]!, 10)
      : singleSecMatch
        ? Number.parseInt(singleSecMatch[1]!, 10)
        : 1;
    const endSection = secMatch ? Number.parseInt(secMatch[2]!, 10) : startSection;
    const weeks = parseChineseWeekSpec(rawWeeks);

    out.push({
      courseId,
      courseName,
      teacher,
      room,
      weeks,
      weeksText: rawWeeks,
      slots: [{ dayOfWeek, startSection, endSection }],
    });
  }
  return out;
}

export function parseGradExams(body: string, sourceUrl: string): ExamItem[] {
  const rows = parseAdaptiveRecords(body, ['考试日期', '考试时间', '考场', '课程名称'], sourceUrl);
  return rows
    .map((r) => ({
      ...(pickField(r, ['课程编号', '课程代码']) ? { courseCode: pickField(r, ['课程编号', '课程代码']) } : {}),
      courseName: pickField(r, ['课程名称', '课程']),
      examType: 1,
      examTypeName: pickField(r, ['考试性质', '类型']) || '研究生考试',
      date: pickField(r, ['考试日期', '日期']),
      timeRange: pickField(r, ['考试时间', '时间']),
      address: pickField(r, ['考场', '考试地点', '教室']),
      seat: pickField(r, ['座位号', '座位']),
      status: pickField(r, ['状态', '备注']) || '正常',
    }))
    .filter((ex) => ex.courseName.length > 0);
}

export class GradService {
  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    private readonly gradBase = YJSJY_BASE
  ) {}

  async getProfile(): Promise<{ profile: Record<string, string> }> {
    return this.subsystems.withReadRetry('yjsjy', async () => {
      const url = `${this.gradBase}/grgl/xsjbxx.aspx`;
      const resp = await this.auth.http.get(url, { channel: 'campus' });
      if (looksUnauthenticated(resp)) throw new AppError('unauthenticated', '研究生系统会话已过期');
      const tables = extractHtmlTables(resp.body);
      const profile: Record<string, string> = {};
      for (const t of tables) {
        for (const row of t.rows) {
          for (let i = 0; i + 1 < row.length; i += 2) {
            const k = (row[i] ?? '').replace(/[：:]+$/, '').trim();
            const v = (row[i + 1] ?? '').trim();
            if (k && v && k.length <= 24) profile[k] = v;
          }
        }
      }
      if (Object.keys(profile).length === 0) {
        throw new AppError('schema_changed', '未能从研究生学籍页提取到个人信息字段', {
          details: { url: redactUrl(url), status: resp.status },
        });
      }
      return { profile };
    });
  }

  async getSchedule(options: {
    term?: string;
    icsPath?: string;
    xlsxPath?: string;
    startDate?: string;
  } = {}): Promise<{
    term?: string;
    count: number;
    courses: CourseItem[];
    ics?: { file: string; events: number };
    xlsx?: { file: string; events: number };
  }> {
    const courses = await this.subsystems.withReadRetry('yjsjy', async () => {
      const url = options.term
        ? `${this.gradBase}/pygl/kbcx_xs.aspx?xq=${encodeURIComponent(options.term)}`
        : `${this.gradBase}/pygl/kbcx_xs.aspx`;
      const resp = await this.auth.http.get(url, { channel: 'campus' });
      if (looksUnauthenticated(resp)) throw new AppError('unauthenticated', '研究生系统会话已过期');
      return parseGradSchedule(resp.body, url);
    });

    let exportMeta: { file: string; events: number } | undefined;
    if (options.icsPath || options.xlsxPath) {
      if (!options.startDate) {
        throw new AppError('input', '导出研究生课表需要 --start-date YYYY-MM-DD（第 1 周周一）');
      }
      const events = buildScheduleIcsEvents(courses, options.startDate);
      const saved = writeCalendarFile(options, 'UESTC 研究生课表', events);
      exportMeta = { file: saved, events: events.length };
    }

    return {
      ...(options.term ? { term: options.term } : {}),
      count: courses.length,
      courses,
      ...(exportMeta ? (options.xlsxPath ? { xlsx: exportMeta } : { ics: exportMeta }) : {}),
    };
  }

  async getGrades(): Promise<{ count: number; items: GradGradeItem[] }> {
    const items = await this.subsystems.withReadRetry('yjsjy', async () => {
      const url = `${this.gradBase}/pygl/xscjcx.aspx`;
      const resp = await this.auth.http.get(url, { channel: 'campus' });
      if (looksUnauthenticated(resp)) throw new AppError('unauthenticated', '研究生系统会话已过期');
      return parseGradGrades(resp.body, url);
    });
    return { count: items.length, items };
  }

  async getExams(): Promise<{ count: number; exams: ExamItem[] }> {
    const exams = await this.subsystems.withReadRetry('yjsjy', async () => {
      const url = `${this.gradBase}/pygl/ksapcx.aspx`;
      const resp = await this.auth.http.get(url, { channel: 'campus' });
      if (looksUnauthenticated(resp)) throw new AppError('unauthenticated', '研究生系统会话已过期');
      return parseGradExams(resp.body, url);
    });
    return { count: exams.length, exams };
  }
}
