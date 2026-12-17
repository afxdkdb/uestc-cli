import { AppError } from '../core/errors.js';
import type { UiServerDeps } from './server.js';

export function demoQuery(url: URL, deps: UiServerDeps, now = new Date()) {
  const bj = new Date(now.getTime() + 28800000),
    weekday = bj.getUTCDay() || 7;
  const shift = (n: number) => new Date(+bj + n * 86400000).toISOString().slice(0, 10);
  const time = bj.toISOString().slice(11, 16),
    year = bj.getUTCFullYear();
  const names = ['高等数学', '数据结构', '大学英语', '电路实验', '计算机网络', '科技写作'];
  const terms = [year + '-' + (year + 1) + '-1', year - 1 + '-' + year + '-2'];
  const courses = names.map((courseName, i) => {
    const dayOfWeek = (weekday + i) % 7 || 7,
      startSection = 1 + 2 * (i % 4);
    return {
      courseName,
      dayOfWeek,
      startSection,
      endSection: startSection + 1,
      teacher: '示例教师 ' + (i + 1),
      room: (i % 2 ? '沙河校区 实验楼' : '清水河校区 教学楼') + ' A30' + i,
      weeks: [7, 8, 9, 10],
      weeksText: '7–10 周',
      slots: [{ dayOfWeek, startSection, endSection: startSection + 1 }],
    };
  });
  const exams = names.slice(0, 4).map((courseName, i) => ({
    courseName,
    courseCode: 'DEMO' + i,
    examType: 1,
    examTypeName: '期末考试',
    date: shift(i * 5 - 1),
    daysLeft: i * 5 - 1,
    timeRange: '10:20-12:20',
    address: '教学楼 A30' + i,
    seat: String(8 + i),
    status: '正常',
  }));
  const items = names.map((courseName, i) => ({
    courseName,
    courseCode: 'DEMO' + i,
    semester: terms[i % 2],
    courseType: i % 2 ? '选修' : '必修',
    credit: '2',
    score: String(80 + 3 * i),
    finalScore: String(80 + 3 * i),
    gpa: (3 + i * 0.17).toFixed(2),
  }));
  const notices = [
    {
      id: '1',
      title: '示例 · 创新项目报名截止 ' + shift(3) + ' 17:00',
      publishTime: shift(0),
      department: '模拟数据',
    },
  ];
  const inbox = {
    unreadMessages: 0,
    unreadEmails: 0,
    messages: [],
    messageTotal: 0,
    todoCount: 1,
    todos: [{ title: '示例 · 提交课程设计', status: '未完成' }],
  };
  const powerHistory = Array.from({ length: 10 }, (_, i) => ({
    ts: +now - (9 - i) * 86400000,
    remainingEnergy: 100 - i * 3,
    remainingMoney: 50 - i * 1.5,
    roomName: '演示宿舍',
  }));
  const classes = (day: number) =>
    courses
      .filter((c) => c.dayOfWeek === day)
      .map((c) => {
        const startTime = ['08:30', '10:20', '14:30', '16:20'][(c.startSection - 1) / 2]!;
        const endTime = ['10:05', '11:55', '16:05', '17:55'][(c.startSection - 1) / 2]!;
        return {
          ...c,
          startTime,
          endTime,
          status: endTime <= time ? 'finished' : startTime <= time ? 'ongoing' : 'upcoming',
        };
      });
  switch (url.pathname) {
    case '/api/dashboard':
      return {
        mode: 'demo',
        health: 'active',
        brief: {
          principal: 'local-demo-only',
          displayName: '演示同学',
          beijingDate: shift(0),
          beijingTime: time,
          generatedAt: +now,
          dayOfWeek: weekday,
          weekdayLabel: '星期' + '一二三四五六日'[weekday - 1],
          term: {
            academicYear: year + '-' + (year + 1),
            semester: '第1学期',
            startDate: shift(1 - weekday - 49),
            currentWeek: 8,
            totalWeeks: 20,
          },
          todayClasses: classes(weekday),
          tomorrowClasses: classes((weekday % 7) + 1),
          cacheStatus: {
            hasSchedule: true,
            hasExams: true,
            semesterId: '1',
            scheduleSyncedAt: +now,
            examsSyncedAt: +now,
          },
          upcomingExams: exams.slice(1),
          power: {
            roomName: '演示宿舍',
            remainingEnergyKwh: 73,
            remainingMoneyCny: 36.5,
            estimatedDaysRemaining: 24,
            live: false,
          },
          ecard: { balanceCny: 126.5, statusText: '示例' },
          inbox,
          notices,
          alerts: [],
          loans: { currentLoanCount: 2 },
          nextBus: deps.life.getNextBusSchedule('all', now),
          degraded: [],
        },
        courses,
        exams,
        examScope: { term: '1', type: 'all' },
        powerHistory,
        powerTrend: null,
      };
    case '/api/session':
      return { health: 'active' };
    case '/api/campus/grades':
      return {
        items: items.filter(
          (_, i) => !url.searchParams.get('term') || String((i % 2) + 1) === url.searchParams.get('term')
        ),
        summary: [{ isTotal: true, gpa: '3.43', totalCredits: '12', courseCount: '6' }],
      };
    case '/api/campus/graduate':
      return { items, exams, courses, count: items.length };
    case '/api/campus/terms':
      return terms.map((label, i) => ({ label, id: String(i + 1) }));
    case '/api/campus/exam-check':
      return { semesterId: '1', exams };
    case '/api/campus/week':
    case '/api/campus/compare':
      return { courses };
    case '/api/campus/rooms':
      return {
        note: '演示排课数据，实际开放情况请现场核实。',
        rooms: [
          { 教室名称: '教学楼 A301', 校区: '清水河', 状态: '未排课', 有课节次: '' },
          { 教室名称: '教学楼 A203', 校区: '沙河', 状态: '未排课', 有课节次: '' },
        ],
      };
    case '/api/campus/bills':
      return {
        bills: powerHistory.map((_, i) => ({
          商户: i % 2 ? '模拟食堂' : '模拟超市',
          交易时间: shift(-i),
          交易金额: String(-10 - i),
          交易类型: '消费',
        })),
      };
    case '/api/campus/inbox':
      return inbox;
    case '/api/campus/news':
      return { notices: [] };
    case '/api/campus/notices':
    case '/api/campus/jwc':
      return { notices };
    case '/api/notice/detail':
      return { id: '1', parts: [{ text: '此条为模拟通知，仅用于体验日程。' }] };
    default:
      throw new AppError('input', '演示模式不访问真实校园服务');
  }
}
