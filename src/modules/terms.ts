import type { AcademicCacheStore } from '../core/config.js';
import { parseIsoDate } from '../core/ics.js';
import { AppError } from '../core/errors.js';

type Term = { academicYear: string; semester: string };
export function labelOf(t: Term) {
  return t.academicYear + '-' + (t.semester.match(/[12]/)?.[0] || '');
}

// Do not project an old term onto today's teaching week. Legacy unlabeled
// caches can still be used when there is no contradictory term metadata.
export function currentAcademic(
  cache: AcademicCacheStore,
  term: Term | null,
  known: { id: string; label: string }[] = []
) {
  if (!term) return cache;
  const label = labelOf(term);
  const list = [cache.schedule, ...(cache.schedules || [])];
  const identify = (id: string) =>
    list.find((s) => s?.semesterId === id)?.semesterLabel || known.find((t) => t.id === id)?.label ||
    (/^\d{4}-\d{4}-[12]$/.test(id) ? id : undefined);
  const selected = list.find((s) => s && identify(s.semesterId) === label);
  const out = { ...cache };
  if (selected) out.schedule = selected;
  else if (out.schedule && identify(out.schedule.semesterId)) delete out.schedule;
  const id = out.schedule?.semesterId || known.find((s) => s.label === label)?.id;
  const exams = [cache.exams, ...(cache.papers || [])].find((e) => {
    if (!e) return false;
    if (e.semesterId === id || e.semesterId === label) return true;
    if (id && id !== label) return false;
    const examLabel = identify(e.semesterId);
    return examLabel === label || (!id && !examLabel);
  });
  if (exams) out.exams = exams;
  else delete out.exams;
  return out;
}

export function calendarEntry(label: string, startDate: string, totalWeeks: number) {
  const m = /^(20\d\d)-(20\d\d)-([12])$/.exec(label);
  const start = parseIsoDate(startDate);
  if (
    !m ||
    Number(m[2]) !== Number(m[1]) + 1 ||
    start.getUTCDay() !== 1 ||
    start.getUTCFullYear() !== Number(m[Number(m[3])]) ||
    !Number.isInteger(totalWeeks) ||
    totalWeeks < 1 ||
    totalWeeks > 30
  )
    throw new AppError('input', '请选择相应学年的第一周周一，教学周数为 1 至 30。');
  return {
    academicYear: label.slice(0, 9),
    semester: '第' + m[3] + '学期',
    startDate,
    totalWeeks,
    note: '本机校正',
  };
}
