import { electionResults } from '../modules/elect-results.js';
import { AppError } from '../core/errors.js';
import { CHARGER_CENTERS, parseChargerCampus } from '../modules/charger.js';
import type { UiServerDeps } from './server.js';

export function demoQuery(url: URL, deps: UiServerDeps, now = new Date()): unknown {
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
    case '/api/selection': {
      const op = url.searchParams.get('op');
      if (op === 'open' || op === 'check') return { owner: 'demo' };
      if (op && ['courses','plan','terms','compare'].includes(op))
        return demoQuery(new URL('/api/campus/' + op + url.search, url), deps, now);
      throw new AppError('input','演示模式不保存选课草稿');
    }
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
          { 教室名称: '品学楼C201', 校区: '清水河', 状态: '未排课', 有课节次: '' },
          { 教室名称: '品学楼C302', 校区: '清水河', 状态: '未排课', 有课节次: '' },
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
    case '/api/campus/grad-notices':
      return {
        notices: [
          {
            id: 'gr:119:15111',
            source: '研究生院·教学管理',
            title: '示例：关于研究生网上评教及选课安排的通知',
            publishTime: shift(-1),
            isTop: false,
            originalUrl: 'https://gr.uestc.edu.cn/tongzhi/119/15111',
          },
        ],
        unavailable: [],
      };
    case '/api/campus/lectures':
      return {
        notices: [
          {
            id: 'news:1016:46455',
            source: '科研学术与讲座',
            title: '示例：成电讲坛学术前沿专题报告预告',
            publishTime: shift(0),
            isTop: false,
            originalUrl: 'https://news.uestc.edu.cn/info/1016/46455.htm',
          },
        ],
        unavailable: [],
      };
    case '/api/campus/mooc-courses':
      return {
        page: 1,
        pageSize: 20,
        count: 1,
        courses: [
          {
            id: '100001',
            name: '示例：离散数学（慕课）',
            courseCode: 'DEMO-MOOC-1',
            credit: 3,
            department: '计算机学院',
            semester: `${year}-${year + 1}第1学期`,
            academicYear: `${year}-${year + 1}`,
            instructors: ['演示教师'],
            startDate: shift(-40),
            endDate: shift(40),
            compulsory: true,
            studentCount: 120,
          },
        ],
      };
    case '/api/campus/mooc-todos':
      return {
        count: 1,
        todos: [
          {
            id: 'todo-1',
            title: '第 3 章在线测验（示例）',
            type: 'exam',
            courseId: '100001',
            courseName: '示例：离散数学（慕课）',
            endTime: shift(2) + ' 23:59',
            isLocked: false,
            status: 'pending',
          },
        ],
      };
    case '/api/campus/plan':
      return {
        summary: {
          studentId: 'demo',
          name: '演示同学',
          grade: String(year),
          level: '本科',
          category: '普通本科生',
          department: '演示学院',
          major: '演示专业',
          requiredCredits: 153.5,
          earnedCredits: 42,
          gpa: '3.43',
          aestheticResult: '进行中',
          auditResult: '未通过',
          auditTime: shift(0),
        },
        groups: [
          { title: '通识教育课', requiredCredits: '41', earnedCredits: '12', gapNote: '缺29分' },
          { title: '专业必修', requiredCredits: '82.5', earnedCredits: '30', gapNote: '缺52.5分' },
          { title: '专业选修', requiredCredits: '30', earnedCredits: '0', gapNote: '缺30分' },
        ],
        courses: [
          {name:'高等数学', code:'DEMO0', group:'通识教育课', credits:'5', earnedCredits:'5', passed:'是'},
          {name:'微积分（示例开课）', code:'CS1001', group:'专业必修', credits:'5', earnedCredits:'0', passed:'否', note:'先修：高等数学'},
          {name:'高级算法设计', code:'CS2010', group:'专业选修', credits:'2', earnedCredits:'0', passed:'否', note:'先修：算法设计'},
          {name:'文化鉴赏', code:'DEMO10', group:'通识教育课', credits:'2', earnedCredits:'0', passed:'否'},
        ],
        groupCount: 3,
        courseCount: 4,
      };
    case '/api/campus/courses':
      return {
        semesterId: '1',
        page: 1,
        pageSize: 20,
        total: 1,
        count: 1,
        items: [
          {
            courseNo: 'DEMO001',
            courseCode: 'CS1001',
            courseName: '微积分（示例开课）',
            credits: '5',
            teacher: '演示教师',
            campus: '清水河',
            department: '数学学院',
            schedule: '星期一 1-2 [1-16]',
            room: '品学楼 A101',
          },
        ],
        campuses: [{ id: '1', label: '清水河校区' }],
      };
    case '/api/campus/eval':
      return {
        semesterId: '1',
        open: false,
        message: '示例模式：当前未处于评教窗口',
        total: 0,
        pendingCount: 0,
        completedCount: 0,
        items: [],
      };
    case '/api/campus/textbooks':
      return {
        open: false,
        message: '示例模式：当前未开放教材选购',
        count: 0,
        items: [],
      };
    case '/api/campus/flows':
      return {
        total: 1,
        page: 1,
        limit: 10,
        items: [
          {
            id: '1',
            appName: '成绩单申请（示例）',
            title: '成绩单申请（示例）',
            department: '教务处',
            statusCode: 1,
            nodeName: '已完成',
            percent: 100,
            created: shift(-3),
            updated: shift(-2),
            finished: shift(-2),
          },
        ],
      };
    case '/api/campus/hot':
      return {
        total: 1,
        count: 1,
        items: [
          {
            id: 'hot-1',
            source: '示例校园号',
            title: '电子科技大学校园生活实用指南（示例）',
            url: 'https://www.uestc.edu.cn/',
            readCount: 2048,
          },
        ],
      };
    case '/api/campus/apps':
      return {
        total: 1,
        matched: 1,
        items: [
          {
            id: 'app-1',
            name: '本科教务系统（示例）',
            pcUrl: 'https://eams.uestc.edu.cn/',
            clicks: 9999,
            tip: '校外建议开启 WebVPN',
          },
        ],
      };
    case '/api/campus/lib-seats':
      return {
        totalSeats: 4200,
        remainSeats: 3150,
        occupancyPct: 25,
        campuses: [
          {
            id: 1,
            name: '清水河校区（示例）',
            totalCount: 3200,
            remainCount: 2400,
            occupiedCount: 800,
            occupancyPct: 25,
            children: [
              { id: 101, name: '清水河一层', totalCount: 1200, remainCount: 950, occupiedCount: 250, occupancyPct: 21, children: [] },
              { id: 102, name: '清水河二层', totalCount: 2000, remainCount: 1450, occupiedCount: 550, occupancyPct: 28, children: [] },
            ],
          },
          {
            id: 2,
            name: '沙河校区（示例）',
            totalCount: 1000,
            remainCount: 750,
            occupiedCount: 250,
            occupancyPct: 25,
            children: [],
          },
        ],
      };
    case '/api/campus/lib-rooms':
      return {
        count: 2,
        rooms: [
          { uuid: 'demo-1', kindId: 101, kindName: '单人研修室（示例）', kindClass: 1, kindProp: 2 },
          { uuid: 'demo-2', kindId: 102, kindName: '多人研讨室（示例）', kindClass: 1, kindProp: 2 },
        ],
      };
    case '/api/campus/elect-results': {
      const id = url.searchParams.get('term') || '1';
      const demoNames = id === '1' ? names : ['大学物理', '学术写作', '高等数学', '大学英语', '线性代数', '体育'];
      const sections = demoNames.map((name, i) => ({
        courseId: 'DEMO' + id + '0' + i + '.01', courseName: name,
        room: '示例教学楼 A' + (301+i), teacher: '示例教师 ' + (i+1),
      }));
      const logs = sections.flatMap(({courseId, courseName}, i) => {
        const first = {courseNo: courseId, courseName, round:'1', action:'选课', actor:'self' as const,
          mode:'自选', studyType:'正常', operatedAt:shift(-3)+' 10:20'};
        if (i === 1 || i === 3 || i === 4) {
          const drop = {...first, action:'退课', actor:i === 3 ? 'self' as const : 'system' as const,
            operatedAt:shift(-2)+' 14:30'};
          return i === 4 ? [first, drop, {...first, round:'2', operatedAt:shift(-1)+' 08:30'}] : [first, drop];
        }
        return [first];
      });
      return electionResults(id, logs, [sections[0]!, sections[5]!]);
    }
    case '/api/campus/elect-log':
      return {
        semesterId: '1',
        count: 1,
        items: [
          {
            courseNo: 'DEMO001',
            courseName: '高等数学（示例）',
            round: '1',
            action: '选课',
            mode: '自选',
            studyType: '正常',
            operatedAt: shift(-30) + ' 12:30',
          },
        ],
      };
    case '/api/campus/restudy':
      return { semesterId: '1', count: 0, items: [] };
    case '/api/campus/payment':
      return { arrears: '0', aidAmount: '0', totalAmount: '0', hasArrears: false, rows: [] };
    case '/api/campus/calendar-holidays':
      return {
        startDate: shift(-5),
        endDate: shift(25),
        count: 1,
        items: [{ date: shift(1), shortDesc: '周末', longDesc: '教学周例行休息', isHoliday: true, color: '#E53935' }],
      };
    case '/api/campus/resources':
      return {
        page: 1,
        limit: 20,
        count: 1,
        items: [{ id: '1', name: '成电正版软件平台（示例）', url: 'https://soft.uestc.cn/' }],
      };
    case '/api/notice/detail':
      return { id: '1', parts: [{ text: '此条为模拟通知，仅用于体验日程。' }] };
    case '/api/charger/stations': {
      const campus = parseChargerCampus(url.searchParams.get('campus'));
      const stations = campus === 'sh' ? [
        {
          stationId: 900001,
          stationName: '沙河校区西门充电桩（示例）',
          stationNo: 'DEMO-SH-1',
          address: '电子科技大学沙河校区西门',
          latitude: 30.67381,
          longitude: 104.09994,
          freeNum: 3,
          totalSlots: 8,
          distance: 267,
          inCampus: true,
        },
        {
          stationId: 900002,
          stationName: '沙河校区保卫处充电桩（示例）',
          stationNo: 'DEMO-SH-2',
          address: '电子科技大学沙河校区保卫处',
          latitude: 30.67673,
          longitude: 104.10175,
          freeNum: 3,
          totalSlots: 8,
          distance: 106,
          inCampus: true,
        },
      ] : [
        {
          stationId: 120204,
          stationName: '清水河校区创新中心3号充电桩',
          stationNo: 'S220714010204164',
          address: '成都市郫都区电子科技大学(清水河校区)-成电国际创新中心',
          latitude: 30.74681,
          longitude: 103.924297,
          freeNum: 3,
          totalSlots: 8,
          distance: 263,
          inCampus: true,
        },
        {
          stationId: 177968,
          stationName: '成电国际创新中心D区3号充电桩',
          stationNo: 'S23063032b7301a7',
          address: '成都市郫都区电子科技大学(清水河校区)-成电国际创新中心',
          latitude: 30.74681,
          longitude: 103.924297,
          freeNum: 0,
          totalSlots: 8,
          distance: 263,
          inCampus: true,
        },
        {
          stationId: 179227,
          stationName: '清水河物理学院1号充电桩',
          stationNo: 'S23071201',
          address: '成都市郫都区电子科技大学-物理学院',
          latitude: 30.75112,
          longitude: 103.92884,
          freeNum: 4,
          totalSlots: 10,
          distance: 890,
          inCampus: true,
        },
        {
          stationId: 67922,
          stationName: '电子科大清水河校区学子餐厅9号充电桩',
          stationNo: 'S21091002',
          address: '成都市郫都区学子餐厅',
          latitude: 30.75498,
          longitude: 103.93162,
          freeNum: 2,
          totalSlots: 10,
          distance: 1380,
          inCampus: true,
        },
        {
          stationId: 56934,
          stationName: '电子科大清水河校区商业街1号电站',
          stationNo: 'S21080101',
          address: '成都市郫都区电子科技大学清水河校区商业街',
          latitude: 30.75365,
          longitude: 103.92615,
          freeNum: 0,
          totalSlots: 8,
          distance: 980,
          inCampus: true,
        },
        {
          stationId: 172927,
          stationName: '硕丰十组团1号充电桩',
          stationNo: 'S23050201',
          address: '成都市郫都区电子科技大学清水河校区硕丰十组团',
          latitude: 30.75741,
          longitude: 103.93492,
          freeNum: 5,
          totalSlots: 10,
          distance: 1810,
          inCampus: true,
        },
      ];
      return {
        updatedAt: now.toISOString(),
        campus,
        center: CHARGER_CENTERS[campus],
        summary: {
          stationCount: stations.length,
          freeStations: stations.filter(s => s.freeNum > 0).length,
          fullStations: stations.filter(s => s.freeNum === 0).length,
          totalFreeOutlets: stations.reduce((sum, s) => sum + s.freeNum, 0),
          totalSlots: stations.reduce((sum, s) => sum + s.totalSlots, 0),
          locatedStations: stations.length,
        },
        stations,
      };
    }
    case '/api/charger/outlets': {
      const sid = Number.parseInt(url.searchParams.get('stationId') ?? '120204', 10) || 120204;
      const outlets = [
        { stationId: sid, serial: 1, outletNo: `DEMO${sid}01`, status: 1, powerW: null, fee: null, usedMin: null },
        { stationId: sid, serial: 2, outletNo: `DEMO${sid}02`, status: 2, powerW: 228, fee: 0.65, usedMin: 95 },
        { stationId: sid, serial: 3, outletNo: `DEMO${sid}03`, status: 2, powerW: 184, fee: 0.42, usedMin: 64 },
        { stationId: sid, serial: 4, outletNo: `DEMO${sid}04`, status: 1, powerW: null, fee: null, usedMin: null },
        { stationId: sid, serial: 5, outletNo: `DEMO${sid}05`, status: 2, powerW: 312, fee: 1.15, usedMin: 148 },
        { stationId: sid, serial: 6, outletNo: `DEMO${sid}06`, status: 3, powerW: null, fee: null, usedMin: null },
        { stationId: sid, serial: 7, outletNo: `DEMO${sid}07`, status: 1, powerW: null, fee: null, usedMin: null },
        { stationId: sid, serial: 8, outletNo: `DEMO${sid}08`, status: 2, powerW: 118, fee: 0.88, usedMin: 182 },
      ];
      return {
        stationId: sid,
        updatedAt: now.toISOString(),
        counts: { free: 3, busy: 4, broken: 1, total: 8 },
        outlets,
      };
    }
    default:
      throw new AppError('input', '演示模式不访问真实校园服务');
  }
}
