import { scheduleLibrary } from './termSchedules.js';
import { currentAcademic } from '../modules/terms.js';
import { AppError } from '../core/errors.js';
import { parseIsoDate } from '../core/ics.js';
import { academicService } from './academicAccess.js';
import { getJwcNotices } from '../modules/jwc.js';
import { extraNotices } from '../modules/news.js';
import { MoocService } from '../modules/mooc.js';
import { getCampusNewsLectures, getGradSchoolNotices } from '../modules/public-feeds.js';
import { ReserveLibService } from '../modules/reservelib.js';
import { SubsystemManager } from '../auth/subsystem.js';
import { renderBillsXlsx, renderGradesXlsx } from '../core/calendar-xlsx.js';
import type { UiServerDeps } from './server.js';

const serviceCache = new WeakMap<UiServerDeps, { mooc?: MoocService; reserveLib?: ReserveLibService }>();

function getMoocService(deps: UiServerDeps): MoocService {
  if (deps.mooc) return deps.mooc;
  let entry = serviceCache.get(deps);
  if (!entry) {
    entry = {};
    serviceCache.set(deps, entry);
  }
  if (!entry.mooc) {
    entry.mooc = new MoocService(deps.auth, new SubsystemManager(deps.auth));
  }
  return entry.mooc;
}

function getReserveLibService(deps: UiServerDeps): ReserveLibService {
  let entry = serviceCache.get(deps);
  if (!entry) {
    entry = {};
    serviceCache.set(deps, entry);
  }
  if (!entry.reserveLib) {
    const http =
      deps.directEams || deps.auth.http.useWebVpn ? deps.auth.http : deps.auth.http.clone({ useWebVpn: true });
    entry.reserveLib = new ReserveLibService(deps.auth, new SubsystemManager(deps.auth, http), undefined, http);
  }
  return entry.reserveLib;
}

export async function campusQuery(deps: UiServerDeps, url: URL, signal?: AbortSignal,
  onIdentity?: (number: string, name: string) => void) {
  const query = url.searchParams;
  const page = Number(query.get('page') ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 999) throw new AppError('input', '页码无效');
  const semesterId = query.get('term') || '';
  if (url.pathname !== '/api/campus/graduate' && semesterId && !/^\d{1,10}$/.test(semesterId))
    throw new AppError('input', '学期编号无效');
  switch (url.pathname) {
    case '/api/campus/jwc':
      return getJwcNotices(deps.auth.http);
    case '/api/campus/local': {
      const brief = await deps.today.buildBrief({ offline: true });
      const raw = deps.auth.store.loadAcademicCache();
      const terms = deps.auth.getCachedSemesters(Infinity)?.items;
      const cache = currentAcademic(raw, brief.term, terms);
      if (cache.principal && cache.principal !== deps.auth.getPrincipal())
        throw new AppError('unauthenticated', '请先登录');
      return {
        brief,
        connected: deps.auth.cookies.hasCookie('CASTGC'),
        calendar: deps.life.getCalendar({ overrides: raw.calendar ?? [] }).terms,
        scheduleTerms: scheduleLibrary(raw, terms),
        courses: cache.schedule?.courses ?? [],
        exams: cache.exams?.exams ?? [],
        examScope: cache.exams ? { term: cache.exams.semesterId, type: cache.exams.examType } : null,
        history: brief.power ? deps.power.getHistory(brief.power.roomName, 60).snapshots : [],
        trend: brief.power ? deps.power.getTrend(brief.power.roomName, 30) : null,
      };
    }
    case '/api/campus/profile':
      return { displayName: await deps.life.getPortalDisplayName(onIdentity) };
    case '/api/campus/loans':
      return { currentLoanCount: (await deps.life.getLibraryLoans()).currentLoanCount };
    case '/api/campus/exam-check': {
      const examType = query.get('type');
      if (
        !semesterId ||
        !(examType === '1' || examType === '2' || examType === '3' || examType === '4' || examType === 'all')
      )
        throw new AppError('input', '请选择学期和考试类型');
      return (await academicService(deps)).getExams({ semesterId, examType, refresh: true, preview: true });
    }
    case '/api/campus/compare':
    case '/api/campus/week':
      if (!semesterId) throw new AppError('input', '请选择学期');
      return (await academicService(deps)).getSchedule({ semesterId, preview: true, refresh: url.pathname.endsWith('compare') });
    case '/api/campus/terms':
      return (await academicService(deps)).listSemesters();
    case '/api/campus/graduate': {
      if (!deps.grad) throw new AppError('service', '未启用研究生教务');
      const mode = query.get('mode');
      if (mode === 'grades') return deps.grad.getGrades();
      if (mode === 'exams') return deps.grad.getExams();
      if (mode !== 'schedule' || semesterId.length > 40) throw new AppError('input', '不支持的查询');
      return deps.grad.getSchedule(semesterId ? { term: semesterId } : {});
    }
    case '/api/campus/gpa':
      return (await academicService(deps)).getGpa();
    case '/api/campus/grades':
    case '/api/campus/grades.xlsx': {
      const usual = query.get('mode') === 'usual';
      const service = await academicService(deps);
      const result = await service.getGrades({
        ...(semesterId ? { semesterId } : {}),
        usual,
        all: !usual && !semesterId && query.get('mode') === 'all',
      });
      return url.pathname.endsWith('.xlsx') ? renderGradesXlsx(result.items) : result;
    }
    case '/api/campus/rooms': {
      const campusId = query.get('campus') || '';
      const buildingId = query.get('building') || '';
      if (![campusId, buildingId].every((x) => /^\d{0,10}$/.test(x)))
        throw new AppError('input', '校区或楼栋编号无效');
      const service = await academicService(deps);
      const result = await service.queryFreeClassrooms({
        date: query.get('date') || '',
        sections: query.get('sections') || '1-2',
        campusId,
        buildingId,
      });
      return { rooms: result.classrooms, note: result.note, examNotice: result.examNotice };
    }
    case '/api/campus/bills.xlsx':
    case '/api/campus/bills': {
      const startDate = query.get('from') ?? '',
        endDate = query.get('to') ?? '';
      const days = (+parseIsoDate(endDate) - +parseIsoDate(startDate)) / 86400000;
      if (days < 0 || days > 92) throw new AppError('input', '每次最多查询 93 天流水');
      const result = await deps.life.getEcardBills({ startDate, endDate });
      return url.pathname.endsWith('.xlsx') ? renderBillsXlsx(result.bills, result.recentOnly) : result;
    }
    case '/api/campus/inbox': {
      const limit = Number(query.get('limit') ?? 6);
      if (![5, 6, 10, 20].includes(limit)) throw new AppError('input', '每页消息条数无效');
      return deps.life.getPortalInbox(limit, true, page);
    }
    case '/api/campus/notices':
      return deps.life.getPortalNotices(5, page);
    case '/api/campus/news':
      return extraNotices(deps.auth.http);
    case '/api/campus/card': {
      const { balanceCny, statusText, validUntil, cardNo } = await deps.life.getEcardInfo();
      return { balanceCny, statusText, validUntil, cardNo };
    }
    case '/api/campus/mooc-courses': {
      const mooc = getMoocService(deps);
      const limit = Number(query.get('limit') ?? 20);
      return mooc.listCourses({
        page,
        pageSize: Number.isSafeInteger(limit) && limit >= 1 && limit <= 100 ? limit : 20,
      });
    }
    case '/api/campus/mooc-todos': {
      const mooc = getMoocService(deps);
      return mooc.listTodos();
    }
    case '/api/campus/mooc-course': {
      const id = query.get('id') ?? '';
      if (!/^\d{1,12}$/.test(id)) throw new AppError('input', '课程编号无效');
      const mooc = getMoocService(deps);
      return mooc.getCourseSummary(id);
    }
    case '/api/campus/plan':
      return (await academicService(deps)).getPlanCompletion();
    case '/api/campus/courses': {
      const keyword = query.get('keyword') ?? '';
      const teacher = query.get('teacher') ?? '';
      const campusId = query.get('campus') ?? '';
      const rawDay = query.get('weekday');
      const weekday = rawDay ? Number(rawDay) : undefined;
      const limit = Number(query.get('limit') ?? 20);
      return (await academicService(deps)).searchPublicCourses({
        ...(signal ? { signal } : {}),
        ...(keyword ? { keyword } : {}),
        ...(teacher ? { teacher } : {}),
        ...(campusId ? { campusId } : {}),
        ...(semesterId ? { semesterId } : {}),
        ...(weekday !== undefined && Number.isInteger(weekday) ? { weekday } : {}),
        page,
        pageSize: Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : 20,
      });
    }
    case '/api/campus/eval':
      return (await academicService(deps)).getEvaluationStatus(semesterId ? { semesterId } : {});
    case '/api/campus/textbooks':
      return (await academicService(deps)).getTextbooks();
    case '/api/campus/flows': {
      const limit = Number(query.get('limit') ?? 10);
      return deps.life.getPortalWorkflows(Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : 10, page);
    }
    case '/api/campus/portal-news': {
      const limit = Number(query.get('limit') ?? 10);
      const tagId = query.get('tag') || undefined;
      return deps.life.getPortalNewsCenter(
        Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : 10,
        page,
        tagId
      );
    }
    case '/api/campus/hot': {
      const limit = Number(query.get('limit') ?? 10);
      return deps.life.getCampusHotArticles(Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : 10);
    }
    case '/api/campus/apps': {
      const q = (query.get('q') ?? '').slice(0, 64);
      const limit = Number(query.get('limit') ?? 20);
      return deps.life.searchPortalApps(q, Number.isSafeInteger(limit) && limit >= 1 && limit <= 100 ? limit : 20);
    }
    case '/api/campus/calendar-sync': {
      const year = query.get('year') || undefined;
      return deps.life.syncCalendarTerms(year);
    }
    case '/api/campus/grad-notices':
      return getGradSchoolNotices(deps.auth.http);
    case '/api/campus/lectures':
      return getCampusNewsLectures(deps.auth.http);
    case '/api/campus/lib-seats':
      return getReserveLibService(deps).getSeatAvailability();
    case '/api/campus/lib-rooms':
      return getReserveLibService(deps).getStudyRoomMenu();
    case '/api/campus/elect-log':
      return (await academicService(deps)).getElectLogs(semesterId ? { semesterId } : {});
    case '/api/campus/elect-results':
      return (await academicService(deps)).getElectResults({
        reuseSchedules: query.get('reuse') === '1',
        ...(semesterId ? { semesterId } : {}), ...(signal ? { signal } : {}),
      });
    case '/api/campus/restudy':
      return (await academicService(deps)).getRestudyApplies(semesterId ? { semesterId } : {});
    case '/api/campus/payment':
      return (await academicService(deps)).getPaymentStatus();
    case '/api/campus/calendar-holidays': {
      const start = query.get('start') || undefined;
      const end = query.get('end') || undefined;
      return deps.life.getCalendarAnnotations(start, end);
    }
    case '/api/campus/resources': {
      const limit = Number(query.get('limit') ?? 20);
      return deps.life.getCampusResources(
        Number.isSafeInteger(limit) && limit >= 1 && limit <= 50 ? limit : 20,
        page
      );
    }
    default:
      throw new AppError('input', '未知查询');
  }
}
