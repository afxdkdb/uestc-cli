export type ErrorKind =
  | 'input'
  | 'unauthenticated'
  | 'mfa_required'
  | 'captcha'
  | 'login'
  | 'security'
  | 'schema_changed'
  | 'config'
  | 'service'
  | 'uncertain';

export const EXIT_CODES: Record<ErrorKind, number> = {
  input: 2,
  unauthenticated: 3,
  mfa_required: 4,
  captcha: 5,
  login: 6,
  security: 7,
  schema_changed: 8,
  config: 9,
  service: 10,
  uncertain: 11,
};

export interface AppErrorOptions {
  hint?: string;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly kind: ErrorKind;
  readonly exitCode: number;
  readonly hint?: string;
  readonly details?: Record<string, unknown>;

  constructor(kind: ErrorKind, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.kind = kind;
    this.exitCode = EXIT_CODES[kind];
    if (options.hint !== undefined) {
      this.hint = options.hint;
    }
    if (options.details !== undefined) {
      this.details = options.details;
    }
  }
}

export type Http202Outcome = 'verification' | 'incomplete';

export function http202Outcome(err: unknown): Http202Outcome | undefined {
  if (!(err instanceof AppError) || err.details?.status !== 202) return undefined;
  return err.kind === 'captcha' ? 'verification' : 'incomplete';
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
