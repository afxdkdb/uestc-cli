import { createHash, randomBytes } from 'node:crypto';
import type { AcademicCacheStore } from '../core/config.js';
import { decryptLocalBlob, encryptLocalBlob } from '../core/crypto.js';
import { AppError } from '../core/errors.js';
import { parseIsoDate } from '../core/ics.js';
import { examDay } from '../modules/examData.js';

type Schedule = NonNullable<AcademicCacheStore['schedule']>;
type Exams = NonNullable<AcademicCacheStore['exams']>;
type Pair = { schedule: Schedule; exams: Exams };
const format = 'campus-academic-v1';
const accountId = (principal: string) => createHash('sha256').update(format + '/' + principal).digest('hex');

function check(ok: unknown): asserts ok {
  if (!ok) throw new AppError('input', '备份中缺少同一学期的完整课表或全部类型考表，未写入。');
}
function text(value: string, required = false) {
  check(typeof value === 'string' && value.length <= 512 && (!required || value.trim()));
  return value;
}
function index(n: number, limit: number) {
  check(Number.isSafeInteger(n) && n >= 1 && n <= limit);
  return n;
}

// Project both ways. Even a valid encrypted file must never supply settings,
// extra terms, login data or arbitrary fields to the destination store.
function tables({ schedule: s, exams: e }: Partial<Pair>, weeks: number): Pair {
  check(s && e && typeof s.semesterLabel === 'string' && /^\d{4}-\d{4}-[12]$/.test(s.semesterLabel));
  check(typeof s.semesterId === 'string' && s.semesterId === e.semesterId &&
    (/^\d{1,10}$/.test(s.semesterId) || s.semesterId === s.semesterLabel));
  check(e.examType === 'all');
  const semesterId = s.semesterId;
  return {
    schedule: {
      semesterId, semesterLabel: s.semesterLabel, syncedAt: index(s.syncedAt, Date.now() + 300000),
      courses: pickCourses(s, weeks),
    },
    exams: {
      semesterId, examType: 'all', syncedAt: index(e.syncedAt, Date.now() + 300000),
      exams: pickExams(e),
    },
  };
}

export function pickCourses(s: Schedule, weeks: number) {
  check(Array.isArray(s.courses) && s.courses.length && s.courses.length <= 250);
  return s.courses.map(c => {
    check(c && Array.isArray(c.weeks) && c.weeks.length && c.weeks.length <= weeks);
    check(Array.isArray(c.slots) && c.slots.length && c.slots.length <= 112);
    return {
      courseId: text(c.courseId), courseName: text(c.courseName, true), teacher: text(c.teacher),
      room: text(c.room), weeksText: text(c.weeksText), weeks: c.weeks.map(w => index(w, weeks)),
      slots: c.slots.map(slot => {
        check(slot && slot.startSection <= slot.endSection);
        return { dayOfWeek: index(slot.dayOfWeek, 7), startSection: index(slot.startSection, 16),
          endSection: index(slot.endSection, 16) };
      }),
    };
  });
}

export function pickExams(e: Exams) {
  check(Array.isArray(e.exams) && e.exams.length && e.exams.length <= 600);
  return e.exams.map(x => {
    check(x);
    return {
      ...(x.courseCode !== undefined ? { courseCode: text(x.courseCode) } : {}),
      courseName: text(x.courseName, true), examType: index(x.examType, 4), examTypeName: text(x.examTypeName),
      date: text(x.date, true), timeRange: text(x.timeRange), address: text(x.address),
      seat: text(x.seat), status: text(x.status),
    };
  });
}

export function exportAcademicSnapshot(cache: AcademicCacheStore) {
  check(cache.principal);
  const data = { format, account: accountId(cache.principal), ...tables(cache, 53) };
  const code = randomBytes(16).toString('hex');
  const file = JSON.stringify(encryptLocalBlob(JSON.stringify(data), format + '/' + code));
  if (file.length > 480 * 1024) throw new AppError('input', '教务备份过大。');
  return { file, code };
}

export function readAcademicSnapshot(file: string, code: unknown, principal: string, label: string,
  term: { totalWeeks: number; startDate: string }, knownId: string | undefined, cache: AcademicCacheStore) {
  if (typeof code !== 'string' || !/^[a-f0-9]{32}$/.test(code))
    throw new AppError('input', '请输入导出时生成的 32 位导入码。');
  let data;
  try {
    data = JSON.parse(decryptLocalBlob(JSON.parse(file), format + '/' + code));
  } catch {
    throw new AppError('input', '无法打开备份，请核对文件和导入码。');
  }
  check(data?.format === format);
  if (data.account !== accountId(principal)) throw new AppError('input', '备份与当前校园账号不符。');
  const { schedule, exams } = tables(data, term.totalWeeks);
  const id = schedule.semesterId;
  if (schedule.semesterLabel !== label || (knownId && knownId !== label && id !== label && id !== knownId))
    throw new AppError('input', '备份与当前学期不符。');
  const start = parseIsoDate(term.startDate).getTime();
  for (const e of exams.exams) {
    const day = examDay(e.date);
    if (!day && /待定|未安排/.test(e.date)) continue;
    check(day);
    const offset = (parseIsoDate(day).getTime() - start) / 86400000;
    check(offset >= -14 && offset <= term.totalWeeks * 7 + 35);
  }
  const same = (s: { semesterId: string }) => [id, label, knownId].includes(s.semesterId);
  const prior = [cache.schedule, ...(cache.schedules ?? [])].filter(
    (s): s is Schedule => !!s && (same(s) || s.semesterLabel === label)
  );
  const existing = [cache.exams, ...(cache.papers ?? [])].filter((e): e is Exams => !!e && same(e));
  if (prior.some(s => s.syncedAt > schedule.syncedAt) || existing.some(e => e.syncedAt > exams.syncedAt))
    throw new AppError('input', '本机已有更新记录，已停止导入。');
  if (knownId && id === label) schedule.semesterId = exams.semesterId = knownId;
  schedule.imported = exams.imported = true;
  return { schedule, exams, previous: (prior[0]?.courses.length ?? 0) + (existing[0]?.exams.length ?? 0) };
}
