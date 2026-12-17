import { createHash } from 'node:crypto';
import type { UiServerDeps } from './server.js';
import type { TraySink } from './tray.js';
import { academicService } from './academicAccess.js';
import { AppError } from '../core/errors.js';
import { sessionHealth } from './login.js';

// A check holds only hashed baselines in memory. Switching accounts starts a fresh baseline.
export function createDesktopCheck(deps: UiServerDeps, send: TraySink, stopped: () => boolean, scheduled = () => false) {
  let previous = '',
    warm = true;
  const known = new Map<string, Set<string>>();
  return async (owner: string) => {
    const active = () => !stopped() && deps.auth.getPrincipal() === owner;
    if (!owner || !active()) return;
    if (previous !== owner) {
      known.clear();
      previous = owner;
      warm = true;
    }
    const compare = (kind: string, rows: string[]) => {
      if (!active() || !rows.length) return;
      const prior = known.get(kind);
      const next = new Set(rows.map((x) => createHash('sha256').update(x).digest('hex')));
      const count = [...next].filter((x) => !prior?.has(x)).length;
      if (prior && count) send({ change: kind, count });
      known.set(kind, next);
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
            if (
              error instanceof AppError &&
              ['captcha', 'unauthenticated', 'mfa_required', 'security'].includes(error.kind)
            )
              throw error;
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
  scheduled = () => false
) {
  let timer: NodeJS.Timeout,
    stopped = false;
  const check = createDesktopCheck(deps, send, () => stopped, scheduled);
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
