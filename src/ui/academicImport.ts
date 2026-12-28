import { createHash } from 'node:crypto';
import type { AcademicCacheStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import { parseIsoDate } from '../core/ics.js';
import { parseEamsExams, parseEamsSchedule, updateAcademic } from '../modules/eams.js';
import { examDay } from '../modules/examData.js';
import { labelOf } from '../modules/terms.js';
import { readAcademicSnapshot } from './academicSnapshot.js';
import type { UiServerDeps } from './server.js';

export const IMPORT_LIMIT = 512 * 1024;

export function examRows(html: string, type: number, startDate: string, weeks: number) {
  const tables = (html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || []).filter(
    (t) => t.includes('课程名称') && t.includes('考试日期') && (t.includes('考试时间') || t.includes('考试安排'))
  );
  if (tables.length !== 1)
    throw new AppError('input', '请复制一种考试类型的完整表格，包含课程名称、考试日期和考试时间（或考试安排）表头。');
  const rows = parseEamsExams(tables[0]!, type);
  if (!rows.length || rows.length > 150) throw new AppError('input', '未识别到有效考试，已保留原考表。');
  const start = parseIsoDate(startDate).getTime();
  for (const row of rows) {
    const date = examDay(row.date);
    if (!date) {
      if (/待定|未安排/.test(row.date)) continue;
      throw new AppError('input', '无法确认考试日期，请检查表头和内容。');
    }
    const day = parseIsoDate(date);
    const offset = (day.getTime() - start) / 86400000;
    if (offset < -14 || offset > weeks * 7 + 35)
      throw new AppError('input', '考试日期不在本学期范围内，请检查教务页面选择的学期。');
  }
  return rows;
}

// Only the parsed rows reach the encrypted cache. Preview and commit are bound
// to the same account, semester, input and prior cache, without storing a page.
export function importAcademic(deps: UiServerDeps, body: Buffer) {
  let input;
  try {
    input = JSON.parse(body.toString());
  } catch {
    throw new AppError('input', '无法读取导入内容');
  }
  const { kind, owner, confirm } = input ?? {};
  const source = kind === 'snapshot' ? input.file : input?.html;
  if (typeof source !== 'string' || !source || typeof kind !== 'string' || !/^(schedule|snapshot|[1-4])$/.test(kind))
    throw new AppError('input', '请选择课表或一种考试类型，粘贴表格或选择 HTML 文件。');
  const principal = deps.auth.getPrincipal();
  if (!principal || owner !== 'uestc-campus-v1-' + createHash('sha256').update(principal).digest('base64'))
    throw new AppError('input', '请核对当前校园账号并重新打开导入窗口。');
  const cache = deps.auth.store.loadAcademicCache();
  if (cache.principal && cache.principal !== principal) throw new AppError('input', '教务缓存属于其他账号。');
  const term = deps.life.getCalendar({ overrides: cache.calendar ?? [] }).currentTerm;
  if (!term) throw new AppError('input', '当前不在教学周内，请先在偏好中核对校历。');
  const semesterLabel = labelOf(term);
  const schedule = [cache.schedule, ...(cache.schedules || [])].find((s) => s?.semesterLabel === semesterLabel);
  // A first login may be blocked before EAMS supplies any numeric IDs. Keep
  // the calendar label as a local-only key until an online sync is available.
  const knownId =
    deps.auth.getCachedSemesters()?.items.find((t) => t.label === semesterLabel)?.id ||
    (cache.principal === principal && schedule?.semesterId);
  const semesterId = knownId && /^\d{1,10}$/.test(knownId) ? knownId : semesterLabel;
  const patch: AcademicCacheStore = { v: 1, principal };
  const syncedAt = Date.now();
  let previous = 0,
    retained = 0;
  let rows: string[][];
  if (kind === 'snapshot') {
    const pair = readAcademicSnapshot(source, input.code, principal, semesterLabel, term, knownId || undefined, cache);
    previous = pair.previous;
    patch.schedule = pair.schedule;
    patch.exams = pair.exams;
    rows = [
      ...pair.schedule.courses.map(c => ['课表', c.courseName, c.weeksText, c.room]),
      ...pair.exams.exams.map(e => ['考表', e.courseName, e.date + ' ' + e.timeRange, e.address]),
    ];
  } else if (kind === 'schedule') {
    const courses = parseEamsSchedule(source);
    const activities = source.match(/activity\s*=\s*new\s+TaskActivity\s*\(/g)?.length ?? 0;
    if (
      !courses.length ||
      (activities > 0 && activities !== courses.length) ||
      courses.length > 250 ||
      courses.some(
        (c) => !c.weeks.length || c.weeks.some((w) => w > term.totalWeeks) || c.slots.some((s) => s.dayOfWeek > 7)
      )
    )
      throw new AppError('input', '未识别出本学期完整的课程周次和节次。请复制完整课表，或选择另存的课表 HTML。');
    previous = schedule?.courses.length ?? 0;
    patch.schedule = { semesterLabel, semesterId, syncedAt, courses, imported: true };
    rows = courses.map((c) => [
      c.courseName,
      c.weeksText,
      c.slots
        .map((s) => '周' + '一二三四五六日'[s.dayOfWeek - 1] + ' ' + s.startSection + '–' + s.endSection + '节')
        .join('、'),
      c.room,
    ]);
  } else {
    const exams = examRows(source, Number(kind), term.startDate, term.totalWeeks);
    const prior = [cache.exams, ...(cache.papers || [])].find(
      (e) => e && (e.semesterId === semesterId || e.semesterId === semesterLabel)
    );
    const other = prior?.exams.filter((e) => e.examType !== Number(kind)) ?? [];
    previous = (prior?.exams.length ?? 0) - other.length;
    retained = other.length;
    patch.exams = {
      semesterId,
      syncedAt,
      examType: retained || prior?.examType === 'all' ? 'all' : kind,
      exams: [...other, ...exams],
      imported: true,
    };
    rows = exams.map((e) => [e.courseName, e.date, e.timeRange, [e.address, e.seat].filter(Boolean).join(' · ')]);
  }
  const preview = createHash('sha256')
    .update(JSON.stringify([principal, semesterId, semesterLabel, cache, kind, source]))
    .digest('hex');
  if (confirm === undefined) {
    const pair = kind === 'snapshot';
    return {
      preview, semesterLabel, previous, retained, rows,
      courses: pair ? patch.schedule?.courses.length : undefined,
      exams: pair ? patch.exams?.exams.length : undefined,
      scheduleAt: pair ? patch.schedule?.syncedAt : undefined,
      examsAt: pair ? patch.exams?.syncedAt : undefined,
    };
  }
  if (confirm !== preview) throw new AppError('input', '账号、内容或本地数据已变动，请重新预览。');
  deps.auth.store.saveAcademicCache(updateAcademic(cache, patch));
  return { saved: true, count: rows.length };
}
