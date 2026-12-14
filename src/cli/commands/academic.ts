import { AppError } from '../../core/errors.js';
import type { EamsService } from '../../modules/eams.js';
import type { GradService } from '../../modules/grad.js';
import { getBoolFlag, getStringFlag } from '../args.js';

export async function handleEamsCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  eams: EamsService
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError(
      'input',
      '缺少 eams 子命令（sync / semesters / schedule / grades / gpa / exams / profile / classroom）'
    );
  }

  if (action === 'sync') {
    const semesterId = getStringFlag(flags, 'semester');
    return eams.syncAcademicCache(semesterId);
  }

  if (action === 'semesters') {
    const semesters = await eams.listSemesters();
    return { count: semesters.length, semesters };
  }

  if (action === 'schedule') {
    const semesterId = getStringFlag(flags, 'semester');
    const hasIcsFlag = Object.prototype.hasOwnProperty.call(flags, 'ics');
    const icsPath = getStringFlag(flags, 'ics');
    if (hasIcsFlag && (!icsPath || !icsPath.trim())) {
      throw new AppError('input', '--ics 必须指定非空输出路径');
    }
    const startDate = getStringFlag(flags, 'start-date');
    const offline = getBoolFlag(flags, 'offline');
    const refresh = getBoolFlag(flags, 'refresh');
    if (offline && refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    return eams.getSchedule({
      ...(semesterId ? { semesterId } : {}),
      ...(icsPath ? { icsPath } : {}),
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
    const rawType = getStringFlag(flags, 'type') ?? '1';
    if (!['1', '2', '3', '4', 'all'].includes(rawType)) {
      throw new AppError('input', `--type 仅支持 1(期末)/2(期中)/3(补考)/4(缓考)/all，收到：${rawType}`);
    }
    const hasIcsFlag = Object.prototype.hasOwnProperty.call(flags, 'ics');
    const icsPath = getStringFlag(flags, 'ics');
    if (hasIcsFlag && (!icsPath || !icsPath.trim())) {
      throw new AppError('input', '--ics 必须指定非空输出路径');
    }
    const offline = getBoolFlag(flags, 'offline');
    const refresh = getBoolFlag(flags, 'refresh');
    if (offline && refresh) {
      throw new AppError('input', '--offline 与 --refresh 不能同时使用');
    }
    return eams.getExams({
      ...(semesterId ? { semesterId } : {}),
      examType: rawType as '1' | '2' | '3' | '4' | 'all',
      ...(icsPath ? { icsPath } : {}),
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

  throw new AppError('input', `未知 eams 子命令：${action}`);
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
    const hasIcsFlag = Object.prototype.hasOwnProperty.call(flags, 'ics');
    const icsPath = getStringFlag(flags, 'ics');
    if (hasIcsFlag && (!icsPath || !icsPath.trim())) {
      throw new AppError('input', '--ics 必须指定非空输出路径');
    }
    const startDate = getStringFlag(flags, 'start-date');
    return grad.getSchedule({
      ...(term ? { term } : {}),
      ...(icsPath ? { icsPath } : {}),
      ...(startDate ? { startDate } : {}),
    });
  }
  if (action === 'grades') return grad.getGrades();
  if (action === 'exams') return grad.getExams();
  throw new AppError('input', `未知 grad 子命令：${action}`);
}
