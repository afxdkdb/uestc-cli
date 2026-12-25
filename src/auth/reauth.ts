import type { PendingReauthState, ReauthMethodInfo } from '../core/config.js';
import { encryptIdasPassword } from '../core/crypto.js';
import { assertAuthResponse } from '../core/response.js';
import { AppError } from '../core/errors.js';
import { parseAttributes } from '../core/html.js';
import type { SafeHttpClient } from '../core/http.js';
import { redactUrl, sanitizeExternalText } from '../core/redact.js';

export const IDAS_AUTH_BASE = 'https://idas.uestc.edu.cn/authserver';
export const REAUTH_REFERER =
  'https://idas.uestc.edu.cn/authserver/reAuthCheck/reAuthLoginView.do?isMultifactor=true';

const AUTH_CODE_TYPE_MAP: Record<number, string> = {
  3: 'reAuthDynamicCodeType',
  4: 'reAuthWChatDynamicCodeType',
  5: 'reAuthCpdailyDynamicCodeType',
  11: 'reAuthEmailDynamicCodeType',
  12: 'reAuthDingTalkDynamicCodeType',
  13: 'reAuthWeLinkDynamicCodeType',
  15: 'reAuthWeChatServiceDynamicCodeType',
};

const OK_SEND_RES = new Set([
  'success',
  'wechat_success',
  'cpdaily_success',
  'other_success',
]);

export function isReauthUrl(url: string): boolean {
  return url.includes('reAuthCheck') || url.includes('reAuthLoginView');
}

export function classifyReauthMethod(id: number): ReauthMethodInfo['kind'] {
  if (id === 2) return 'password';
  if (Object.hasOwn(AUTH_CODE_TYPE_MAP, id)) return 'dynamic_code';
  if (id === 8 || id === 16) return 'wechat';
  return 'unsupported';
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractParam(block: string, key: string): string | undefined {
  const re = new RegExp(
    `(?:[{,])\\s*["']?${escapeRegExp(key)}\\s*["']?\\s*:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)'|([^,}\\s]+))`
  );
  const m = re.exec(block);
  if (!m) return undefined;
  const val = m[1] ?? m[2] ?? m[3] ?? '';
  if (val === 'null' || val === 'undefined') return undefined;
  return val;
}

export function parseReauthTabs(html: string): ReauthMethodInfo[] {
  const activeIds = new Set<string>();
  const primaryItems: Array<{ rawId: string; rawName: string }> = [];
  const moreItems: Array<{ rawId: string; rawName: string }> = [];

  const tagRe = /<[a-zA-Z][a-zA-Z0-9:-]*\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html)) !== null) {
    const tag = m[0];
    if (!tag.includes('reauth-tab')) continue;
    const attrs = parseAttributes(tag);
    const cls = attrs.class ?? '';
    const classes = cls.split(/\s+/);
    const isTabItem = classes.includes('reauth-tab-item');
    const isMoreItem = classes.includes('reauth-tab-more-item');
    const isActive = classes.includes('reauth-tab-active');

    if (isTabItem && attrs['data-type']) {
      if (isActive) activeIds.add(attrs['data-type']);
      if (attrs['data-name']) {
        primaryItems.push({ rawId: attrs['data-type'], rawName: attrs['data-name'] });
      }
    } else if (isMoreItem && attrs.id && attrs['data-name']) {
      moreItems.push({ rawId: attrs.id, rawName: attrs['data-name'] });
    }
  }

  const out: ReauthMethodInfo[] = [];
  const seen = new Set<number>();
  const pushItem = (rawId: string, rawName: string): void => {
    if (!/^\d+$/.test(rawId)) return;
    const id = Number.parseInt(rawId, 10);
    if (!Number.isFinite(id) || seen.has(id)) return;
    seen.add(id);
    out.push({
      id,
      name: sanitizeExternalText(rawName, 64),
      current: activeIds.has(rawId),
      kind: classifyReauthMethod(id),
    });
  };

  for (const item of primaryItems) pushItem(item.rawId, item.rawName);
  for (const item of moreItems) pushItem(item.rawId, item.rawName);
  return out;
}

export function parseReauthPage(html: string, principal?: string, servicePage?: URL): PendingReauthState {
  const targetKeys = ['service', 'reAuthType', 'isMultifactor', 'reAuthUserId', 'pwdEncryptSalt'];
  const blockRe = /\b(?:var|let|const)\s+reAuthParams\s*=\s*(\{[\s\S]*?\})\s*;/g;
  let bestBlock: string | undefined;
  let bestHits = 0;

  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(html)) !== null) {
    const block = m[1] ?? '';
    const hits = targetKeys.filter((k) => !!extractParam(block, k)).length;
    if (hits > bestHits) {
      bestHits = hits;
      bestBlock = block;
    }
  }

  if (!bestBlock || bestHits === 0) {
    if (servicePage) throw new AppError('schema_changed', '无法识别学校的 WebVPN 验证页。');
    throw new AppError('schema_changed', 'MFA 二次验证页面缺少 reAuthParams 参数块');
  }

  const availableMethods = parseReauthTabs(html);
  const current = availableMethods.filter(method => method.current);
  // Some service pages declare the active method in the selected tab and
  // the MFA flag in the school redirect. Never guess a method or identity.
  const flag = servicePage?.searchParams.get('isMultifactor');
  const reAuthType = extractParam(bestBlock, 'reAuthType') ||
    (servicePage && current.length === 1 ? String(current[0]!.id) : undefined);
  const isMultifactor = extractParam(bestBlock, 'isMultifactor') ||
    (flag === 'true' || flag === 'false' ? flag : undefined);
  const reAuthUserId = extractParam(bestBlock, 'reAuthUserId');
  // WeChat has a separate, interactive school approval flow. No code
  // form is available unless the school supplied all of its parameters.
  const scanMethods = availableMethods.filter(method => method.kind === 'wechat');
  if (servicePage && reAuthType && reAuthUserId && !isMultifactor && scanMethods.length) {
    return {
      createdAt: Date.now(), service: extractParam(bestBlock, 'service') ?? '',
      reAuthUserId, reAuthType, availableMethods: scanMethods,
    };
  }
  if (servicePage && (!reAuthType || !isMultifactor || !reAuthUserId)) {
    const missing = !reAuthUserId ? '当前账号' : !reAuthType ? '验证方式' : '验证要求';
    throw new AppError('schema_changed', '学校页面未能确认' + missing + '，无法在应用内继续验证。');
  }
  if (!reAuthType || !isMultifactor || !reAuthUserId) {
    throw new AppError('schema_changed', 'MFA 二次验证页面缺少关键字段（reAuthType/isMultifactor/reAuthUserId）');
  }

  const pwdEncryptSalt = extractParam(bestBlock, 'pwdEncryptSalt');
  return {
    createdAt: Date.now(),
    ...(principal ? { principal } : {}),
    service: extractParam(bestBlock, 'service') ?? '',
    reAuthType,
    isMultifactor,
    reAuthUserId,
    ...(pwdEncryptSalt ? { pwdEncryptSalt } : {}),
    availableMethods,
  };
}

export function extractExecutionToken(html: string): string | undefined {
  const inputRe = /<input\b[^>]*name=["']execution["'][^>]*value=["']([^"']+)["']/i;
  const m1 = inputRe.exec(html);
  if (m1?.[1]) return m1[1].trim();
  const inputRevRe = /<input\b[^>]*value=["']([^"']+)["'][^>]*name=["']execution["']/i;
  const m2 = inputRevRe.exec(html);
  if (m2?.[1]) return m2[1].trim();
  const bareRe = /execution["']?\s*[:=]\s*["']([^"']+)["']/;
  const m3 = bareRe.exec(html);
  if (m3?.[1]) return m3[1].trim();
  return undefined;
}

export async function changeReauthType(
  http: SafeHttpClient,
  ctx: PendingReauthState,
  methodId: number,
  authBase = IDAS_AUTH_BASE
): Promise<PendingReauthState> {
  if (!ctx.isMultifactor) throw new AppError('input', '学校未提供可切换的验证表单');
  const resp = await http.postForm(
    `${authBase}/reAuthCheck/changeReAuthType.do`,
    {
      isMultifactor: ctx.isMultifactor,
      reAuthType: String(methodId),
      service: ctx.service,
    },
    {
      channel: 'campus',
      headers: {
        Referer: REAUTH_REFERER,
        'X-Requested-With': 'XMLHttpRequest',
      },
    }
  );
  assertAuthResponse(resp, authBase);
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(resp.body) as Record<string, unknown>;
  } catch {
    throw new AppError('service', `切换 MFA 方式未返回有效 JSON`);
  }
  const code = json.code;
  if (code !== 1 && code !== '1') {
    throw new AppError('login', '学校未接受此次验证方式切换');
  }
  return {
    ...ctx,
    reAuthType: String(methodId),
    availableMethods: ctx.availableMethods.map((m) => ({
      ...m,
      current: m.id === methodId,
    })),
  };
}

export async function sendReauthDynamicCode(
  http: SafeHttpClient,
  ctx: PendingReauthState,
  methodId: number,
  authBase = IDAS_AUTH_BASE
): Promise<{ methodId: number; res: string }> {
  if (!ctx.isMultifactor) throw new AppError('input', '学校未提供动态码验证表单');
  const authCodeTypeName = AUTH_CODE_TYPE_MAP[methodId];
  if (!authCodeTypeName) {
    throw new AppError('input', `验证方式 ${methodId} 不支持发送动态验证码`);
  }
  const resp = await http.postForm(
    `${authBase}/dynamicCode/getDynamicCodeByReauth.do`,
    {
      userName: ctx.reAuthUserId,
      authCodeTypeName,
    },
    {
      channel: 'campus',
      headers: {
        Referer: REAUTH_REFERER,
        'X-Requested-With': 'XMLHttpRequest',
      },
    }
  );
  assertAuthResponse(resp, authBase);
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(resp.body) as Record<string, unknown>;
  } catch {
    throw new AppError('service', `发送 MFA 动态码未返回有效 JSON`);
  }
  const res = typeof json.res === 'string' ? json.res : 'unknown';
  if (!OK_SEND_RES.has(res)) {
    throw new AppError('login', '未能发送动态验证码，请确认验证方式并稍后重试');
  }
  return { methodId, res };
}

export async function finishReauthToService(
  http: SafeHttpClient,
  ctx: PendingReauthState,
  authBase = IDAS_AUTH_BASE
): Promise<void> {
  const loginUrl = ctx.service
    ? `${authBase}/login?service=${encodeURIComponent(ctx.service)}`
    : `${authBase}/login`;
  const resp = await http.get(loginUrl, { channel: 'campus' });
  assertAuthResponse(resp);
  if (isReauthUrl(resp.url) || resp.url.includes('webvpn.uestc.edu.cn/login')) {
    throw new AppError('login', 'MFA 提交后会话仍处于锁定状态，请重试验证');
  }
  if (resp.url.includes('ticket=ST-') || (resp.status >= 200 && resp.status < 300 && !resp.url.includes('/authserver/login'))) {
    return;
  }
  // CAS 5.x 停在渲染页时，携带 execution 发送近空表单换取 ST
  const execution = extractExecutionToken(resp.body);
  if (!execution) {
    throw new AppError('schema_changed', `MFA 完成后未能提取 execution 令牌（${redactUrl(resp.url)}）`);
  }
  const postResp = await http.postForm(
    loginUrl,
    {
      username: '',
      password: '',
      captcha: '',
      _eventId: 'submit',
      cllt: 'userNameLogin',
      dllt: 'generalLogin',
      lt: '',
      execution,
    },
    { channel: 'campus' }
  );
  assertAuthResponse(postResp);
  if (
    !isReauthUrl(postResp.url) &&
    !postResp.url.includes('webvpn.uestc.edu.cn/login') &&
    (postResp.url.includes('ticket=ST-') || !postResp.url.includes('/authserver/login'))
  ) {
    return;
  }
  throw new AppError('login', 'MFA 校验已通过但换取业务会话失败');
}

export async function submitReauthVerification(
  http: SafeHttpClient,
  ctx: PendingReauthState,
  options: {
    methodId: number;
    code?: string;
    password?: string;
    trustDevice: boolean;
    authBase?: string;
  }
): Promise<void> {
  const authBase = options.authBase ?? IDAS_AUTH_BASE;
  if (!ctx.isMultifactor) throw new AppError('input', '学校未提供可提交的验证表单');
  const kind = classifyReauthMethod(options.methodId);
  if (kind === 'unsupported' || kind === 'wechat') {
    throw new AppError('input', `方式 ${options.methodId} 请走对应的校验入口（微信请使用 --wechat）`);
  }
  if (ctx.reAuthType !== String(options.methodId)) {
    throw new AppError(
      'input',
      `当前 MFA 方式为 ${ctx.reAuthType}，与提交方式 ${options.methodId} 不一致`,
      { hint: '请先执行切换方式或使用 send 命令自动切换' }
    );
  }

  let encryptedPassword = '';
  let dynamicCode = '';
  if (kind === 'dynamic_code') {
    if (!options.code || !options.code.trim()) {
      throw new AppError('input', '请通过终端隐藏输入或 --code-stdin 提交动态码');
    }
    dynamicCode = options.code.trim();
  } else if (kind === 'password') {
    if (!ctx.pwdEncryptSalt) {
      throw new AppError('schema_changed', 'MFA 页面未提供 pwdEncryptSalt，无法使用密码二次验证');
    }
    if (!options.password) {
      throw new AppError('input', '密码二次验证需要通过 --password-stdin 或环境变量提供密码');
    }
    encryptedPassword = encryptIdasPassword(options.password, ctx.pwdEncryptSalt);
  }

  const resp = await http.postForm(
    `${authBase}/reAuthCheck/reAuthSubmit.do`,
    {
      service: ctx.service,
      reAuthType: ctx.reAuthType,
      isMultifactor: ctx.isMultifactor,
      password: encryptedPassword,
      dynamicCode,
      uuid: '',
      answer1: '',
      answer2: '',
      otpCode: '',
      skipTmpReAuth: options.trustDevice ? 'true' : 'false',
    },
    {
      channel: 'campus',
      headers: {
        Referer: REAUTH_REFERER,
        'X-Requested-With': 'XMLHttpRequest',
      },
    }
  );

  assertAuthResponse(resp, authBase);
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(resp.body) as Record<string, unknown>;
  } catch {
    throw new AppError('service', `MFA 提交未返回有效 JSON`);
  }
  const rawCode = json.code !== undefined && json.code !== null ? String(json.code).trim() : '';
  const lowerCode = rawCode.toLowerCase();
  if (!['reauth_success', 'success', '1'].includes(lowerCode)) {
    throw new AppError('login', '学校未确认二次认证通过，请核对验证方式与有效期');
  }

  await finishReauthToService(http, ctx, authBase);
}
