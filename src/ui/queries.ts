import { currentAcademic } from '../modules/terms.js';
import { AppError } from '../core/errors.js';
import { parseIsoDate } from '../core/ics.js';
import { isLoopbackHost } from '../core/http.js';
import { EamsService } from '../modules/eams.js';
import { SubsystemManager } from '../auth/subsystem.js';
import { getJwcNotices } from '../modules/jwc.js';
import { extraNotices } from '../modules/news.js';
import { renderBillsXlsx, renderGradesXlsx } from '../core/calendar-xlsx.js';
import type { UiServerDeps } from './server.js';

export function academicService(deps: UiServerDeps) {
  if (deps.auth.http.useWebVpn || (deps.eamsBase && isLoopbackHost(new URL(deps.eamsBase).hostname))) {
    return deps.eams;
  }
  const http = deps.auth.http.clone({ useWebVpn: true });
  return new EamsService(deps.auth, new SubsystemManager(deps.auth, http), deps.eamsBase, http);
}

export async function campusQuery(deps: UiServerDeps, url: URL) {
  const query = url.searchParams;
  const page = Number(query.get('page') ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 999) throw new AppError('input', '页码无效');
  const semesterId = query.get('term') || '';
  if (url.pathname !== '/api/campus/graduate' && semesterId && !/^\d{1,10}$/.test(semesterId))
    throw new AppError('input', '学期编号无效');
  const academic = academicService(deps);
  switch (url.pathname) {
    case '/api/campus/jwc':
      return getJwcNotices(deps.auth.http);
    case '/api/campus/local': {
      const brief = await deps.today.buildBrief({ offline: true });
      const raw = deps.auth.store.loadAcademicCache();
      const cache = currentAcademic(raw, brief.term, deps.auth.getCachedSemesters()?.items);
      if (cache.principal && cache.principal !== deps.auth.getPrincipal())
        throw new AppError('unauthenticated', '请先登录');
      return {
        brief,
        connected: deps.auth.cookies.hasCookie('CASTGC'),
        calendar: deps.life.getCalendar({ overrides: raw.calendar ?? [] }).terms,
        courses: cache.schedule?.courses ?? [],
        exams: cache.exams?.exams ?? [],
        examScope: cache.exams ? { term: cache.exams.semesterId, type: cache.exams.examType } : null,
        history: brief.power ? deps.power.getHistory(brief.power.roomName, 60).snapshots : [],
        trend: brief.power ? deps.power.getTrend(brief.power.roomName, 30) : null,
      };
    }
    case '/api/campus/profile':
      return { displayName: await deps.life.getPortalDisplayName() };
    case '/api/campus/loans':
      return { currentLoanCount: (await deps.life.getLibraryLoans()).currentLoanCount };
    case '/api/campus/exam-check': {
      const examType = query.get('type');
      if (
        !semesterId ||
        !(examType === '1' || examType === '2' || examType === '3' || examType === '4' || examType === 'all')
      )
        throw new AppError('input', '请选择学期和考试类型');
      return academic.getExams({ semesterId, examType, refresh: true, preview: true });
    }
    case '/api/campus/compare':
    case '/api/campus/week':
      if (!semesterId) throw new AppError('input', '请选择学期');
      return academic.getSchedule({ semesterId, preview: true, refresh: url.pathname.endsWith('compare') });
    case '/api/campus/terms':
      return academic.listSemesters();
    case '/api/campus/graduate': {
      if (!deps.grad) throw new AppError('service', '未启用研究生教务');
      const mode = query.get('mode');
      if (mode === 'grades') return deps.grad.getGrades();
      if (mode === 'exams') return deps.grad.getExams();
      if (mode !== 'schedule' || semesterId.length > 40) throw new AppError('input', '不支持的查询');
      return deps.grad.getSchedule(semesterId ? { term: semesterId } : {});
    }
    case '/api/campus/gpa':
      return academic.getGpa();
    case '/api/campus/grades':
    case '/api/campus/grades.xlsx': {
      const usual = query.get('mode') === 'usual';
      const result = await academic.getGrades({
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
      const result = await academic.queryFreeClassrooms({
        date: query.get('date') || '',
        sections: query.get('sections') || '1-2',
        campusId,
        buildingId,
      });
      return { rooms: result.classrooms, note: result.note };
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
    default:
      throw new AppError('input', '未知查询');
  }
}
