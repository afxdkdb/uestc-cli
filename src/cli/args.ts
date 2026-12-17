import path from 'node:path';
import { AppError } from '../core/errors.js';

export interface ParsedCliArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

const VALUE_FLAGS = new Set([
  'profile',
  'config-dir',
  'timeout',
  'u',
  'username',
  'p',
  'password',
  'type',
  'code',
  'wait',
  'semester',
  'ics',
  'xlsx',
  'start-date',
  'end-date',
  'campus',
  'building',
  'date',
  'sections',
  'term',
  'room',
  'days',
  'limit',
  'ip',
  'server',
  'year',
  'route',
  'card-password',
  'port',
  'export-html',
  'keyword',
  'teacher',
  'weekday',
  'page',
  'tag',
  'user',
]);

const BOOLEAN_FLAGS = new Set([
  'h',
  'help',
  'v',
  'version',
  'compact',
  'webvpn',
  'password-stdin',
  'remember-password',
  'force',
  'start',
  'poll',
  'wechat',
  'trust-device',
  'online',
  'forget-device',
  'all',
  'usual',
  'demo',
  'dry-run',
  'confirm',
  'offline',
  'refresh',
  'no-open',
  'reopen-on-stdin',
  'sync',
  'holidays',
]);

const SHORT_ALIASES: Record<string, string> = {
  h: 'help',
  v: 'version',
  u: 'username',
  p: 'password',
};

export function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  const positionals: string[] = [];
  const flags = Object.create(null) as Record<string, string | boolean>;
  let afterDoubleDash = false;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (afterDoubleDash) {
      positionals.push(token);
      continue;
    }
    if (token === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      const rawName = eqIdx >= 0 ? token.slice(2, eqIdx) : token.slice(2);
      const name = Object.hasOwn(SHORT_ALIASES, rawName) ? SHORT_ALIASES[rawName]! : rawName;
      if (BOOLEAN_FLAGS.has(rawName) || BOOLEAN_FLAGS.has(name)) {
        if (eqIdx >= 0) {
          const val = token.slice(eqIdx + 1).toLowerCase();
          if (val !== 'true' && val !== '1' && val !== 'false' && val !== '0') {
            throw new AppError('input', `布尔选项 --${name} 仅支持 true/false/1/0，收到：${val}`);
          }
          flags[name] = val === 'true' || val === '1';
        } else {
          flags[name] = true;
        }
        continue;
      }
      if (VALUE_FLAGS.has(rawName) || VALUE_FLAGS.has(name)) {
        if (eqIdx >= 0) {
          flags[name] = token.slice(eqIdx + 1);
        } else {
          const next = argv[i + 1];
          if (next === undefined) {
            throw new AppError('input', `选项 --${name} 缺少参数值`);
          }
          flags[name] = next;
          i++;
        }
        continue;
      }
      throw new AppError('input', `未知选项：--${rawName}`, {
        hint: '请运行 --help 查看支持的选项',
      });
    }

    if (token.startsWith('-') && token.length >= 2) {
      if (token.length > 2) {
        throw new AppError('input', `不支持合并或粘连短选项：${token}`, {
          hint: '请用空格分隔选项与参数值（如 -u 2023xxxxxx），或运行 --help 查看支持选项',
        });
      }
      const short = token.slice(1);
      const name = Object.hasOwn(SHORT_ALIASES, short) ? SHORT_ALIASES[short]! : short;
      if (BOOLEAN_FLAGS.has(short) || BOOLEAN_FLAGS.has(name)) {
        flags[name] = true;
        continue;
      }
      if (VALUE_FLAGS.has(short) || VALUE_FLAGS.has(name)) {
        const next = argv[i + 1];
        if (next === undefined) {
          throw new AppError('input', `选项 -${short} 缺少参数值`);
        }
        flags[name] = next;
        i++;
        continue;
      }
      throw new AppError('input', `未知短选项：-${short}`, {
        hint: '请运行 --help 查看支持的选项',
      });
    }

    positionals.push(token);
  }

  return { positionals, flags };
}

export function getStringFlag(
  flags: Record<string, string | boolean>,
  name: string
): string | undefined {
  const v = Object.hasOwn(flags, name) ? flags[name] : undefined;
  return typeof v === 'string' ? v : undefined;
}

export function getBoolFlag(
  flags: Record<string, string | boolean>,
  name: string
): boolean {
  return Object.hasOwn(flags, name) && flags[name] === true;
}

export function getOptionalBoolFlag(
  flags: Record<string, string | boolean>,
  name: string
): boolean | undefined {
  if (!Object.hasOwn(flags, name)) return undefined;
  return typeof flags[name] === 'boolean' ? (flags[name] as boolean) : undefined;
}

export function getIntFlag(
  flags: Record<string, string | boolean>,
  name: string,
  min: number,
  max: number
): number | undefined {
  const raw = getStringFlag(flags, name);
  if (raw === undefined) return undefined;
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new AppError('input', `选项 --${name} 必须为整数，收到：${raw}`);
  }
  const n = Number.parseInt(raw.trim(), 10);
  if (n < min || n > max) {
    throw new AppError('input', `选项 --${name} 超出范围 [${min}, ${max}]，收到：${n}`);
  }
  return n;
}

export function getCalendarOutput(flags: ParsedCliArgs['flags']): { icsPath?: string; xlsxPath?: string } {
  const excel = Object.hasOwn(flags, 'xlsx');
  if (Object.hasOwn(flags, 'ics') && excel) throw new AppError('input', '--ics 与 --xlsx 请选择一种');
  const format = excel ? 'xlsx' : 'ics';
  if (!Object.hasOwn(flags, format)) return {};
  const file = getStringFlag(flags, format);
  if (!file?.trim() || /[\\/]$/.test(file) || ['.', '..'].includes(path.basename(file))) {
    throw new AppError('input', `--${format} 必须指定非空输出路径（含文件名）`);
  }
  const ext = path.extname(file).toLowerCase();
  if ((excel && ext && ext !== '.xlsx') || (!excel && ['.xlsx', '.xls'].includes(ext))) {
    throw new AppError('input', `--${format} 请使用 .${format} 扩展名`);
  }
  const output = ext ? file : file + '.' + format;
  return excel ? { xlsxPath: output } : { icsPath: output };
}
