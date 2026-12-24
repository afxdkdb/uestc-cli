import { readFile } from 'node:fs/promises';
import { planCourses } from '../../modules/course-planner.js';
import { AppError } from '../../core/errors.js';
import type { EamsService } from '../../modules/eams.js';
import type { GradService } from '../../modules/grad.js';
import type { MoocService } from '../../modules/mooc.js';
import { getBoolFlag, getCalendarOutput, getIntFlag, getStringFlag } from '../args.js';

export async function handleEamsCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  eams: EamsService
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError(
      'input',
      '缺少 eams 子命令（sync / semesters / schedule / grades / gpa / exams / profile / classroom / plan / planner / courses / eval / textbooks / elect-log / elect-results / restudy / payment）'
    );
  }

  if (action === 'planner') {
    const file = subArgs[1];
    if (!file) throw new AppError('input', '用法：uestc eams planner <方案.json>');
    let input: unknown;
    try {
      input = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    } catch {
      throw new AppError('input', '无法读取方案，请检查文件路径和 JSON 格式');
    }
    return planCourses(input);
  }

  if (action === 'sync') {
    const semesterId = getStringFlag(flags, 'semester');
    const type = getStringFlag(flags, 'type') ?? 'all';
    if (type !== 'all' && type !== '1' && type !== '2' && type !== '3' && type !== '4') {
      throw new AppError('input', '--type 仅支持 all 或 1–4');
    }
    return eams.syncAcademicCache(semesterId, type);
  }

  if (action === 'semesters') {
    const semesters = await eams.listSemesters();
    return { count: semesters.length, semesters };
  }

  if (action === 'schedule') {
    const semesterId = getStringFlag(flags, 'semester');
    const output = getCalendarOutput(flags);
    const startDate = getStringFlag(flags, 'start-date');
    const offline = getBoolFlag(flags, 'offline');
    const refresh = getBoolFlag(flags, 'refresh');
    if (offline && refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    return eams.getSchedule({
      ...(semesterId ? { semesterId } : {}),
      ...output,
      ...(startDate ? { startDate } : {}),
      offline,
      refresh,
    });
  }

  if (action === 'grades') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.getGrades({
      ...(semesterId ? { semesterId } : {}),
      all: getBoolFlag(flags, 'all'),
      usual: getBoolFlag(flags, 'usual'),
    });
  }

  if (action === 'gpa') {
    return eams.getGpa();
  }

  if (action === 'exams') {
    const semesterId = getStringFlag(flags, 'semester');
    const rawType = getStringFlag(flags, 'type') ?? (getBoolFlag(flags, 'offline') ? undefined : '1');
    if (rawType && !['1', '2', '3', '4', 'all'].includes(rawType)) {
      throw new AppError('input', `--type 仅支持 1(期末)/2(期中)/3(补考)/4(缓考)/all，收到：${rawType}`);
    }
    const output = getCalendarOutput(flags);
    const offline = getBoolFlag(flags, 'offline');
    const refresh = getBoolFlag(flags, 'refresh');
    if (offline && refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    return eams.getExams({
      ...(semesterId ? { semesterId } : {}),
      ...(rawType ? { examType: rawType as '1' | '2' | '3' | '4' | 'all' } : {}),
      ...output,
      offline,
      refresh,
    });
  }

  if (action === 'profile') {
    return eams.getProfile();
  }

  if (action === 'classroom') {
    const campusId = getStringFlag(flags, 'campus');
    const buildingId = getStringFlag(flags, 'building');
    const date = getStringFlag(flags, 'date');
    const sections = getStringFlag(flags, 'sections');
    return eams.queryFreeClassrooms({
      ...(campusId ? { campusId } : {}),
      ...(buildingId ? { buildingId } : {}),
      ...(date ? { date } : {}),
      ...(sections ? { sections } : {}),
    });
  }

  if (action === 'plan') {
    return eams.getPlanCompletion();
  }

  if (action === 'courses') {
    const keyword = getStringFlag(flags, 'keyword') ?? subArgs.slice(1).join(' ').trim();
    const teacher = getStringFlag(flags, 'teacher');
    const campusId = getStringFlag(flags, 'campus');
    const weekday = getIntFlag(flags, 'weekday', 1, 7);
    const semesterId = getStringFlag(flags, 'semester');
    const page = getIntFlag(flags, 'page', 1, 25);
    const pageSize = getIntFlag(flags, 'limit', 1, 50);
    return eams.searchPublicCourses({
      ...(keyword ? { keyword } : {}),
      ...(teacher ? { teacher } : {}),
      ...(campusId ? { campusId } : {}),
      ...(weekday !== undefined ? { weekday } : {}),
      ...(semesterId ? { semesterId } : {}),
      ...(page !== undefined ? { page } : {}),
      ...(pageSize !== undefined ? { pageSize } : {}),
    });
  }

  if (action === 'eval') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.getEvaluationStatus(semesterId ? { semesterId } : {});
  }

  if (action === 'textbooks') {
    return eams.getTextbooks();
  }

  if (action === 'elect-results') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.getElectResults(semesterId ? { semesterId } : {});
  }

  if (action === 'elect-log') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.getElectLogs(semesterId ? { semesterId } : {});
  }

  if (action === 'restudy') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.getRestudyApplies(semesterId ? { semesterId } : {});
  }

  if (action === 'payment') {
    return eams.getPaymentStatus();
  }

  throw new AppError('input', `未知 eams 子命令：${action}`);
}

export async function handleMoocCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  mooc: MoocService
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError('input', '缺少 mooc 子命令（semesters / courses / todos / course <courseId>）');
  }
  if (action === 'semesters') {
    return mooc.listSemesters();
  }
  if (action === 'courses') {
    const page = getIntFlag(flags, 'page', 1, 100);
    const pageSize = getIntFlag(flags, 'limit', 1, 100);
    const semesterId = getIntFlag(flags, 'semester', 1, 999999);
    return mooc.listCourses({
      ...(page !== undefined ? { page } : {}),
      ...(pageSize !== undefined ? { pageSize } : {}),
      ...(semesterId !== undefined ? { semesterId } : {}),
    });
  }
  if (action === 'todos') {
    return mooc.listTodos();
  }
  if (action === 'course') {
    const courseId = subArgs[1];
    if (!courseId) {
      throw new AppError('input', '请传入课程编号（来源：uestc mooc courses）');
    }
    return mooc.getCourseSummary(courseId);
  }
  throw new AppError('input', `未知 mooc 子命令：${action}`);
}

export async function handleGradCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  grad: GradService
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError('input', '缺少 grad 子命令（profile / schedule / grades / exams）');
  }
  if (action === 'profile') return grad.getProfile();
  if (action === 'schedule') {
    const term = getStringFlag(flags, 'term');
    const output = getCalendarOutput(flags);
    const startDate = getStringFlag(flags, 'start-date');
    return grad.getSchedule({
      ...(term ? { term } : {}),
      ...output,
      ...(startDate ? { startDate } : {}),
    });
  }
  if (action === 'grades') return grad.getGrades();
  if (action === 'exams') return grad.getExams();
  throw new AppError('input', `未知 grad 子命令：${action}`);
}
