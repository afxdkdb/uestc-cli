import { createHash } from 'node:crypto';
import type { UiServerDeps } from './server.js';
import type { TraySink } from './tray.js';
import { academicService } from './academicAccess.js';
import { stopsAcademicBatch } from '../modules/eams.js';
import { sessionHealth } from './login.js';

type GradeNotice = (owner: string, changed: string[]) => void;

// Persist only digests in the encrypted per-account store when desktop checks are enabled.
export function createDesktopCheck(deps: UiServerDeps, send: TraySink, stopped: () => boolean, scheduled = () => false, onGrades?: GradeNotice) {
  let previous = '',
    warm = true;
  const known = new Map<string, Set<string>>();
  return async (owner: string) => {
    const active = () => !stopped() && deps.auth.getPrincipal() === owner;
    if (!owner || !active()) return;
    if (previous !== owner) {
      known.clear();
      try {
        const saved = deps.auth.store?.desktopRecord?.(owner, 'watch');
        for (const k of ['成绩', '通知']) if (Array.isArray(saved?.[k])) known.set(k, new Set(saved[k]));
      } catch { /* Non-persistent clients start with an empty baseline. */ }
      previous = owner;
      warm = true;
    }
    const compare = (kind: string, rows: string[]) => {
      if (!active() || !rows.length) return;
      const prior = known.get(kind);
      const next = new Set(rows.map((x) => createHash('sha256').update(x).digest('hex')));
      const changed = [...next].filter((x) => !prior?.has(x));
      const count = changed.length;
      if (prior && count && kind === '成绩') onGrades?.(owner,changed);
      if (prior && count) send({ change: kind, count });
      if (prior?.size === next.size && !count) return;
      known.set(kind, next);
      try {
        deps.auth.store?.desktopRecord?.(owner, 'watch', Object.fromEntries([...known].map(([k,v]) => [k, [...v]])));
      } catch { /* Continue with in-memory deduplication when storage is unavailable. */ }
    };
    const health = await sessionHealth(deps);
    if (!active() || health !== 'active') return;
    const initial = warm && !scheduled();
    warm = false;
    let reported = false;
    try {
      const service = await academicService(deps);
      if (!active()) return;
      if (initial) {
        let synced = true;
        const tasks = [
          () => service.getSchedule({ refresh: true, requireResults: true }),
          () => service.getExams({ refresh: true, examType: 'all', requireResults: true }),
        ];
        for (const task of tasks) {
          try {
            await task();
          } catch (error) {
            if (stopsAcademicBatch(error)) throw error;
            synced = false;
          }
          if (!active()) return;
        }
        reported = true;
        send({ synced });
      }
      const grades = await service.getGrades({ all: true });
      compare(
        '成绩',
        grades.items.flatMap((r) =>
          'finalScore' in r && r.finalScore && r.finalScore !== '--' && r.finalScore !== '—'
            ? [JSON.stringify([r.semester, r.courseCode, r.courseName, r.finalScore])]
            : []
        )
      );
    } catch {
      if (initial && !reported && active()) send({ synced: false });
      // Keep the grade baseline and still check the independent portal.
    }
    if (!active()) return;
    try {
      const news = await deps.life.getPortalNotices(20);
      compare(
        '通知',
        news.notices.map((n) => String(n.id))
      );
    } catch {
      /* Retry independently of grades. */
    }
  };
}

export function beginDesktopChecks(
  deps: UiServerDeps,
  send: TraySink,
  idle: () => boolean,
  setBusy: (value: boolean) => void,
  scheduled = () => false,
  onGrades?: GradeNotice
) {
  let timer: NodeJS.Timeout,
    stopped = false;
  const check = createDesktopCheck(deps, send, () => stopped, scheduled, onGrades);
  const schedule = (delay: number) => {
    if (!stopped) timer = setTimeout(() => void execute(), delay);
  };
  const execute = async () => {
    const owner = deps.auth.getPrincipal();
    if (!owner || !idle()) return schedule(60000);
    setBusy(true);
    try {
      await check(owner);
    } catch {
      /* Never put credentials or raw responses in desktop diagnostics. */
    } finally {
      setBusy(false);
      schedule(30 * 60000);
    }
  };
  schedule(25000);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
