import { SUBSYSTEM_REGISTRY, type SubsystemName } from '../../auth/subsystem.js';
import { AppError } from '../../core/errors.js';
import { writeDiag } from '../../core/output.js';
import type { CampusLifeService } from '../../modules/life.js';
import type { CampusNetService } from '../../modules/net.js';
import type { PowerService } from '../../modules/power.js';
import { getBoolFlag, getIntFlag, getStringFlag } from '../args.js';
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
  secretCollector: string[]
): Promise<unknown> {
  if (group === 'portal') {
    const action = subArgs[0] ?? 'user';
    if (action === 'user') {
      return life.getPortalUserInfo();
    }
    if (action === 'notices') {
      const limit = getIntFlag(flags, 'limit', 1, 50) ?? 10;
      return life.getPortalNotices(limit);
    }
    if (action === 'inbox') {
      const limit = getIntFlag(flags, 'limit', 1, 30) ?? 10;
      return life.getPortalInbox(limit);
    }
    throw new AppError('input', `未知 portal 子命令：${action}（支持 user / notices / inbox）`);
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
    throw new AppError('input', `未知 lib 子命令：${action ?? ''}（支持 search <关键词> / detail <recordId> / loans）`);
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
    const hasIcsFlag = Object.prototype.hasOwnProperty.call(flags, 'ics');
    const icsPath = getStringFlag(flags, 'ics');
    if (hasIcsFlag && (!icsPath || !icsPath.trim())) {
      throw new AppError('input', '--ics 必须指定非空输出路径');
    }
    return life.getCalendar({
      ...(year ? { year } : {}),
      ...(icsPath ? { icsPath } : {}),
    });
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
