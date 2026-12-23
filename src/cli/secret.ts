import { StringDecoder } from 'node:string_decoder';
import { AppError } from '../core/errors.js';
import { writeDiag } from '../core/output.js';

const MAX_SECRET_BYTES = 4096;

async function readStdinSecretLine(): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = '';
    const decoder = new StringDecoder('utf8');
    const onData = (chunk: Buffer | string): void => {
      buf += typeof chunk === 'string' ? chunk : decoder.write(chunk);
      if (Buffer.isBuffer(chunk)) chunk.fill(0);
      if (Buffer.byteLength(buf, 'utf8') > MAX_SECRET_BYTES) {
        cleanup();
        reject(new AppError('input', 'stdin 传入的密码超过安全长度上限'));
        return;
      }
      const nlIdx = buf.search(/\r?\n/);
      if (nlIdx >= 0) {
        const line = buf.slice(0, nlIdx);
        cleanup();
        resolve(line);
      }
    };
    const onEnd = (): void => {
      const line = (buf + decoder.end()).replace(/\r?\n$/, '');
      cleanup();
      resolve(line);
    };
    const onError = (err: Error): void => {
      cleanup();
      reject(new AppError('input', `读取 stdin 失败：${err.message}`));
    };
    const cleanup = (): void => {
      buf = '';
      process.stdin.off('data', onData);
      process.stdin.off('end', onEnd);
      process.stdin.off('error', onError);
      process.stdin.pause();
    };
    process.stdin.resume();
    process.stdin.on('data', onData);
    process.stdin.on('end', onEnd);
    process.stdin.on('error', onError);
  });
}

async function promptTtyPassword(promptText: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new AppError(
      'input',
      '非交互终端下缺少凭据，请使用对应的标准输入选项'
    );
  }
  process.stderr.write(promptText);
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    const chars: string[] = [];
    let byteLen = 0;
    let inEscapeSeq = false;
    const cleanup = (): void => {
      chars.length = 0;
      stdin.off('data', onData);
      stdin.off('end', onEnd);
      stdin.off('error', onError);
      if (typeof stdin.setRawMode === 'function') {
        stdin.setRawMode(Boolean(wasRaw));
      }
      stdin.pause();
    };
    const onEnd = (): void => {
      const value = chars.join('');
      cleanup();
      process.stderr.write('\n');
      resolve(value);
    };
    const onError = (err: Error): void => {
      cleanup();
      process.stderr.write('\n');
      reject(new AppError('input', `读取终端密码失败：${err.message}`));
    };
    const onData = (buf: Buffer): void => {
      const str = buf.toString('utf8');
      buf.fill(0);
      for (const ch of str) {
        const cp = ch.codePointAt(0) ?? 0;
        if (inEscapeSeq) {
          // 跳过终端方向键等 ANSI CSI 序列直到终止字母
          if (cp >= 0x40 && cp <= 0x7e) {
            inEscapeSeq = false;
          }
          continue;
        }
        if (cp === 0x1b) {
          inEscapeSeq = true;
          continue;
        }
        if (cp === 3) {
          // Ctrl+C
          cleanup();
          process.stderr.write('\n');
          reject(new AppError('input', '用户取消输入密码'));
          return;
        }
        if (cp === 4) {
          // Ctrl+D (EOF)
          onEnd();
          return;
        }
        if (ch === '\r' || ch === '\n') {
          onEnd();
          return;
        }
        if (cp === 127 || cp === 8) {
          const popped = chars.pop();
          if (popped !== undefined) {
            byteLen -= Buffer.byteLength(popped, 'utf8');
          }
          continue;
        }
        if (cp >= 32) {
          const chBytes = Buffer.byteLength(ch, 'utf8');
          if (byteLen + chBytes > MAX_SECRET_BYTES) {
            cleanup();
            process.stderr.write('\n');
            reject(new AppError('input', '输入的密码超过安全长度上限'));
            return;
          }
          chars.push(ch);
          byteLen += chBytes;
        }
      }
    };
    if (typeof stdin.setRawMode === 'function') {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.on('data', onData);
    stdin.on('end', onEnd);
    stdin.on('error', onError);
  });
}

export async function readVerificationCode(fromStdin: boolean): Promise<string> {
  if (!fromStdin && !process.stdin.isTTY) throw new AppError('input', '请通过 --code-stdin 输入动态码');
  const code = (process.stdin.isTTY
    ? await promptTtyPassword('请输入动态码（不回显）：')
    : await readStdinSecretLine()).trim();
  if (!/^[a-zA-Z0-9]{4,12}$/.test(code)) throw new AppError('input', '请检查动态码格式');
  return code;
}

export async function resolvePasswordInput(options: {
  flagPassword?: string;
  passwordStdin: boolean;
  envVarName?: string;
  promptLabel?: string;
  secretCollector?: string[];
}): Promise<string> {
  const envName = options.envVarName ?? 'UESTC_PASSWORD';
  let secret: string;

  if (options.passwordStdin) {
    secret = await (process.stdin.isTTY
      ? promptTtyPassword(options.promptLabel ?? '请输入密码（不回显）：')
      : readStdinSecretLine());
  } else if (options.flagPassword !== undefined) {
    writeDiag('安全提示：命令行 -p/--password 可能留存到 shell 历史，建议优先使用隐藏输入或 --password-stdin');
    secret = options.flagPassword;
  } else if (process.env[envName]) {
    secret = process.env[envName]!;
  } else {
    secret = await promptTtyPassword(options.promptLabel ?? '请输入统一身份认证密码（不回显）：');
  }

  if (!secret) {
    throw new AppError('input', '密码不能为空');
  }
  if (options.secretCollector) {
    options.secretCollector.push(secret);
  }
  return secret;
}
