import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../core/errors.js';
import { parseEamsSchedule, updateAcademic } from '../modules/eams.js';
import { currentAcademic, labelOf } from '../modules/terms.js';
import { examRows } from './academicImport.js';
import type { UiServerDeps } from './server.js';

const digest = (s: string) => createHash('sha256').update(s).digest('base64');

// The browser returns only the self-service tables and a hash of the student number.
// A one-use transaction binds both to the same local account, calendar and previous data.
export function createSchoolSync(deps: UiServerDeps) {
  let pending: { id: string; version: string; until: number } | undefined;
  const cancel = () => { pending = undefined; };
  function request(body: Buffer) {
    let q;
    try { q = JSON.parse(body.toString()); }
    catch { throw new AppError('input', '教务同步内容无效'); }
    const principal = deps.auth.getPrincipal();
    const cache = deps.auth.store.loadAcademicCache();
    if (!principal || q?.owner !== 'uestc-campus-v1-' + digest(principal) ||
        (cache.principal && cache.principal !== principal))
      throw new AppError('input', '校园账号已变更，请刷新后重新验证');
    const term = deps.life.getCalendar({ overrides: cache.calendar ?? [] }).currentTerm;
    if (!term) throw new AppError('input', '当前不在教学周，已保留本地安排');
    const label = labelOf(term);
    const version = digest(JSON.stringify([principal, label, term.startDate, term.totalWeeks, cache]));
    const settings = cache.academicSync;
    if (q.action === 'begin') {
      if (q.interactive !== true && !(settings?.schoolWeb && settings.enabled))
        throw new AppError('input', '请先启用手机教务网页同步');
      pending = { id: randomUUID(), version, until: Date.now() + 10 * 60_000 };
      return { saved: false, id: pending.id, label };
    }
    if (q.action !== 'complete' || !pending || pending.id !== q.id)
      throw new AppError('input', '同步请求已失效');
    const prior = pending;
    cancel();
    if (prior.version !== version || Date.now() > prior.until)
      throw new AppError('input', '学期、账号或本机数据已变化，请重新同步');
    const data = q.result;
    if (data?.student !== digest(principal))
      throw new AppError('input', '教务学号与当前校园账号不一致，请使用同一账号重新验证');
    const semesterId = data.semesterId;
    const known = deps.auth.getCachedSemesters()?.items;
    if (data.label !== label || typeof semesterId !== 'string' || !/^\d{1,10}$/.test(semesterId) ||
        known?.some(t => (t.id === semesterId || t.label === label) && (t.id !== semesterId || t.label !== label)))
      throw new AppError('input', '教务学期与校历不一致，请核对学期');
    if (typeof data.schedule !== 'string' || !Array.isArray(data.exams) || data.exams.length !== 4)
      throw new AppError('input', '学校未返回完整安排，原记录已保留');
    const courses = parseEamsSchedule(data.schedule);
    const count = data.schedule.match(/activity\s*=\s*new\s+TaskActivity\s*\(/g)?.length;
    if (!courses.length || courses.length > 250 || (count && courses.length !== count) ||
        courses.some(c => !c.weeks.length || c.weeks.some(w => w > term.totalWeeks) ||
          c.slots.some(s => s.dayOfWeek > 7)))
      throw new AppError('input', '课程周次或节次不完整，原记录已保留');

    const old = currentAcademic(cache, term, known).exams?.exams || [];
    const kept: number[] = [];
    const exams = (data.exams as unknown[]).flatMap((table, i) => {
      // An explicitly empty examination category must not erase a previous booking.
      if (table === null) {
        const rows = old.filter(e => e.examType === i + 1);
        if (rows.length) kept.push(i + 1);
        return rows;
      }
      if (typeof table !== 'string') throw new AppError('input', '考试信息不完整');
      return examRows(table, i + 1, term.startDate, term.totalWeeks);
    });
    const syncedAt = Date.now();
    deps.auth.store.saveAcademicCache(updateAcademic(cache, {
      v: 1, principal,
      academicSync: { route: 'direct', enabled: true, schoolWeb: true, completedAt: syncedAt },
      schedule: { semesterLabel: label, semesterId, syncedAt, courses },
      exams: { semesterId, syncedAt, examType: 'all', exams },
    }));
    return { saved: true, courses: courses.length, exams: exams.length, retained: kept.length };
  }
  return { request, cancel };
}
