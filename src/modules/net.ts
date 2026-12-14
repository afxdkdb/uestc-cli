import { srunChecksum, srunEncodeUserInfo, srunHmacMd5 } from '../core/crypto.js';
import { AppError } from '../core/errors.js';
import type { SafeHttpClient } from '../core/http.js';
import { sanitizeExternalText } from '../core/redact.js';

export type SrunLoginType =
  | 'qsh-edu'
  | 'qsh-dx'
  | 'qshd-dx'
  | 'qshd-cmcc'
  | 'sh-edu'
  | 'sh-dx'
  | 'sh-cmcc';

export interface SrunProfile {
  type: SrunLoginType;
  campus: '清水河' | '沙河';
  area: string;
  isp: string;
  serverIp: string;
  domain: string;
  acid: string;
}

export const SRUN_PROFILES: readonly SrunProfile[] = [
  { type: 'qsh-edu', campus: '清水河', area: '教学办公区', isp: '教育网', serverIp: '10.253.0.237', domain: '@dx-uestc', acid: '1' },
  { type: 'qsh-dx', campus: '清水河', area: '教学办公区', isp: '中国电信', serverIp: '10.253.0.237', domain: '@dx', acid: '1' },
  { type: 'qshd-dx', campus: '清水河', area: '新建宿舍区', isp: '中国电信', serverIp: '10.253.0.235', domain: '@dx', acid: '3' },
  { type: 'qshd-cmcc', campus: '清水河', area: '新建宿舍区', isp: '中国移动', serverIp: '10.253.0.235', domain: '@cmcc', acid: '3' },
  { type: 'sh-edu', campus: '沙河', area: '全校区', isp: '教育网', serverIp: '192.168.9.8', domain: '@uestc', acid: '6' },
  { type: 'sh-dx', campus: '沙河', area: '全校区', isp: '中国电信', serverIp: '192.168.9.8', domain: '@dx', acid: '6' },
  { type: 'sh-cmcc', campus: '沙河', area: '全校区', isp: '中国移动', serverIp: '192.168.9.8', domain: '@cmccgx', acid: '6' },
];

export function resolveSrunProfile(type: string): SrunProfile {
  const found = SRUN_PROFILES.find((p) => p.type === type);
  if (!found) {
    throw new AppError('input', `未知的校园网接入类型：${type}`, {
      hint: '请先运行 `uestc net types` 查看支持的 7 种接入类型',
    });
  }
  return found;
}

/**
 * 严格校验深澜网关主机参数，防止通过 `--server "10.0.0.1:8080/api#"` 拼接注入端口、路径或查询串。
 */
export function validateSrunServer(server: string, allowLoopbackForTest = false): string {
  const clean = server.trim();
  if (allowLoopbackForTest && /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/i.test(clean)) {
    return clean;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (!m) {
    throw new AppError(
      'security',
      `非法深澜网关地址（仅允许纯私网 IPv4，不含端口或路径）：${sanitizeExternalText(server, 64)}`
    );
  }
  const octets = m.slice(1).map((n) => Number.parseInt(n, 10));
  if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) {
    throw new AppError('security', `非法深澜网关 IPv4 地址：${sanitizeExternalText(server, 64)}`);
  }
  return clean;
}

/**
 * 严格 JSONP 解析（禁止 eval），要求响应以 `<callback>(` 开头、`)` 结尾。
 */
export function parseSrunJsonp(body: string, callbackName: string): Record<string, unknown> {
  const trimmed = body.trim();
  const prefix = `${callbackName}(`;
  let inner = trimmed;
  if (trimmed.startsWith(prefix) && trimmed.endsWith(')')) {
    inner = trimmed.slice(prefix.length, -1);
  }
  try {
    const parsed = JSON.parse(inner) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new AppError('schema_changed', `深澜网关响应不是预期 JSONP/JSON：${sanitizeExternalText(body, 160)}`);
  }
}

export class CampusNetService {
  constructor(
    private readonly http: SafeHttpClient,
    private readonly allowLoopbackForTest = false
  ) {}

  listTypes(): readonly SrunProfile[] {
    return SRUN_PROFILES;
  }

  async status(options: { type?: string; server?: string } = {}): Promise<{
    server: string;
    online: boolean;
    username?: string;
    clientIp?: string;
    usedBytes?: number;
    balance?: number;
    rawError?: string;
  }> {
    const profile = resolveSrunProfile(options.type ?? 'qsh-edu');
    const server = validateSrunServer(options.server ?? profile.serverIp, this.allowLoopbackForTest);
    const cb = 'uestccli';
    const url = `http://${server}/cgi-bin/rad_user_info?callback=${cb}&_=${Date.now()}`;
    const resp = await this.http.get(url, {
      channel: 'portal_srun',
      followRedirects: false,
      allowLoopbackForTest: this.allowLoopbackForTest,
    });
    const json = parseSrunJsonp(resp.body, cb);
    const errStr = typeof json.error === 'string' ? json.error : '';
    const online = errStr === 'ok';
    return {
      server,
      online,
      ...(typeof json.user_name === 'string' && json.user_name
        ? { username: sanitizeExternalText(json.user_name, 64) }
        : {}),
      ...(typeof json.online_ip === 'string' && json.online_ip
        ? { clientIp: sanitizeExternalText(json.online_ip, 64) }
        : {}),
      ...(typeof json.sum_bytes === 'number' ? { usedBytes: json.sum_bytes } : {}),
      ...(typeof json.user_balance === 'number' ? { balance: json.user_balance } : {}),
      ...(!online && errStr ? { rawError: sanitizeExternalText(errStr, 80) } : {}),
    };
  }

  /**
   * 深澜校园网登录（写操作，doOnce 不自动重试；支持 --dry-run）。
   */
  async login(options: {
    username: string;
    password: string;
    type: string;
    clientIp?: string;
    server?: string;
    dryRun?: boolean;
  }): Promise<{
    dryRun: boolean;
    type: SrunLoginType;
    server: string;
    usernameWithDomain: string;
    clientIp?: string;
    message: string;
  }> {
    const profile = resolveSrunProfile(options.type);
    const server = validateSrunServer(options.server ?? profile.serverIp, this.allowLoopbackForTest);
    const usernameWithDomain = `${options.username.trim()}${profile.domain}`;
    if (!options.username.trim() || !options.password) {
      throw new AppError('input', '校园网登录需要账号和密码');
    }

    if (options.dryRun) {
      return {
        dryRun: true,
        type: profile.type,
        server,
        usernameWithDomain,
        ...(options.clientIp ? { clientIp: options.clientIp } : {}),
        message: 'dry-run 预演完成，未发送认证请求',
      };
    }

    const cb = 'uestccli';
    const ts1 = Date.now();
    const chalParams = new URLSearchParams({
      callback: cb,
      username: usernameWithDomain,
      ip: options.clientIp ?? '',
      _: String(ts1),
    });
    const chalUrl = `http://${server}/cgi-bin/get_challenge?${chalParams.toString()}`;
    const chalResp = await this.http.get(chalUrl, {
      channel: 'portal_srun',
      followRedirects: false,
      allowLoopbackForTest: this.allowLoopbackForTest,
    });
    const chalJson = parseSrunJsonp(chalResp.body, cb);
    if (chalJson.error !== 'ok' || typeof chalJson.challenge !== 'string' || !chalJson.challenge) {
      const msg =
        typeof chalJson.ploy_msg === 'string' && chalJson.ploy_msg
          ? chalJson.ploy_msg
          : typeof chalJson.error_msg === 'string' && chalJson.error_msg
            ? chalJson.error_msg
            : String(chalJson.error ?? '获取 challenge 失败');
      throw new AppError('service', `校园网获取 challenge 失败：${sanitizeExternalText(msg, 120)}`);
    }

    const challenge = chalJson.challenge;
    const resolvedIp =
      options.clientIp ||
      (typeof chalJson.client_ip === 'string' && chalJson.client_ip ? chalJson.client_ip : '');
    if (!resolvedIp) {
      throw new AppError('input', '未能从网关自动探测本机 IP，请通过 --ip 手动指定本机校园网 IP');
    }

    const userInfoJson = JSON.stringify({
      username: usernameWithDomain,
      password: options.password,
      ip: resolvedIp,
      acid: profile.acid,
      enc_ver: 'srun_bx1',
    });
    const encodedInfo = srunEncodeUserInfo(userInfoJson, challenge);
    const hmd5 = srunHmacMd5(options.password, challenge);
    const chksum = srunChecksum(
      challenge,
      usernameWithDomain,
      hmd5,
      profile.acid,
      resolvedIp,
      encodedInfo
    );

    const loginParams = new URLSearchParams({
      callback: cb,
      action: 'login',
      username: usernameWithDomain,
      password: `{MD5}${hmd5}`,
      ac_id: profile.acid,
      ip: resolvedIp,
      chksum,
      info: `{SRBX1}${encodedInfo}`,
      n: '200',
      type: '1',
      os: 'Windows 10',
      name: 'Windows',
      double_stack: '0',
      _: String(Date.now()),
    });
    const loginUrl = `http://${server}/cgi-bin/srun_portal?${loginParams.toString()}`;
    const loginResp = await this.http.get(loginUrl, {
      channel: 'portal_srun',
      followRedirects: false,
      allowLoopbackForTest: this.allowLoopbackForTest,
    });
    const loginJson = parseSrunJsonp(loginResp.body, cb);
    if (loginJson.error !== 'ok') {
      const msg =
        (typeof loginJson.ploy_msg === 'string' && loginJson.ploy_msg) ||
        (typeof loginJson.error_msg === 'string' && loginJson.error_msg) ||
        String(loginJson.error ?? '认证失败');
      throw new AppError('login', `校园网认证失败：${sanitizeExternalText(msg, 140)}`, {
        hint: '请检查账号密码、所选校区/运营商类型，并确认关闭了系统代理或 VPN',
      });
    }

    return {
      dryRun: false,
      type: profile.type,
      server,
      usernameWithDomain,
      clientIp: typeof loginJson.client_ip === 'string' ? loginJson.client_ip : resolvedIp,
      message:
        typeof loginJson.suc_msg === 'string' && loginJson.suc_msg
          ? sanitizeExternalText(loginJson.suc_msg, 80)
          : 'login_ok',
    };
  }

  /**
   * 深澜校园网注销（写操作，doOnce，支持 --dry-run）。
   */
  async logout(options: {
    type: string;
    username?: string;
    clientIp?: string;
    server?: string;
    dryRun?: boolean;
  }): Promise<{ dryRun: boolean; server: string; message: string }> {
    const profile = resolveSrunProfile(options.type);
    const server = validateSrunServer(options.server ?? profile.serverIp, this.allowLoopbackForTest);
    if (options.dryRun) {
      return {
        dryRun: true,
        server,
        message: 'dry-run 预演完成，未发送校园网下线请求',
      };
    }
    const cb = 'uestccli';
    const params = new URLSearchParams({
      callback: cb,
      action: 'logout',
      ac_id: profile.acid,
      ip: options.clientIp ?? '',
      username: options.username ? `${options.username.trim()}${profile.domain}` : '',
      _: String(Date.now()),
    });
    const url = `http://${server}/cgi-bin/srun_portal?${params.toString()}`;
    const resp = await this.http.get(url, {
      channel: 'portal_srun',
      followRedirects: false,
      allowLoopbackForTest: this.allowLoopbackForTest,
    });
    const json = parseSrunJsonp(resp.body, cb);
    if (json.error !== 'ok') {
      const msg =
        (typeof json.error_msg === 'string' && json.error_msg) ||
        String(json.error ?? '下线失败');
      throw new AppError('service', `校园网下线失败：${sanitizeExternalText(msg, 120)}`);
    }
    return {
      dryRun: false,
      server,
      message:
        typeof json.suc_msg === 'string' && json.suc_msg
          ? sanitizeExternalText(json.suc_msg, 80)
          : 'logout_ok',
    };
  }
}
