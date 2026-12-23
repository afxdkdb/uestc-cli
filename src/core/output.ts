import { AppError, type ErrorKind } from './errors.js';
import {
  isSecretField,
  redactSecrets,
  sanitizeControlChars,
  sanitizeTerminalControlsPreservingNewlines,
} from './redact.js';

export interface SuccessEnvelope<T = unknown> {
  ok: true;
  data: T;
}

export interface ErrorEnvelope {
  ok: false;
  error: {
    kind: ErrorKind;
    message: string;
    hint?: string;
    details?: Record<string, unknown>;
  };
}

export type OutputEnvelope<T = unknown> = SuccessEnvelope<T> | ErrorEnvelope;

export interface OutputOptions {
  compact?: boolean;
  extraSecrets?: readonly string[];
}

function isCompact(opt?: OutputOptions): boolean {
  if (opt?.compact !== undefined) return opt.compact;
  return process.env.UESTC_CLI_COMPACT === '1';
}

const WECHAT_CONFIRM_QR_URL_RE =
  /^(?:https:\/\/open\.weixin\.qq\.com|https?:\/\/127\.0\.0\.1(?::\d+)?|https?:\/\/localhost(?::\d+)?)\/connect\/confirm\?uuid=[0-9A-Za-z_-]{4,}$/;

export function sanitizeJsonValue(
  val: unknown,
  extraSecrets?: readonly string[],
  fieldKey?: string
): unknown {
  if (fieldKey && isSecretField(fieldKey)) return '<redacted>';
  if (typeof val === 'string') {
    const ctrlClean = sanitizeTerminalControlsPreservingNewlines(val);
    // qrUrl 是明确给用户扫码的微信确认链接，必须保留 uuid 参数，但仍执行显式密钥与控制字符清洗
    if (fieldKey === 'qrUrl' && WECHAT_CONFIRM_QR_URL_RE.test(ctrlClean)) {
      let out = ctrlClean;
      if (extraSecrets) {
        for (const secret of extraSecrets) {
          if (secret && secret.length >= 2) {
            out = out.split(secret).join('<redacted>');
          }
        }
      }
      return out;
    }
    return redactSecrets(ctrlClean, extraSecrets);
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeJsonValue(item, extraSecrets));
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeJsonValue(v, extraSecrets, k);
      }
    }
    return out;
  }
  return val;
}

export function formatEnvelope(envelope: OutputEnvelope, opt?: OutputOptions): string {
  const safe = sanitizeJsonValue(envelope, opt?.extraSecrets);
  return JSON.stringify(safe, null, isCompact(opt) ? undefined : 2);
}

export function writeSuccess<T>(data: T, opt?: OutputOptions): void {
  const payload: SuccessEnvelope<T> = { ok: true, data };
  process.stdout.write(`${formatEnvelope(payload, opt)}\n`);
}

export function writeError(err: AppError, opt?: OutputOptions): void {
  const errorBody: ErrorEnvelope['error'] = {
    kind: err.kind,
    message: sanitizeControlChars(redactSecrets(err.message, opt?.extraSecrets)),
  };
  if (err.hint) {
    errorBody.hint = sanitizeControlChars(redactSecrets(err.hint, opt?.extraSecrets));
  }
  if (err.details) {
    errorBody.details = sanitizeJsonValue(err.details, opt?.extraSecrets) as Record<string, unknown>;
  }
  const payload: ErrorEnvelope = { ok: false, error: errorBody };
  process.stdout.write(`${formatEnvelope(payload, opt)}\n`);
}

export function writeDiag(message: string, extraSecrets?: readonly string[]): void {
  const clean = sanitizeControlChars(redactSecrets(message, extraSecrets));
  process.stderr.write(`[uestc] ${clean}\n`);
}
