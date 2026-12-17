import { currentAcademic } from './terms.js';
import type { UestcAuth } from '../auth/idas.js';
import type { AcademicCacheStore } from '../core/config.js';
import { addDaysUtc, formatUtcYmd, parseIsoDate, UESTC_PERIOD_TIMES } from '../core/ics.js';
import type { CourseItem, ExamItem } from './eams.js';
import { getJwcNotices, type JwcNotice } from './jwc.js';
import type {
  CampusLifeService,
  NextBusDeparture,
  PortalInboxReport,
  PortalNoticeItem,
} from './life.js';
import type { MoocService, MoocTodoItem } from './mooc.js';
import type { PowerInfo, PowerService, PowerTrendReport } from './power.js';

const WEEKDAY_LABELS = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'] as const;

export interface TodayClassEntry {
  courseId: string;
  courseName: string;
  teacher: string;
  room: string;
  dayOfWeek: number;
  startSection: number;
  endSection: number;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  status?: 'finished' | 'ongoing' | 'upcoming';
}

export interface UpcomingExamEntry {
  courseCode?: string;
  courseName: string;
  examTypeName: string;
  date: string;
  timeRange: string;
  address: string;
  seat: string;
  status: string;
  daysLeft: number | null;
}

export interface TodayAlert {
  level: 'danger' | 'warn' | 'info';
  category: 'power' | 'ecard' | 'exam' | 'inbox' | 'cache' | 'mooc';
  title: string;
  detail: string;
}

export interface TodayBriefReport {
  generatedAt: number;
  beijingDate: string;
  beijingTime: string;
  dayOfWeek: number;
  weekdayLabel: string;
  principal: string | null;
  term: {
    academicYear: string;
    semester: string;
    startDate: string;
    totalWeeks: number;
    currentWeek: number | null;
  } | null;
  todayClasses: TodayClassEntry[];
  tomorrowClasses: TodayClassEntry[];
  tomorrowWeek?: number | null;
  upcomingExams: UpcomingExamEntry[];
  cacheStatus: {
    scheduleImported?: boolean;
    examsImported?: boolean;
    hasSchedule: boolean;
    scheduleSyncedAt?: number;
    scheduleCourseCount: number;
    semesterId?: string;
    hasExams: boolean;
    examsSyncedAt?: number;
    examsCount: number;
  };
  power?: {
    roomName: string;
    remainingEnergyKwh: number;
    remainingMoneyCny: number;
    lowEnergyWarning: boolean;
    avgDailyEnergyKwh: number | null;
    estimatedDaysRemaining: number | null;
    live: boolean;
  };
  ecard?: {
    balanceCny?: number;
    statusText?: string;
    cardNo?: string;
    validUntil?: string;
  };
  inbox?: PortalInboxReport;
  loans?: { currentLoanCount: number };
  moocTodos?: MoocTodoItem[];
  notices: (PortalNoticeItem | JwcNotice)[];
  portalNoticeTotal?: number;
  jwcUnavailable?: string[];
  nextBus: {
    nowBeijing: string;
    dayType: 'weekday' | 'weekend';
    departures: NextBusDeparture[];
  };
  alerts: TodayAlert[];
  degraded: string[];
}

function fmtHhMm(hhmm: string): string {
  return hhmm.length === 4 ? `${hhmm.slice(0, 2)}:${hhmm.slice(2)}` : hhmm;
}

function parseHhMmToMinutes(hhmm: string): number {
  const h = Number.parseInt(hhmm.slice(0, 2), 10);
  const m = Number.parseInt(hhmm.slice(2, 4), 10);
  return h * 60 + m;
}

export function filterClassesForDay(
  courses: readonly CourseItem[],
  weekNumber: number | null,
  dayOfWeek: number,
  nowMinutes?: number
): TodayClassEntry[] {
  if (weekNumber === null) return [];
  const entries: TodayClassEntry[] = [];
  for (const c of courses) {
    if (!c.weeks.includes(weekNumber)) continue;
    for (const slot of c.slots) {
      if (slot.dayOfWeek !== dayOfWeek) continue;
      const startInfo = UESTC_PERIOD_TIMES[slot.startSection - 1];
      const endInfo = UESTC_PERIOD_TIMES[slot.endSection - 1];
      if (!startInfo || !endInfo) continue;
      let status: TodayClassEntry['status'];
      if (nowMinutes !== undefined) {
        const sMin = parseHhMmToMinutes(startInfo.start);
        const eMin = parseHhMmToMinutes(endInfo.end);
        status = nowMinutes >= eMin ? 'finished' : nowMinutes >= sMin ? 'ongoing' : 'upcoming';
      }
      entries.push({
        courseId: c.courseId,
        courseName: c.courseName,
        teacher: c.teacher,
        room: c.room || '待定',
        dayOfWeek,
        startSection: slot.startSection,
        endSection: slot.endSection,
        startTime: fmtHhMm(startInfo.start),
        endTime: fmtHhMm(endInfo.end),
        ...(status ? { status } : {}),
      });
    }
  }
  entries.sort((a, b) => a.startSection - b.startSection || a.courseName.localeCompare(b.courseName));
  return entries;
}

export function computeUpcomingExams(
  exams: readonly ExamItem[],
  todayIso: string,
  nowMinutes?: number
): UpcomingExamEntry[] {
  const todayUtc = parseIsoDate(todayIso).getTime();
  const list: Array<UpcomingExamEntry & { finishedToday?: boolean }> = exams.map((ex) => {
    let daysLeft: number | null = null;
    let finishedToday = false;
    const dm = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(ex.date);
    if (dm) {
      try {
        const iso = `${dm[1]}-${dm[2]!.padStart(2, '0')}-${dm[3]!.padStart(2, '0')}`;
        const exUtc = parseIsoDate(iso).getTime();
        daysLeft = Math.round((exUtc - todayUtc) / (24 * 3600 * 1000));
        if (daysLeft === 0 && nowMinutes !== undefined) {
          const tm = /(\d{1,2}):(\d{2})\s*[-~至–—～]\s*(\d{1,2}):(\d{2})/.exec(ex.timeRange.replace(/：/g, ':'));
          if (tm) {
            const endMins = Number.parseInt(tm[3]!, 10) * 60 + Number.parseInt(tm[4]!, 10);
            if (nowMinutes >= endMins) {
              finishedToday = true;
            }
          }
        }
      } catch {
        daysLeft = null;
      }
    }
    return {
      ...(ex.courseCode ? { courseCode: ex.courseCode } : {}),
      courseName: ex.courseName,
      examTypeName: ex.examTypeName,
      date: ex.date,
      timeRange: ex.timeRange,
      address: ex.address,
      seat: ex.seat,
      status: ex.status,
      daysLeft,
      finishedToday,
    };
  });
  return list
    .filter((e) => !e.finishedToday && (e.daysLeft === null || e.daysLeft >= 0))
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999) ||
      a.timeRange.replace(/^(\d):/, '0$1:').localeCompare(b.timeRange.replace(/^(\d):/, '0$1:')))
    .map(({ finishedToday: _drop, ...rest }) => rest);
}

export class TodayService {
  constructor(
    private readonly auth: UestcAuth,
    private readonly power: PowerService,
    private readonly life: CampusLifeService,
    private readonly mooc?: MoocService
  ) {}

  async buildBrief(options: {
    offline?: boolean;
    nowDate?: Date;
    includeInboxDetails?: boolean;
    includeJwcNotices?: boolean;
  } = {}): Promise<TodayBriefReport> {
    const now = options.nowDate ?? new Date();
    const bj = new Date(now.getTime() + 8 * 3600 * 1000);
    const beijingDate = bj.toISOString().slice(0, 10);
    const hh = bj.getUTCHours();
    const mm = bj.getUTCMinutes();
    const beijingTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const nowMinutes = hh * 60 + mm;
    const jsDow = bj.getUTCDay();
    const dayOfWeek = jsDow === 0 ? 7 : jsDow;
    const weekdayLabel = WEEKDAY_LABELS[dayOfWeek] ?? '';

    const rawCache = this.auth.store.loadAcademicCache();
    const authPrincipal = this.auth.getPrincipal();
    const own: AcademicCacheStore = authPrincipal && rawCache.principal && rawCache.principal !== authPrincipal
      ? { v: 1 } : rawCache;
    const overrides = own.calendar ?? [];
    const cal = this.life.getCalendar({ nowDate: now, overrides });
    const term = cal.currentTerm
      ? {
          academicYear: cal.currentTerm.academicYear,
          semester: cal.currentTerm.semester,
          startDate: cal.currentTerm.startDate,
          totalWeeks: cal.currentTerm.totalWeeks,
          currentWeek: cal.currentWeek,
        }
      : null;

    const tomorrowUtc = addDaysUtc(parseIsoDate(beijingDate), 1);
    const tomorrowYmd = formatUtcYmd(tomorrowUtc);
    const tomorrowIso = `${tomorrowYmd.slice(0, 4)}-${tomorrowYmd.slice(4, 6)}-${tomorrowYmd.slice(6, 8)}`;
    const tomorrowCal = this.life.getCalendar({ overrides, nowDate: new Date(Date.parse(`${tomorrowIso}T04:00:00Z`)) });
    const tomorrowDow = dayOfWeek === 7 ? 1 : dayOfWeek + 1;

    const known = this.auth.getCachedSemesters()?.items;
    const cache = currentAcademic(own, term, known);
    const tomorrowCache = currentAcademic(own, tomorrowCal.currentTerm, known);
    const courses = cache.schedule?.courses ?? [];
    const exams = cache.exams?.exams ?? [];
    const todayClasses = filterClassesForDay(courses, term?.currentWeek ?? null, dayOfWeek, nowMinutes);
    const tomorrowClasses = filterClassesForDay(tomorrowCache.schedule?.courses || [], tomorrowCal.currentWeek, tomorrowDow);
    const upcomingExams = computeUpcomingExams(exams, beijingDate, nowMinutes);

    const nextBus = this.life.getNextBusSchedule('all', now);
    const degraded: string[] = [];
    const alerts: TodayAlert[] = [];

    let livePower: PowerInfo | undefined;
    let trend: PowerTrendReport | undefined;
    let ecardData: TodayBriefReport['ecard'];
    let inbox: PortalInboxReport | undefined;
    let loans: { currentLoanCount: number } | undefined;
    let moocTodos: MoocTodoItem[] | undefined;
    let notices: PortalNoticeItem[] = [];
    let portalNoticeTotal: number | undefined;
    const publicNotices = options.includeJwcNotices && !options.offline ? getJwcNotices(this.auth.http) : null;

    const hasSession = this.auth.cookies.hasCookie('CASTGC');
    if (!options.offline && hasSession) {
      const settled = await Promise.allSettled([
        this.power.query(),
        this.life.getEcardInfo(),
        this.life.getPortalInbox(6, options.includeInboxDetails),
        this.life.getLibraryLoans(),
        this.life.getPortalNotices(5),
        this.mooc ? this.mooc.listTodos() : Promise.resolve(null),
      ]);

      if (settled[0].status === 'fulfilled') {
        livePower = settled[0].value;
      } else {
        // The portal can briefly report no room while establishing the SSO session.
        if (settled[0].reason?.message === '学生住宿信息不存在') {
          try { livePower = await this.power.query(); } catch { /* Keep the original diagnostic. */ }
          if (!livePower) degraded.push('power(学校门户暂未返回住宿信息，请稍后刷新)');
        } else {
          degraded.push('power(电费实时查询失败，请稍后刷新)');
        }
      }

      if (settled[1].status === 'fulfilled') {
        const ec = settled[1].value;
        ecardData = {
          ...(ec.balanceCny !== undefined ? { balanceCny: ec.balanceCny } : {}),
          ...(ec.statusText ? { statusText: ec.statusText } : {}),
          ...(ec.cardNo ? { cardNo: ec.cardNo } : {}),
          ...(ec.validUntil ? { validUntil: ec.validUntil } : {}),
        };
      } else {
        degraded.push('ecard');
      }

      if (settled[2].status === 'fulfilled') {
        inbox = settled[2].value;
      } else {
        degraded.push('inbox');
      }

      if (settled[3].status === 'fulfilled') {
        loans = { currentLoanCount: settled[3].value.currentLoanCount };
      } else {
        degraded.push('loans');
      }

      if (settled[4].status === 'fulfilled') {
        notices = settled[4].value.notices;
        portalNoticeTotal = settled[4].value.total;
      } else {
        degraded.push('notices');
      }

      if (this.mooc) {
        if (settled[5].status === 'fulfilled' && settled[5].value) {
          moocTodos = settled[5].value.todos;
          if (moocTodos.length > 0) {
            alerts.push({
              level: 'info',
              category: 'mooc',
              title: `成电学堂有 ${moocTodos.length} 项待办任务`,
              detail: moocTodos.slice(0, 3).map((t) => t.title || t.courseName).join('；'),
            });
          }
        } else {
          degraded.push('mooc');
        }
      }
    } else if (!hasSession) {
      degraded.push('未登录统一身份认证（仅展示本地缓存与免认证数据）');
    }

    try {
      trend = this.power.getTrend(livePower?.roomName, 30);
    } catch {
      // 尚无本地电费快照
    }

    let powerSummary: TodayBriefReport['power'];
    if (livePower) {
      powerSummary = {
        roomName: livePower.roomName,
        remainingEnergyKwh: livePower.remainingEnergyKwh,
        remainingMoneyCny: livePower.remainingMoneyCny,
        lowEnergyWarning: livePower.lowEnergyWarning,
        avgDailyEnergyKwh: trend?.avgDailyEnergyKwh ?? null,
        estimatedDaysRemaining: trend?.estimatedDaysRemaining ?? null,
        live: true,
      };
    } else if (trend?.latest) {
      powerSummary = {
        roomName: trend.roomName,
        remainingEnergyKwh: trend.latest.remainingEnergyKwh,
        remainingMoneyCny: trend.latest.remainingMoneyCny,
        lowEnergyWarning: trend.latest.remainingEnergyKwh < 10 || trend.latest.remainingMoneyCny < 10,
        avgDailyEnergyKwh: trend.avgDailyEnergyKwh,
        estimatedDaysRemaining: trend.estimatedDaysRemaining,
        live: false,
      };
    }

    if (powerSummary) {
      if (powerSummary.remainingEnergyKwh < 10 || powerSummary.remainingMoneyCny < 10) {
        alerts.push({
          level: 'danger',
          category: 'power',
          title: '宿舍电费告急',
          detail: `宿舍 ${powerSummary.roomName} 仅剩 ${powerSummary.remainingEnergyKwh} 度（${powerSummary.remainingMoneyCny} 元），请尽快充值`,
        });
      } else if (powerSummary.remainingEnergyKwh < 25) {
        alerts.push({
          level: 'warn',
          category: 'power',
          title: '宿舍电量偏低',
          detail: `宿舍 ${powerSummary.roomName} 剩余 ${powerSummary.remainingEnergyKwh} 度（${powerSummary.remainingMoneyCny} 元）`,
        });
      }
    }
    if (ecardData?.balanceCny !== undefined && ecardData.balanceCny < 20) {
      alerts.push({
        level: 'warn',
        category: 'ecard',
        title: '一卡通余额偏低',
        detail: `校园一卡通当前余额 ${ecardData.balanceCny.toFixed(2)} 元，建议提前充值`,
      });
    }
    const nearExam = upcomingExams.find((e) => e.daysLeft !== null && e.daysLeft <= 14);
    if (nearExam) {
      alerts.push({
        level: nearExam.daysLeft! <= 3 ? 'danger' : 'warn',
        category: 'exam',
        title: `近期考试倒计时（${nearExam.daysLeft} 天）`,
        detail: `${nearExam.courseName} · ${nearExam.date} ${nearExam.timeRange} · ${nearExam.address}${nearExam.seat ? `（${nearExam.seat}座）` : ''}`,
      });
    }
    if (inbox && (inbox.todoCount > 0 || inbox.unreadEmails > 0)) {
      alerts.push({
        level: 'info',
        category: 'inbox',
        title: '有待处理校园消息',
        detail: `未读邮件 ${inbox.unreadEmails} 封，大厅待办 ${inbox.todoCount} 项`,
      });
    }
    if (!cache.schedule && own.schedule) {
      alerts.push({level:'warn',category:'cache',title:'本学期课表尚未同步',detail:'已保留其他学期的记录，请点击同步课表。'});
    } else if (!cache.schedule) {
      alerts.push({
        level: 'info',
        category: 'cache',
        title: '尚未同步本地课表缓存',
        detail: '运行 `uestc eams sync --webvpn` 同步一次后，今日简报和控制台即可离线秒显课表与考表',
      });
    } else if (term && cache.schedule.semesterLabel) {
      const lm = /^(\d{4}-\d{4})-([12])$/.exec(cache.schedule.semesterLabel.trim());
      const expectedTermStr = lm ? (lm[2] === '1' ? '第1学期' : '第2学期') : '';
      if (lm && (lm[1] !== term.academicYear || !term.semester.includes(expectedTermStr))) {
        alerts.push({
          level: 'warn',
          category: 'cache',
          title: '本地课表缓存与当前学期不一致',
          detail: `缓存为 ${cache.schedule.semesterLabel}，当前校历为 ${term.academicYear} ${term.semester}，建议重新运行 \`uestc eams sync --webvpn\``,
        });
      }
    }

    const jwc = await publicNotices;
    if (jwc) {
      notices = [...notices, ...jwc.notices].sort((a, b) =>
        Number(b.isTop) - Number(a.isTop) || b.publishTime.localeCompare(a.publishTime)
      );
    }
    const finalPrincipal = this.auth.getPrincipal() ?? (!hasSession ? (cache.principal ?? null) : null);

    return {
      generatedAt: now.getTime(),
      beijingDate,
      beijingTime,
      dayOfWeek,
      weekdayLabel,
      principal: finalPrincipal,
      term,
      todayClasses,
      tomorrowClasses,
      tomorrowWeek: tomorrowCal.currentWeek,
      upcomingExams,
      cacheStatus: {
        ...(cache.schedule?.imported ? { scheduleImported: true } : {}),
        ...(cache.exams?.imported ? { examsImported: true } : {}),
        hasSchedule: Boolean(cache.schedule),
        ...(cache.schedule?.syncedAt !== undefined ? { scheduleSyncedAt: cache.schedule.syncedAt } : {}),
        scheduleCourseCount: courses.length,
        ...(cache.schedule?.semesterId ? { semesterId: cache.schedule.semesterId } : {}),
        hasExams: Boolean(cache.exams),
        ...(cache.exams?.syncedAt !== undefined ? { examsSyncedAt: cache.exams.syncedAt } : {}),
        examsCount: exams.length,
      },
      ...(powerSummary ? { power: powerSummary } : {}),
      ...(ecardData ? { ecard: ecardData } : {}),
      ...(inbox ? { inbox } : {}),
      ...(loans ? { loans } : {}),
      ...(moocTodos !== undefined ? { moocTodos } : {}),
      notices,
      ...(portalNoticeTotal !== undefined ? { portalNoticeTotal } : {}),
      ...(jwc?.unavailable.length ? { jwcUnavailable: jwc.unavailable } : {}),
      nextBus,
      alerts,
      degraded,
    };
  }
}
