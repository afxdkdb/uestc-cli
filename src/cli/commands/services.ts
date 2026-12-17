import { SUBSYSTEM_REGISTRY, type SubsystemName } from '../../auth/subsystem.js';
import type { UestcAuth } from '../../auth/idas.js';
import { AppError } from '../../core/errors.js';
import { writeDiag } from '../../core/output.js';
import { getJwcNoticeDetail, getJwcNotices } from '../../modules/jwc.js';
import type { CampusLifeService } from '../../modules/life.js';
import type { CampusNetService } from '../../modules/net.js';
import { extraNotices, studentNotice } from '../../modules/news.js';
import type { PowerService } from '../../modules/power.js';
import {
  getCampusNewsDetail,
  getCampusNewsLectures,
  getGradSchoolNoticeDetail,
  getGradSchoolNotices,
} from '../../modules/public-feeds.js';
import type { ReserveLibService } from '../../modules/reservelib.js';
import { StudentMailbox } from '../../modules/student-mail.js';
import { getBoolFlag, getIntFlag, getCalendarOutput, getStringFlag } from '../args.js';
import { resolvePasswordInput } from '../secret.js';

export async function handlePowerCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  power: PowerService
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError('input', '缺少 power 子命令（query / trend / history）');
  }
  if (action === 'query') {
    return power.query();
  }
  if (action === 'trend') {
    const room = getStringFlag(flags, 'room');
    const days = getIntFlag(flags, 'days', 1, 365) ?? 30;
    return power.getTrend(room, days);
  }
  if (action === 'history') {
    const room = getStringFlag(flags, 'room');
    const limit = getIntFlag(flags, 'limit', 1, 365) ?? 30;
    return power.getHistory(room, limit);
  }
  throw new AppError('input', `未知 power 子命令：${action}`);
}

export async function handleNetCommand(
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  net: CampusNetService,
  secretCollector: string[]
): Promise<unknown> {
  const action = subArgs[0];
  if (!action) {
    throw new AppError('input', '缺少 net 子命令（types / status / login / logout）');
  }
  if (action === 'types') {
    const types = net.listTypes();
    return { count: types.length, types };
  }
  if (action === 'status') {
    const type = getStringFlag(flags, 'type');
    const server = getStringFlag(flags, 'server');
    return net.status({
      ...(type ? { type } : {}),
      ...(server ? { server } : {}),
    });
  }
  if (action === 'login') {
    const type = getStringFlag(flags, 'type');
    if (!type) {
      throw new AppError('input', '请传入 --type <接入类型>（来源：uestc net types）');
    }
    const username = getStringFlag(flags, 'username') ?? process.env.UESTC_USERNAME;
    if (!username) {
      throw new AppError('input', '请传入 -u <账号> 或设置 UESTC_USERNAME');
    }
    const dryRun = getBoolFlag(flags, 'dry-run');
    let password = '';
    if (dryRun) {
      password = getStringFlag(flags, 'password') ?? process.env.UESTC_PASSWORD ?? 'dry-run-placeholder';
    } else {
      password = await resolvePasswordInput({
        ...(getStringFlag(flags, 'password') !== undefined
          ? { flagPassword: getStringFlag(flags, 'password')! }
          : {}),
        passwordStdin: getBoolFlag(flags, 'password-stdin'),
        promptLabel: '请输入校园网密码（不回显）：',
        secretCollector,
      });
    }
    const ip = getStringFlag(flags, 'ip');
    const server = getStringFlag(flags, 'server');
    return net.login({
      username,
      password,
      type,
      ...(ip ? { clientIp: ip } : {}),
      ...(server ? { server } : {}),
      dryRun,
    });
  }
  if (action === 'logout') {
    const type = getStringFlag(flags, 'type') ?? 'qsh-edu';
    const username = getStringFlag(flags, 'username') ?? process.env.UESTC_USERNAME;
    const ip = getStringFlag(flags, 'ip');
    const server = getStringFlag(flags, 'server');
    return net.logout({
      type,
      ...(username ? { username } : {}),
      ...(ip ? { clientIp: ip } : {}),
      ...(server ? { server } : {}),
      dryRun: getBoolFlag(flags, 'dry-run'),
    });
  }
  throw new AppError('input', `未知 net 子命令：${action}`);
}

export async function handleLifeGroupCommand(
  group: string,
  subArgs: readonly string[],
  flags: Record<string, string | boolean>,
  life: CampusLifeService,
  secretCollector: string[],
  auth?: UestcAuth,
  reserveLib?: ReserveLibService
): Promise<unknown> {
  if (group === 'portal') {
    const action = subArgs[0] ?? 'user';
    if (action === 'user') {
      return life.getPortalUserInfo();
    }
    if (action === 'notices') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 10;
      const page = getIntFlag(flags, 'page', 1, 200) ?? 1;
      return life.getPortalNotices(limit, page);
    }
    if (action === 'inbox') {
      const limit = getIntFlag(flags, 'limit', 1, 30) ?? 10;
      const page = getIntFlag(flags, 'page', 1, 200) ?? 1;
      return life.getPortalInbox(limit, true, page);
    }
    if (action === 'flows') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 10;
      const page = getIntFlag(flags, 'page', 1, 200) ?? 1;
      return life.getPortalWorkflows(limit, page);
    }
    if (action === 'news') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 10;
      const page = getIntFlag(flags, 'page', 1, 200) ?? 1;
      const tagId = getStringFlag(flags, 'tag');
      return life.getPortalNewsCenter(limit, page, tagId);
    }
    if (action === 'news-detail') {
      const id = subArgs[1];
      if (!id) throw new AppError('input', '请传入门户新闻编号（来源：uestc portal news）');
      return life.getPortalNewsDetail(id);
    }
    if (action === 'hot') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 10;
      return life.getCampusHotArticles(limit);
    }
    if (action === 'apps') {
      const keyword = getStringFlag(flags, 'keyword') ?? subArgs.slice(1).join(' ').trim();
      const limit = getIntFlag(flags, 'limit', 1, 100) ?? 20;
      return life.searchPortalApps(keyword, limit);
    }
    if (action === 'resources') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 20;
      const page = getIntFlag(flags, 'page', 1, 100) ?? 1;
      return life.getCampusResources(limit, page);
    }
    throw new AppError(
      'input',
      `未知 portal 子命令：${action}（支持 user / notices / inbox / flows / news / news-detail / hot / apps / resources）`
    );
  }

  if (group === 'ecard') {
    const action = subArgs[0];
    if (!action) {
      throw new AppError('input', '缺少 ecard 子命令（info / bills / loss）');
    }
    if (action === 'info') return life.getEcardInfo();
    if (action === 'bills') {
      const startDate = getStringFlag(flags, 'start-date');
      const endDate = getStringFlag(flags, 'end-date');
      return life.getEcardBills({
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      });
    }
    if (action === 'loss') {
      const confirm = getBoolFlag(flags, 'confirm');
      let cardPassword = getStringFlag(flags, 'card-password');
      if (cardPassword) {
        writeDiag('安全提示：命令行 --card-password 可能留存到 shell 历史，建议使用 --password-stdin 传入校园卡密码');
        secretCollector.push(cardPassword);
      } else if (confirm && getBoolFlag(flags, 'password-stdin')) {
        cardPassword = await resolvePasswordInput({
          passwordStdin: true,
          promptLabel: '请输入校园卡密码（不回显）：',
          secretCollector,
        });
      }
      return life.reportEcardLoss({
        confirm,
        ...(cardPassword ? { cardPassword } : {}),
      });
    }
    throw new AppError('input', `未知 ecard 子命令：${action}`);
  }

  if (group === 'lib') {
    const action = subArgs[0];
    if (action === 'search') {
      const keyword = subArgs.slice(1).join(' ').trim();
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 20;
      return life.searchLibrary(keyword, limit);
    }
    if (action === 'detail') {
      const recordId = subArgs[1];
      if (!recordId) {
        throw new AppError('input', '请传入图书 recordId（来源：uestc lib search <关键词>）');
      }
      return life.getLibraryBookDetail(recordId);
    }
    if (action === 'loans') {
      return life.getLibraryLoans();
    }
    if (action === 'seats') {
      if (!reserveLib) throw new AppError('service', '图书馆预约服务未就绪');
      return reserveLib.getSeatAvailability();
    }
    if (action === 'rooms') {
      if (!reserveLib) throw new AppError('service', '图书馆预约服务未就绪');
      return reserveLib.getStudyRoomMenu();
    }
    throw new AppError(
      'input',
      `未知 lib 子命令：${action ?? ''}（支持 search <关键词> / detail <recordId> / loans / seats / rooms）`
    );
  }

  if (group === 'teacher') {
    const action = subArgs[0];
    if (action === 'search') {
      const query = subArgs.slice(1).join(' ').trim();
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 20;
      return life.searchTeachers(query, limit);
    }
    throw new AppError('input', `未知 teacher 子命令：${action ?? ''}（支持 search <姓名>）`);
  }

  if (group === 'calendar') {
    const year = getStringFlag(flags, 'year');
    const output = getCalendarOutput(flags);
    const sync = getBoolFlag(flags, 'sync');
    const holidays = getBoolFlag(flags, 'holidays');
    if (holidays) {
      const startDate = getStringFlag(flags, 'start-date');
      const endDate = getStringFlag(flags, 'end-date');
      return life.getCalendarAnnotations(startDate, endDate);
    }
    if (sync) {
      const synced = await life.syncCalendarTerms(year);
      return {
        synced: true,
        ...life.getCalendar({
          overrides: synced.terms,
          ...(year ? { year } : {}),
          ...output,
        }),
      };
    }
    return life.getCalendar({
      ...(year ? { year } : {}),
      ...output,
    });
  }

  if (group === 'notice') {
    if (!auth) throw new AppError('service', '缺少网络客户端');
    const action = subArgs[0] ?? 'jwc';
    if (action === 'jwc') return getJwcNotices(auth.http);
    if (action === 'extra') return extraNotices(auth.http);
    if (action === 'grad') return getGradSchoolNotices(auth.http);
    if (action === 'lectures') return getCampusNewsLectures(auth.http);
    if (action === 'detail') {
      const id = subArgs[1];
      if (!id) throw new AppError('input', '请传入公告编号（例如 jwc:1015:12345 / gr:119:15111 / news:1016:46455）');
      if (id.startsWith('jwc:')) return getJwcNoticeDetail(auth.http, id);
      if (id.startsWith('xgb:')) return studentNotice(auth.http, id);
      if (id.startsWith('gr:')) return getGradSchoolNoticeDetail(auth.http, id);
      if (id.startsWith('news:')) return getCampusNewsDetail(auth.http, id);
      throw new AppError('input', `不支持的公告编号格式：${id}`);
    }
    throw new AppError('input', `未知 notice 子命令：${action}（支持 jwc / extra / grad / lectures / detail <id>）`);
  }

  if (group === 'mail') {
    const action = subArgs[0] ?? 'list';
    if (action !== 'list' && action !== 'read') {
      throw new AppError('input', `未知 mail 子命令：${action}（支持 list / read <uid>）`);
    }
    if (!auth) {
      throw new AppError('service', '缺少网络客户端');
    }
    const rawUser =
      getStringFlag(flags, 'user') ??
      process.env.UESTC_MAIL_USER ??
      (auth.getPrincipal() ? `${auth.getPrincipal()}@std.uestc.edu.cn` : '');
    const account = rawUser.includes('@') ? rawUser : rawUser ? `${rawUser}@std.uestc.edu.cn` : '';
    if (!account) {
      throw new AppError('input', '请传入 --user <学号或邮箱> 或先登录统一身份认证');
    }
    const flagPwd = getStringFlag(flags, 'password');
    let password = await resolvePasswordInput({
      ...(flagPwd !== undefined ? { flagPassword: flagPwd } : {}),
      envVarName: 'UESTC_MAIL_PASSWORD',
      passwordStdin: getBoolFlag(flags, 'password-stdin'),
      promptLabel: '请输入学生邮箱客户端专用密码（不回显）：',
      secretCollector,
    });
    const mailbox = new StudentMailbox(auth.http.openStudentMail());
    try {
      await mailbox.connect(account, password);
      if (action === 'list') {
        const page = getIntFlag(flags, 'page', 1, 100) ?? 1;
        const limit = getIntFlag(flags, 'limit', 5, 20) ?? 10;
        const allowedLimit = [5, 6, 10, 20].includes(limit) ? limit : 10;
        return await mailbox.list(page, allowedLimit);
      }
      const uid = subArgs[1];
      if (!uid || !/^\d+$/.test(uid)) {
        throw new AppError('input', '请传入有效的邮件 UID（来源：uestc mail list）');
      }
      await mailbox.list(1, 20);
      return await mailbox.preview(uid);
    } finally {
      password = '';
      mailbox.close();
    }
  }

  if (group === 'bus') {
    const action = subArgs[0];
    const route = getStringFlag(flags, 'route') ?? 'all';
    if (action === 'next') {
      if (!['qsh-sh', 'sh-qsh', 'all'].includes(route)) {
        throw new AppError('input', `bus next 的 --route 仅支持 qsh-sh / sh-qsh / all，收到：${route}`);
      }
      return life.getNextBusSchedule(route as 'qsh-sh' | 'sh-qsh' | 'all');
    }
    if (action && action !== 'list' && action !== 'schedule') {
      throw new AppError('input', `未知 bus 子命令：${action}（支持省略、list 或 next）`);
    }
    if (!['qsh-sh', 'sh-qsh', 'campus', 'all'].includes(route)) {
      throw new AppError('input', `--route 仅支持 qsh-sh / sh-qsh / campus / all，收到：${route}`);
    }
    return life.getBusSchedule(route as 'qsh-sh' | 'sh-qsh' | 'campus' | 'all');
  }

  if (group === 'sso') {
    const action = subArgs[0];
    if (action === 'list') {
      return {
        subsystems: Object.values(SUBSYSTEM_REGISTRY).map((s) => ({
          name: s.name,
          label: s.label,
        })),
      };
    }
    if (action === 'check') {
      const name = subArgs[1];
      if (!name || !Object.hasOwn(SUBSYSTEM_REGISTRY, name)) {
        throw new AppError(
          'input',
          `请指定合法子系统名（来源：uestc sso list），收到：${name ?? ''}`
        );
      }
      return life.checkSubsystemSso(name as SubsystemName);
    }
    throw new AppError('input', `未知 sso 子命令：${action ?? ''}（支持 list / check <name>）`);
  }

  if (group === 'webvpn') {
    const action = subArgs[0];
    if (action === 'url') {
      const target = subArgs[1];
      if (!target) {
        throw new AppError('input', '请传入要转换的校内 URL，例如 `uestc webvpn url https://eams.uestc.edu.cn/eams/login.action`');
      }
      return life.buildWebVpnProxyUrl(target);
    }
    throw new AppError('input', `未知 webvpn 子命令：${action ?? ''}（支持 url <校内URL>）`);
  }

  throw new AppError('input', `未知命令组：${group}`);
}
