import { createHash } from 'node:crypto';
import type { UiServerDeps } from './server.js';
import type { TraySink } from './tray.js';
import { academicService } from './queries.js';
import { sessionHealth } from './login.js';

// A check holds only hashed baselines in memory. Switching accounts starts a fresh baseline.
export function createDesktopCheck(deps: UiServerDeps, send: TraySink, stopped: () => boolean) {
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
    const service = academicService(deps);
    if (warm) {
      warm = false;
      let synced = true;
      try {
        await service.getSchedule({ refresh: true, requireResults: true });
      } catch {
        synced = false;
      }
      if (!active()) return;
      try {
        await service.getExams({ refresh: true, examType: 'all', requireResults: true });
      } catch {
        synced = false;
      }
      if (active()) send({ synced });
    }
    if (!active()) return;
    try {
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
      /* Keep the baseline when the service is unavailable. */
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
  setBusy: (value: boolean) => void
) {
  let timer: NodeJS.Timeout,
    stopped = false;
  const check = createDesktopCheck(deps, send, () => stopped);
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
