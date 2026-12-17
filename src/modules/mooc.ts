import type { UestcAuth } from '../auth/idas.js';
import { assertNotAntiBotChallenge, looksUnauthenticated, type SubsystemManager } from '../auth/subsystem.js';
import { AppError } from '../core/errors.js';
import { sanitizeExternalText } from '../core/redact.js';

export interface MoocSemesterItem {
  id: number;
  name: string;
  realName: string;
  academicYearId: number | null;
  isActive: boolean;
}

export interface MoocCourseItem {
  id: string;
  name: string;
  courseCode: string;
  credit: number | null;
  department: string;
  semester: string;
  academicYear: string;
  instructors: string[];
  startDate: string;
  endDate: string;
  compulsory: boolean | null;
  studentCount: number | null;
}

export interface MoocTodoItem {
  id: string;
  title: string;
  type: string;
  courseId: string;
  courseName: string;
  endTime: string;
  isLocked: boolean;
  status: string;
}

export interface MoocCourseActivity {
  id: string;
  title: string;
  type: string;
  startTime: string;
  endTime: string;
  status: string;
}

export interface MoocCourseBulletin {
  id: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface MoocCourseSummary {
  courseId: string;
  homeworks: MoocCourseActivity[];
  exams: MoocCourseActivity[];
  bulletins: MoocCourseBulletin[];
}

function asString(value: unknown, maxLen = 240): string {
  if (typeof value === 'string') return sanitizeExternalText(value, maxLen);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function asNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export class MoocService {
  private readonly moocBase: string;
  private apiBootstrappedAt = 0;
  private inFlightBootstrap: Promise<void> | null = null;

  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    moocBase = 'https://mooc2.uestc.edu.cn'
  ) {
    this.moocBase = moocBase.replace(/\/+$/, '');
  }

  private async ensureMoocApiReady(force = false): Promise<void> {
    if (!force && Date.now() - this.apiBootstrappedAt < 10 * 60_000) {
      return;
    }
    if (this.inFlightBootstrap) {
      return this.inFlightBootstrap;
    }
    const p = (async () => {
      const resp = await this.auth.http.get(`${this.moocBase}/user/index`, {
        channel: 'campus',
      });
      assertNotAntiBotChallenge(resp, '成电学堂 (MOOC)');
      if (resp.status === 401 || resp.status === 403 || looksUnauthenticated(resp)) {
        this.apiBootstrappedAt = 0;
        throw new AppError('unauthenticated', '成电学堂 (MOOC) 会话未就绪，请先登录统一身份认证', {
          hint: '请执行 `uestc auth login-wechat` 或 `uestc auth login` 后重试',
        });
      }
      if (resp.status < 200 || resp.status >= 300) {
        throw new AppError('service', `成电学堂 (MOOC) 页面访问失败（HTTP ${resp.status}）`);
      }
      this.apiBootstrappedAt = Date.now();
    })().finally(() => {
      this.inFlightBootstrap = null;
    });
    this.inFlightBootstrap = p;
    return p;
  }

  private async getJson<T>(endpoint: string): Promise<T> {
    return this.subsystems.withReadRetry('mooc', async () => {
      await this.ensureMoocApiReady(false);
      const url = `${this.moocBase}${endpoint}`;
      const resp = await this.auth.http.get(url, {
        channel: 'campus',
        headers: {
          Accept: 'application/json, text/plain, */*',
          Referer: `${this.moocBase}/user/index`,
        },
      });
      assertNotAntiBotChallenge(resp, '成电学堂 (MOOC)');
      if (resp.status === 401 || resp.status === 403 || looksUnauthenticated(resp)) {
        this.apiBootstrappedAt = 0;
        throw new AppError('unauthenticated', '成电学堂 (MOOC) 登录态已失效，请重新登录');
      }
      if (resp.status < 200 || resp.status >= 300) {
        throw new AppError('service', `成电学堂 (MOOC) 接口请求失败（HTTP ${resp.status}）`);
      }
      try {
        return JSON.parse(resp.body) as T;
      } catch {
        throw new AppError('schema_changed', '成电学堂 (MOOC) 接口返回非 JSON 数据');
      }
    });
  }

  async listSemesters(): Promise<{ count: number; semesters: MoocSemesterItem[] }> {
    const data = await this.getJson<{ semesters?: Array<Record<string, unknown>> }>('/api/my-semesters');
    if (!Array.isArray(data.semesters)) {
      throw new AppError('schema_changed', '成电学堂学期接口缺少 semesters 字段');
    }
    const rawList = data.semesters;
    const semesters: MoocSemesterItem[] = rawList
      .map((item) => ({
        id: asNumberOrNull(item.id) ?? 0,
        name: asString(item.name, 120),
        realName: asString(item.real_name, 120),
        academicYearId: asNumberOrNull(item.academic_year_id),
        isActive: Boolean(item.is_active),
      }))
      .filter((item) => item.id > 0 && item.name);
    return { count: semesters.length, semesters };
  }

  async listCourses(options: { page?: number; pageSize?: number; semesterId?: number } = {}): Promise<{
    page: number;
    pageSize: number;
    count: number;
    courses: MoocCourseItem[];
  }> {
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    if (!Number.isInteger(page) || page < 1 || page > 100) {
      throw new AppError('input', 'page 必须为 1 至 100 的整数');
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw new AppError('input', 'pageSize 必须为 1 至 100 的整数');
    }
    if (options.semesterId !== undefined && (!Number.isInteger(options.semesterId) || options.semesterId < 1)) {
      throw new AppError('input', 'semesterId 必须为正整数');
    }
    const data = await this.getJson<{ courses?: Array<Record<string, unknown>> }>(
      `/api/my-courses?page=${page}&page_size=${pageSize}`
    );
    if (!Array.isArray(data.courses)) {
      throw new AppError('schema_changed', '成电学堂课程接口缺少 courses 字段');
    }
    const rawCourses = data.courses;
    let courses: MoocCourseItem[] = rawCourses.map((raw) => {
      const dept = (raw.department && typeof raw.department === 'object' ? raw.department : {}) as Record<string, unknown>;
      const sem = (raw.semester && typeof raw.semester === 'object' ? raw.semester : {}) as Record<string, unknown>;
      const yr = (raw.academic_year && typeof raw.academic_year === 'object' ? raw.academic_year : {}) as Record<
        string,
        unknown
      >;
      const attrs = (raw.course_attributes && typeof raw.course_attributes === 'object'
        ? raw.course_attributes
        : {}) as Record<string, unknown>;
      const instructorsRaw = Array.isArray(raw.instructors) ? raw.instructors : [];
      const instructors = instructorsRaw
        .map((item) =>
          item && typeof item === 'object' ? asString((item as Record<string, unknown>).name, 60) : asString(item, 60)
        )
        .filter(Boolean);
      return {
        id: asString(raw.id, 32),
        name: asString(raw.name, 200),
        courseCode: asString(raw.course_code, 80),
        credit: asNumberOrNull(raw.credit),
        department: asString(dept.name, 120),
        semester: asString(sem.name ?? sem.real_name, 80),
        academicYear: asString(yr.name, 40),
        instructors,
        startDate: asString(raw.start_date, 40),
        endDate: asString(raw.end_date, 40),
        compulsory: typeof raw.compulsory === 'boolean' ? raw.compulsory : null,
        studentCount: asNumberOrNull(attrs.student_count),
      };
    });
    if (options.semesterId !== undefined) {
      courses = courses.filter((_, idx) => {
        const raw = rawCourses[idx];
        const semId =
          raw && typeof raw.semester === 'object' && raw.semester
            ? asNumberOrNull((raw.semester as Record<string, unknown>).id)
            : asNumberOrNull(raw?.semester_id);
        return semId === options.semesterId;
      });
    }
    return {
      page,
      pageSize,
      count: courses.length,
      courses,
    };
  }

  async listTodos(): Promise<{ count: number; todos: MoocTodoItem[] }> {
    const data = await this.getJson<{ todo_list?: Array<Record<string, unknown>> }>('/api/todos?no-intercept=true');
    if (!Array.isArray(data.todo_list)) {
      throw new AppError('schema_changed', '成电学堂待办接口缺少 todo_list 字段');
    }
    const rawTodos = data.todo_list;
    const todos: MoocTodoItem[] = rawTodos.map((item) => ({
      id: asString(item.id, 32),
      title: asString(item.title ?? item.name, 200),
      type: asString(item.type, 40),
      courseId: asString(item.course_id, 32),
      courseName: asString(item.course_name, 160),
      endTime: asString(item.end_time ?? item.deadline, 48),
      isLocked: Boolean(item.is_locked),
      status: asString(item.status, 40),
    }));
    return { count: todos.length, todos };
  }

  async getCourseSummary(courseId: string): Promise<MoocCourseSummary> {
    if (!/^\d{1,12}$/.test(courseId)) {
      throw new AppError('input', `无效的成电学堂课程编号：${courseId}`);
    }
    const [hwResp, examResp, bulletinResp] = await Promise.all([
      this.getJson<{ homework_activities?: Array<Record<string, unknown>> }>(
        `/api/courses/${courseId}/homework-activities`
      ),
      this.getJson<{ exams?: Array<Record<string, unknown>> }>(`/api/courses/${courseId}/exams`),
      this.getJson<{ bulletins?: Array<Record<string, unknown>> }>(`/api/courses/${courseId}/bulletins`),
    ]);
    const homeworks: MoocCourseActivity[] = (
      Array.isArray(hwResp.homework_activities) ? hwResp.homework_activities : []
    ).map((item) => ({
      id: asString(item.id, 32),
      title: asString(item.title ?? item.name, 200),
      type: asString(item.type || 'homework', 40),
      startTime: asString(item.start_time, 48),
      endTime: asString(item.end_time, 48),
      status: asString(item.submit_status ?? item.status, 40),
    }));
    const exams: MoocCourseActivity[] = (Array.isArray(examResp.exams) ? examResp.exams : []).map((item) => ({
      id: asString(item.id, 32),
      title: asString(item.title ?? item.name, 200),
      type: asString(item.type || 'exam', 40),
      startTime: asString(item.start_time, 48),
      endTime: asString(item.end_time ?? item.submit_end_time, 48),
      status: asString(item.status ?? item.announce_score_status, 40),
    }));
    const bulletins: MoocCourseBulletin[] = (Array.isArray(bulletinResp.bulletins) ? bulletinResp.bulletins : []).map(
      (item) => ({
        id: asString(item.id, 32),
        title: asString(item.title, 200),
        content: asString(item.content, 600),
        createdAt: asString(item.created_at ?? item.updated_at, 48),
      })
    );
    return {
      courseId,
      homeworks,
      exams,
      bulletins,
    };
  }
}
