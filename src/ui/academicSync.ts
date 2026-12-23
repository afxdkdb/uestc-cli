import { createHash } from 'node:crypto';
import type { AcademicCacheStore } from '../core/config.js';
import { AppError, http202Outcome, type Http202Outcome } from '../core/errors.js';
import { updateAcademic } from '../modules/eams.js';
import { labelOf } from '../modules/terms.js';
import type { UiServerDeps } from './server.js';
import { sessionHealth } from './login.js';

const SIX_HOURS = 6 * 3600000;
type Settings = NonNullable<AcademicCacheStore['academicSync']>;

// One timer per online server, independent of the number of dashboard tabs.
// Only a complete pair of fresh reads from one account can replace the cache.
export function createAcademicSync(deps: UiServerDeps, idle: () => boolean, setBusy: (busy: boolean) => void) {
  const access = deps.academicAccess!;
  let owner: string | undefined;
  let settings: Settings = { route: 'auto', enabled: false };
  let http202: Http202Outcome | undefined;
  let timer: NodeJS.Timeout | undefined;
  let stopped = false,
    running = false,
    next = 0,
    message = '';

  function restore() {
    owner = deps.auth.getPrincipal();
    const cache = owner ? deps.auth.store.loadAcademicCache() : undefined;
    settings = (owner && cache?.principal === owner && cache.academicSync) || { route: 'auto', enabled: false };
    if (access.info().fixed) access.reset();
    else access.set(settings.route);
    next = settings.completedAt ? settings.completedAt + SIX_HOURS : 0;
    message = '';
    http202 = undefined;
  }

  function configure(mode: string | null, enabled: boolean, account: string) {
    const principal = deps.auth.getPrincipal();
    if (!principal || account !== 'uestc-campus-v1-' + createHash('sha256').update(principal).digest('base64'))
      throw new AppError('input', '账号已切换，请刷新后再设置教务同步');
    if (running || (mode !== 'direct' && mode !== 'webvpn' && mode !== 'auto'))
      throw new AppError('input', '请检查连接方式或等待当前同步完成');
    const cache = deps.auth.store.loadAcademicCache();
    if (cache.principal && cache.principal !== principal) throw new AppError('input', '当前缓存属于其他账号');
    const route = access.info().fixed ? (cache.academicSync?.route ?? 'auto') : mode;
    const academicSync: Settings = { route, enabled };
    if (cache.academicSync?.completedAt && !cache.academicSync.schoolWeb && route === cache.academicSync.route)
      academicSync.completedAt = cache.academicSync.completedAt;
    deps.auth.store.saveAcademicCache({ ...cache, principal, academicSync });
    restore();
  }

  const active = () => !stopped && !!owner && owner === deps.auth.getPrincipal() && settings.enabled;
  const info = () => ({
    ...access.info(),
    autoSync: active(),
    ...(active() && settings.schoolWeb ? { schoolWeb: true } : {}),
    running,
    completedAt: settings.completedAt || 0,
    message,
    ...(http202 ? { http202 } : {}),
  });

  async function check(now = Date.now()) {
    if (stopped || running || !idle()) return;
    if (deps.auth.getPrincipal() !== owner) restore();
    // The phone's foreground WebView owns this schedule, never race it over a separate connection.
    if (!active() || settings.schoolWeb || now < next) return;
    const session = deps.auth.getState();
    if (session.pendingWechat && now - session.updatedAt < 6 * 60000) return;
    running = true;
    http202 = undefined;
    message = '';
    setBusy(true);
    next = now + SIX_HOURS;
    try {
      const before = deps.auth.store.loadAcademicCache();
      if (
        before.principal !== owner ||
        !before.academicSync?.enabled ||
        before.academicSync.route !== settings.route ||
        before.academicSync.completedAt !== settings.completedAt
      )
        return restore();
      const term = deps.life.getCalendar({ overrides: before.calendar ?? [] }).currentTerm;
      if (!term) {
        message = '当前不在教学周，已保留原课表和考表';
        return;
      }
      const health = await sessionHealth(deps);
      if (health !== 'active' || !active()) {
        message = health === 'expired' || health === 'signed-out'
          ? '校园登录已失效，请在本机控制台重新登录。已保留原课表和考表'
          : '无法确认登录状态，已保留原课表和考表';
        return;
      }
      const service = await access.service();
      if (!active()) return;
      const semesterLabel = labelOf(term);
      const options = { refresh: true, preview: true, requireResults: true };
      const schedule = await service.getSchedule({ ...options, semesterId: semesterLabel });
      if (!active()) return;
      const semesterId = schedule.semesterId;
      const exams = await service.getExams({ ...options, semesterId, examType: 'all' });
      if (!active()) return;
      if (
        schedule.fromCache ||
        exams.fromCache ||
        !schedule.courses.length ||
        !exams.exams.length ||
        exams.semesterId !== semesterId ||
        !deps.auth.getCachedSemesters()?.items.some((t) => t.id === semesterId && t.label === semesterLabel)
      )
        throw new AppError('service', '教务数据不完整');
      const current = deps.auth.store.loadAcademicCache();
      if (JSON.stringify(current) !== JSON.stringify(before)) {
        restore();
        next = now + SIX_HOURS;
        message = '同步期间本地数据已变更，未覆盖原记录';
        return;
      }
      const syncedAt = Date.now();
      const academicSync = { ...settings, completedAt: syncedAt };
      deps.auth.store.saveAcademicCache(
        updateAcademic(current, {
          v: 1,
          academicSync,
          schedule: { semesterLabel, semesterId, syncedAt, courses: schedule.courses },
          exams: { semesterId, syncedAt, examType: 'all', exams: exams.exams },
        })
      );
      settings = academicSync;
      next = syncedAt + SIX_HOURS;
      message = '';
    } catch (error) {
      http202 = http202Outcome(error);
      if (error instanceof AppError && error.kind === 'captcha') {
        message = '学校要求安全验证，自动同步已暂停至下一周期，原记录未更改';
      } else if (http202 === 'incomplete') {
        message = '教务系统暂未返回完整数据（HTTP 202），已保留原课表和考表，将在下一周期再试。';
      } else {
        message = '自动同步未完成，已保留原课表和考表';
      }
    } finally {
      running = false;
      setBusy(false);
    }
  }

  function start() {
    restore();
    const tick = async () => {
      try {
        await check();
      } catch {
        /* A local configuration error must not stop the UI. */
      }
      if (!stopped) timer = setTimeout(tick, 60000);
    };
    timer = setTimeout(tick, 15000);
  }
  return {
    restore,
    configure,
    info,
    check,
    start,
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
