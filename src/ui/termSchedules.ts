import type { AcademicCacheStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import { labelOf } from '../modules/terms.js';
import type { UiServerDeps } from './server.js';
import { academicService } from './academicAccess.js';

type Schedule = NonNullable<AcademicCacheStore['schedule']>;
type Term = { id: string; label: string };

// A manually imported table can be keyed by its label until EAMS returns a
// numeric ID. Show one entry for that term, even after the ID becomes known.
export function scheduleLibrary(cache: AcademicCacheStore, terms: Term[] = []) {
  const labels = new Map(terms.map(t => [t.id, t.label]));
  const entries = new Map<string, Term & {
    courses?: Schedule['courses']; syncedAt?: number;
    history?: Pick<Schedule, 'syncedAt' | 'courses' | 'imported'>[];
    imported?: boolean;
    papers?: NonNullable<AcademicCacheStore['exams']>['exams']; paperTime?: number;
  }>();
  for (const { id, label } of terms) {
    if (/^\d{1,10}$/.test(id) && label && !entries.has(label)) entries.set(label, { id, label });
  }
  for (const table of [cache.schedule, ...(cache.schedules ?? [])]) {
    if (!table) continue;
    const label = table.semesterLabel || labels.get(table.semesterId) || table.semesterId;
    const existing = entries.get(label);
    if (existing?.syncedAt !== undefined && existing.syncedAt >= table.syncedAt) continue;
    entries.set(label, {
      id: existing?.id || table.semesterId, label, courses: table.courses, syncedAt: table.syncedAt,
      ...(table.imported ? { imported:true } : {}),
    });
  }
  for (const s of cache.scheduleHistory || []) {
    const entry = entries.get(s.semesterLabel || labels.get(s.semesterId) || s.semesterId);
    if (cache.principal && entry?.courses && s.courses?.length)
      (entry.history ??= []).push({ syncedAt:s.syncedAt, courses:s.courses, ...(s.imported ? { imported:true } : {}) });
  }
  // Only associate papers with a term when the table, the school's catalog,
  // or a manually labelled import identifies it. Prefer the all-types snapshot.
  for (const row of [cache.schedule, ...(cache.schedules || [])]) {
    if (row?.semesterLabel) labels.set(row.semesterId, row.semesterLabel);
  }
  const papers = [cache.exams, ...(cache.papers || [])].filter((r): r is NonNullable<typeof r> => !!r);
  for (const paper of papers.sort((a,b) => b.syncedAt - a.syncedAt)) {
    const entry = entries.get(labels.get(paper.semesterId) || paper.semesterId);
    if (!entry || paper.examType !== 'all' || entry.paperTime !== undefined) continue;
    entry.papers = paper.exams;
    entry.paperTime = paper.syncedAt;
  }
  return [...entries.values()].sort((a, b) => b.label.localeCompare(a.label));
}

// Save an explicitly requested semester independently. Even on a device with
// no current timetable, a historic read must not become the default table.
export async function saveScheduleTerm(deps: UiServerDeps, id: string) {
  const user = deps.auth.getPrincipal();
  if (!user) throw new AppError('unauthenticated', '请先登录校园账号。');
  const term = deps.auth.getCachedSemesters(Infinity)?.items.find(t => t.id === id);
  if (!term?.label) throw new AppError('input', '未找到该学期，请先更新学期列表。');
  const service = await academicService(deps);
  if (user !== deps.auth.getPrincipal()) throw new AppError('unauthenticated', '账号已切换。');
  const result = await service.getSchedule({ semesterId: id, preview: true, refresh: true });
  const store = deps.auth.store;
  const cache = store.loadAcademicCache();
  if (user !== deps.auth.getPrincipal() || (cache.principal && cache.principal !== user))
    throw new AppError('unauthenticated', '校园账号已切换，未保存课表。');
  if (result.semesterId !== id || !result.syncedAt || result.fromCache)
    throw new AppError('service', '课表学期或更新时间无法确认，已保留原记录。');
  if (!result.courses.length) return { count: 0 };
  const table = { semesterId: id, semesterLabel: term.label, syncedAt: result.syncedAt, courses: result.courses };
  const same = (t: Schedule) => t.semesterId === id || t.semesterId === term.label || t.semesterLabel === term.label;
  const current = deps.life.getCalendar({ overrides: cache.calendar ?? [] }).currentTerm;
  const primary = cache.schedule;
  const others = (cache.schedules ?? []).filter(t => !same(t));
  if ((current && labelOf(current) === term.label) || (primary && same(primary))) {
    if (primary && !same(primary)) others.unshift(primary);
    cache.schedule = table;
  } else others.unshift(table);
  store.saveAcademicCache({ ...cache, principal: user, schedules: others });
  return { count: table.courses.length };
}
