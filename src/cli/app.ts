import { UestcAuth } from '../auth/idas.js';
import { SubsystemManager } from '../auth/subsystem.js';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ConfigStore, resolveConfigDir } from '../core/config.js';
import { AppError, isAppError } from '../core/errors.js';
import type { FetchLike } from '../core/http.js';
import { writeError, writeSuccess } from '../core/output.js';
import { EamsService } from '../modules/eams.js';
import { GradService } from '../modules/grad.js';
import { CampusLifeService } from '../modules/life.js';
import { MoocService } from '../modules/mooc.js';
import { CampusNetService } from '../modules/net.js';
import { PowerService } from '../modules/power.js';
import { ReserveLibService } from '../modules/reservelib.js';
import { TodayService } from '../modules/today.js';
import { runUiCommand } from '../ui/server.js';
import {
  getBoolFlag,
  getIntFlag,
  getOptionalBoolFlag,
  getStringFlag,
  parseCliArgs,
} from './args.js';
import { handleEamsCommand, handleGradCommand, handleMoocCommand } from './commands/academic.js';
import { handleAuthCommand } from './commands/auth.js';
import { handleLifeGroupCommand, handleNetCommand, handlePowerCommand } from './commands/services.js';
import { CLI_VERSION, renderGroupHelp, renderMainHelp } from './help.js';

export interface RunCliOptions {
  fetchImpl?: FetchLike;
  allowLoopbackForTest?: boolean;
  authBase?: string;
  eamsBase?: string;
  gradBase?: string;
  siteBase?: string;
  ecardBase?: string;
}

function resolveTimeoutMs(flagSec?: number): number {
  if (flagSec !== undefined) return flagSec * 1000;
  const envRaw = process.env.UESTC_CLI_TIMEOUT;
  if (envRaw && /^\d+$/.test(envRaw.trim())) {
    const parsed = Number.parseInt(envRaw.trim(), 10);
    if (parsed >= 3 && parsed <= 120) return parsed * 1000;
  }
  return 30_000;
}

export async function runCli(
  argv: readonly string[],
  testOverrides: RunCliOptions = {}
): Promise<number> {
  const secretCollector: string[] = [];
  let compact = process.env.UESTC_CLI_COMPACT === '1';

  try {
    const parsed = parseCliArgs(argv);
    const { positionals, flags } = parsed;
    // 解析完选项立即收集所有命令行明文敏感参数，避免提前报错时泄漏
    const cliPwd = getStringFlag(flags, 'password');
    if (cliPwd) secretCollector.push(cliPwd);
    const cliCardPwd = getStringFlag(flags, 'card-password');
    if (cliCardPwd) secretCollector.push(cliCardPwd);
    const code = getStringFlag(flags, 'code');
    if (code) secretCollector.push(code);

    const compactFlag = getOptionalBoolFlag(flags, 'compact');
    if (compactFlag !== undefined) {
      compact = compactFlag;
    }

    const group = positionals[0];
    if (getBoolFlag(flags, 'version') && !group) {
      process.stdout.write(`uestc-cli ${CLI_VERSION}\n`);
      return 0;
    }

    if (getBoolFlag(flags, 'help') || !group) {
      process.stdout.write(group ? renderGroupHelp(group) : renderMainHelp());
      return 0;
    }

    if (group === 'version') {
      writeSuccess(
        {
          name: 'uestc-cli',
          version: CLI_VERSION,
          node: process.version,
          platform: process.platform,
          arch: process.arch,
        },
        { compact }
      );
      return 0;
    }

    const configDir = getStringFlag(flags, 'config-dir');
    const timeoutSec = getIntFlag(flags, 'timeout', 3, 120);
    const webVpnFlag = getOptionalBoolFlag(flags, 'webvpn');
    const useWebVpn = webVpnFlag !== undefined ? webVpnFlag : process.env.UESTC_CLI_WEBVPN === '1';

    const demo = getBoolFlag(flags, 'demo');
    const profile = getStringFlag(flags, 'profile');
    if (profile !== undefined && !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(profile)) {
      throw new AppError('input', '账号配置名仅支持 1 至 32 位小写字母、数字、下划线或短横线，首位为字母或数字');
    }
    if (demo && (!['ui', 'dashboard'].includes(group || '') || getBoolFlag(flags, 'offline') || flags['export-html'] !== undefined)) {
      throw new AppError('input', '演示模式仅支持独立运行 ui --demo');
    }
    const subdir = demo ? 'demo-' + randomUUID() : profile ? 'account-' + profile : '';
    const store = new ConfigStore(subdir ? path.join(resolveConfigDir(configDir), subdir) : configDir);
    const auth = new UestcAuth({
      store,
      ...(testOverrides.authBase ? { authBase: testOverrides.authBase } : {}),
      httpConfig: {
        timeoutMs: resolveTimeoutMs(timeoutSec),
        useWebVpn,
        ...(testOverrides.fetchImpl ? { fetchImpl: testOverrides.fetchImpl } : {}),
        ...(testOverrides.allowLoopbackForTest ? { allowLoopbackForTest: true } : {}),
      },
    });
    const subsystems = new SubsystemManager(auth);
    const eams = new EamsService(auth, subsystems, testOverrides.eamsBase);
    const grad = new GradService(auth, subsystems, testOverrides.gradBase);
    const power = new PowerService(
      auth,
      subsystems,
      store,
      testOverrides.siteBase,
      testOverrides.allowLoopbackForTest ?? false
    );
    const net = new CampusNetService(auth.http, testOverrides.allowLoopbackForTest ?? false);
    const life = new CampusLifeService(
      auth,
      subsystems,
      testOverrides.siteBase,
      testOverrides.ecardBase
    );
    const mooc = new MoocService(auth, subsystems);
    const reserveLib = new ReserveLibService(auth, subsystems);
    const today = new TodayService(auth, power, life, mooc);

    const subArgs = positionals.slice(1);
    let data: unknown;

    switch (group) {
      case 'auth':
        data = await handleAuthCommand(subArgs, flags, { auth, life, secretCollector });
        break;
      case 'today':
        data = await today.buildBrief({ offline: getBoolFlag(flags, 'offline') });
        break;
      case 'ui':
      case 'dashboard': {
        const port = getIntFlag(flags, 'port', 0, 65535);
        const hasExportFlag = Object.prototype.hasOwnProperty.call(flags, 'export-html');
        const exportHtmlPath = getStringFlag(flags, 'export-html');
        if (hasExportFlag && (!exportHtmlPath || !exportHtmlPath.trim())) {
          throw new AppError('input', '--export-html 必须指定非空输出文件路径');
        }
        data = await runUiCommand(
          {
            auth,
            eams,
            grad,
            preferEamsVpn: process.env.UESTC_CLI_EAMS_WEBVPN === '1',
            directEams: webVpnFlag === false || (webVpnFlag === undefined && process.env.UESTC_CLI_WEBVPN === '0'),
            power,
            life,
            mooc,
            today,
            ...(testOverrides.eamsBase ? { eamsBase: testOverrides.eamsBase } : {}),
          },
          {
            ...(port !== undefined ? { port } : {}),
            noOpen: getBoolFlag(flags, 'no-open'),
            reopenOnStdin: getBoolFlag(flags, 'reopen-on-stdin'),
            demo,
            ...(exportHtmlPath ? { exportHtmlPath } : {}),
            offline: getBoolFlag(flags, 'offline'),
          }
        );
        break;
      }
      case 'eams':
        data = await handleEamsCommand(subArgs, flags, eams);
        break;
      case 'grad':
        data = await handleGradCommand(subArgs, flags, grad);
        break;
      case 'mooc':
        data = await handleMoocCommand(subArgs, flags, mooc);
        break;
      case 'power':
        data = await handlePowerCommand(subArgs, flags, power);
        break;
      case 'net':
        data = await handleNetCommand(subArgs, flags, net, secretCollector);
        break;
      case 'portal':
      case 'ecard':
      case 'lib':
      case 'teacher':
      case 'calendar':
      case 'bus':
      case 'sso':
      case 'webvpn':
      case 'notice':
      case 'mail':
        data = await handleLifeGroupCommand(group, subArgs, flags, life, secretCollector, auth, reserveLib);
        break;
      default:
        throw new AppError('input', `未知命令组：${group}`, {
          hint: '请运行 `uestc --help` 查看全部可用命令组',
        });
    }

    writeSuccess(data, { compact, extraSecrets: secretCollector });
    return 0;
  } catch (err) {
    const appErr = isAppError(err)
      ? err
      : new AppError('service', err instanceof Error ? err.message : String(err));
    writeError(appErr, { compact, extraSecrets: secretCollector });
    return appErr.exitCode;
  } finally {
    secretCollector.length = 0;
  }
}
