import type { UestcAuth } from '../auth/idas.js';
import { looksUnauthenticated, type SubsystemManager } from '../auth/subsystem.js';
import type { ConfigStore, PowerSnapshot } from '../core/config.js';
import { AppError } from '../core/errors.js';
import {
  POWER_GATEWAY_MAX_BODY_BYTES,
  validatePowerGatewayUrl,
  type SafeResponse,
} from '../core/http.js';
import { redactUrl, sanitizeExternalText } from '../core/redact.js';
import { toWebVpnUrl } from '../core/webvpn.js';

export const ONLINE_SITE_BASE = 'https://online.uestc.edu.cn/site';
export const ONLINE_REFERER = 'https://online.uestc.edu.cn/page/';

export interface PowerInfo {
  roomName: string;
  roomId: string;
  meterRoomId: string;
  buildingId: string;
  campusId: string;
  roomNumber: string;
  remainingEnergyKwh: number;
  remainingMoneyCny: number;
  message: string;
  lowEnergyWarning: boolean;
  source: 'portal' | 'gateway_retry';
}

export interface DailyPowerPoint {
  date: string;
  remainingEnergyKwh: number;
  remainingMoneyCny: number;
  deltaEnergyKwh?: number;
  deltaMoneyCny?: number;
  recharged?: boolean;
}

export interface PowerTrendReport {
  roomName: string;
  daysRequested: number;
  sampleCount: number;
  dayCount: number;
  latest?: {
    date: string;
    remainingEnergyKwh: number;
    remainingMoneyCny: number;
  };
  avgDailyEnergyKwh: number | null;
  avgDailyMoneyCny: number | null;
  totalConsumedEnergyKwh: number;
  totalConsumedMoneyCny: number;
  estimatedDaysRemaining: number | null;
  rechargeDaysSkipped: number;
  dailyPoints: DailyPowerPoint[];
}

function parseLossyNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const n = Number.parseFloat(val.trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function formatBeijingDate(tsMs: number): string {
  const shifted = new Date(tsMs + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractPowerRetryUrl(rawD: string): string | null {
  const inner = rawD.startsWith('失败') ? rawD.slice('失败'.length) : rawD;
  try {
    const parsed = JSON.parse(inner) as Record<string, unknown>;
    if (typeof parsed.url === 'string' && /^https?:\/\//i.test(parsed.url)) {
      return parsed.url;
    }
  } catch {
    // 非 JSON 载荷
  }
  return null;
}

function parsePowerPayloadObject(
  obj: Record<string, unknown>,
  source: 'portal' | 'gateway_retry'
): PowerInfo | null {
  const energy = parseLossyNumber(obj.sydl);
  const money = parseLossyNumber(obj.syje);
  const roomNameRaw = typeof obj.roomName === 'string' ? obj.roomName : '';
  if (energy === null || money === null || !roomNameRaw.trim()) {
    return null;
  }
  const strField = (k: string): string =>
    typeof obj[k] === 'string' && obj[k].trim() ? sanitizeExternalText(obj[k], 64) : 'unknown';

  return {
    roomName: sanitizeExternalText(roomNameRaw, 64),
    roomId: strField('roomId'),
    meterRoomId: strField('dffjbh'),
    buildingId: strField('buiId'),
    campusId: strField('areaid'),
    roomNumber: strField('fjh'),
    remainingEnergyKwh: Number(energy.toFixed(2)),
    remainingMoneyCny: Number(money.toFixed(2)),
    message: typeof obj.msg === 'string' ? sanitizeExternalText(obj.msg, 120) : '',
    lowEnergyWarning: energy < 10 || money < 10,
    source,
  };
}

export function parsePowerResponseBody(
  body: string,
  status: number,
  source: 'portal' | 'gateway_retry'
): { info?: PowerInfo; retryUrl?: string; unauthenticated?: boolean; businessError?: string } {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(body) as Record<string, unknown>;
  } catch {
    if (status === 401 || status === 403) return { unauthenticated: true };
    return { businessError: `电费接口返回非 JSON（HTTP ${status}）` };
  }

  // 直接电费网关可能直接返回平铺字段 { sydl, syje, roomName, ... }
  const directInfo = parsePowerPayloadObject(json, source);
  if (directInfo) {
    return { info: directInfo };
  }

  const errCode = parseLossyNumber(json.e);
  const msg = typeof json.m === 'string' ? sanitizeExternalText(json.m, 160) : '';
  const d = json.d;

  if (d && typeof d === 'object' && !Array.isArray(d)) {
    const nested = parsePowerPayloadObject(d as Record<string, unknown>, source);
    if (nested) {
      return { info: nested };
    }
  }

  if (d === '学生住宿信息不存在') {
    return { businessError: '学生住宿信息不存在' };
  }
  if (typeof d === 'string') {
    const retryUrl = extractPowerRetryUrl(d);
    if (retryUrl) {
      return { retryUrl, businessError: msg || '门户要求直连内网电费网关查询' };
    }
  }

  if (errCode === 401 || status === 401 || status === 403) {
    return { unauthenticated: true, businessError: msg || '门户会话已失效' };
  }

  return {
    businessError: msg || `电费查询未返回读数（e=${String(json.e ?? 'unknown')}）`,
  };
}

export function calculatePowerTrend(
  roomName: string,
  snapshots: readonly PowerSnapshot[],
  days = 30
): PowerTrendReport {
  const clampedDays = Math.max(1, Math.min(365, Math.floor(days)));
  const sorted = [...snapshots].sort((a, b) => a.ts - b.ts);
  if (sorted.length === 0) {
    return {
      roomName,
      daysRequested: clampedDays,
      sampleCount: 0,
      dayCount: 0,
      avgDailyEnergyKwh: null,
      avgDailyMoneyCny: null,
      totalConsumedEnergyKwh: 0,
      totalConsumedMoneyCny: 0,
      estimatedDaysRemaining: null,
      rechargeDaysSkipped: 0,
      dailyPoints: [],
    };
  }

  // 按北京自然日保留当日最后一条快照
  const byDay = new Map<string, PowerSnapshot>();
  for (const s of sorted) {
    byDay.set(s.date, s);
  }
  const allDays = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const recentDays = allDays.slice(-clampedDays);

  let consumedEnergy = 0;
  let consumedMoney = 0;
  let effectiveDays = 0;
  let rechargeDaysSkipped = 0;

  const dailyPoints: DailyPowerPoint[] = [];
  for (let i = 0; i < recentDays.length; i++) {
    const cur = recentDays[i]!;
    const point: DailyPowerPoint = {
      date: cur.date,
      remainingEnergyKwh: cur.remainingEnergy,
      remainingMoneyCny: cur.remainingMoney,
    };
    if (i > 0) {
      const prev = recentDays[i - 1]!;
      const dayGap = Math.max(
        1,
        Math.round(
          (Date.parse(`${cur.date}T00:00:00Z`) - Date.parse(`${prev.date}T00:00:00Z`)) /
            (24 * 3600 * 1000)
        )
      );
      const diffEnergy = prev.remainingEnergy - cur.remainingEnergy;
      const diffMoney = prev.remainingMoney - cur.remainingMoney;
      point.deltaEnergyKwh = Number((-diffEnergy).toFixed(2));
      point.deltaMoneyCny = Number((-diffMoney).toFixed(2));
      if (diffEnergy < -0.05 || diffMoney < -0.05) {
        // 余额或电量上涨，判定为充值段，跳过不计入消耗均值
        point.recharged = true;
        rechargeDaysSkipped++;
      } else {
        consumedEnergy += Math.max(0, diffEnergy);
        consumedMoney += Math.max(0, diffMoney);
        effectiveDays += dayGap;
      }
    }
    dailyPoints.push(point);
  }

  const latest = recentDays[recentDays.length - 1]!;
  const avgEnergy = effectiveDays > 0 ? consumedEnergy / effectiveDays : null;
  const avgMoney = effectiveDays > 0 ? consumedMoney / effectiveDays : null;
  const estDays =
    avgEnergy !== null && avgEnergy > 0.01
      ? Number((latest.remainingEnergy / avgEnergy).toFixed(1))
      : null;

  return {
    roomName,
    daysRequested: clampedDays,
    sampleCount: sorted.length,
    dayCount: recentDays.length,
    latest: {
      date: latest.date,
      remainingEnergyKwh: latest.remainingEnergy,
      remainingMoneyCny: latest.remainingMoney,
    },
    avgDailyEnergyKwh: avgEnergy !== null ? Number(avgEnergy.toFixed(2)) : null,
    avgDailyMoneyCny: avgMoney !== null ? Number(avgMoney.toFixed(2)) : null,
    totalConsumedEnergyKwh: Number(consumedEnergy.toFixed(2)),
    totalConsumedMoneyCny: Number(consumedMoney.toFixed(2)),
    estimatedDaysRemaining: estDays,
    rechargeDaysSkipped,
    dailyPoints,
  };
}

export class PowerService {
  constructor(
    private readonly auth: UestcAuth,
    private readonly subsystems: SubsystemManager,
    private readonly store: ConfigStore,
    private readonly siteBase = ONLINE_SITE_BASE,
    private readonly allowLoopbackGatewayForTest = false
  ) {}

  async query(): Promise<PowerInfo> {
    const info = await this.subsystems.withReadRetry('online', async () => {
      const url = `${this.siteBase}/bedroom`;
      const resp: SafeResponse = await this.auth.http.get(url, {
        channel: 'campus',
        maxBodyBytes: POWER_GATEWAY_MAX_BODY_BYTES,
        headers: {
          Referer: ONLINE_REFERER,
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (looksUnauthenticated(resp)) {
        throw new AppError('unauthenticated', '融合门户会话已过期');
      }

      const parsed = parsePowerResponseBody(resp.body, resp.status, 'portal');
      if (parsed.info) return parsed.info;
      if (parsed.unauthenticated) {
        throw new AppError('unauthenticated', parsed.businessError ?? '融合门户会话已失效');
      }

      if (parsed.retryUrl) {
        const validated = validatePowerGatewayUrl(parsed.retryUrl, this.allowLoopbackGatewayForTest);
        if (!validated) {
          throw new AppError(
            'security',
            `拒绝跟随非法电费重试地址（疑似 SSRF）：${redactUrl(parsed.retryUrl)}`
          );
        }
        // 若开启 --webvpn（非回环测试），已通过 SSRF 校验的电费网关经 WebVPN 白名单代理；否则直连无 Cookie 独立通道
        const useWebVpnGateway = this.auth.http.useWebVpn && !this.allowLoopbackGatewayForTest;
        const gwResp = useWebVpnGateway
          ? await this.auth.http.get(toWebVpnUrl(validated.toString()), {
              channel: 'campus',
              followRedirects: false,
              maxBodyBytes: POWER_GATEWAY_MAX_BODY_BYTES,
              headers: {
                Accept: 'application/json, text/plain, */*',
              },
            })
          : await this.auth.http.get(validated.toString(), {
              channel: 'power_gateway',
              followRedirects: false,
              maxBodyBytes: POWER_GATEWAY_MAX_BODY_BYTES,
              allowLoopbackForTest: this.allowLoopbackGatewayForTest,
              headers: {
                Referer: ONLINE_REFERER,
                Accept: 'application/json, text/plain, */*',
              },
            });
        const gwParsed = parsePowerResponseBody(gwResp.body, gwResp.status, 'gateway_retry');
        if (gwParsed.info) return gwParsed.info;
        throw new AppError(
          'service',
          gwParsed.businessError ?? `电费直连网关查询失败（HTTP ${gwResp.status}）`,
          { hint: '内网电费网关仅限校园网直连，校外请检查网络或稍后重试' }
        );
      }

      throw new AppError('service', parsed.businessError ?? '未能获取宿舍电费信息', {
        hint: '请确认统一身份认证账号已在网上服务大厅绑定宿舍房间号',
      });
    });

    const now = Date.now();
    this.store.appendPowerSnapshot(
      {
        ts: now,
        date: formatBeijingDate(now),
        roomName: info.roomName,
        remainingEnergy: info.remainingEnergyKwh,
        remainingMoney: info.remainingMoneyCny,
      },
      this.auth.getPrincipal()
    );

    return info;
  }

  private loadOwnPowerHistory(): Record<string, PowerSnapshot[]> {
    const history = this.store.loadPowerHistory();
    const currentPrincipal = this.auth.getPrincipal();
    if (currentPrincipal && history.principal && history.principal !== currentPrincipal) {
      return Object.create(null) as Record<string, PowerSnapshot[]>;
    }
    return history.rooms;
  }

  private pickLatestRoom(rooms: Record<string, PowerSnapshot[]>): string | undefined {
    let bestRoom: string | undefined;
    let bestTs = -1;
    for (const [room, list] of Object.entries(rooms)) {
      const latestTs = list.length > 0 ? list[list.length - 1]!.ts : 0;
      if (bestRoom === undefined || latestTs > bestTs) {
        bestRoom = room;
        bestTs = latestTs;
      }
    }
    return bestRoom;
  }

  getTrend(roomName?: string, days = 30): PowerTrendReport {
    const rooms = this.loadOwnPowerHistory();
    const chosenRoom = roomName ?? this.pickLatestRoom(rooms);
    if (!chosenRoom) {
      throw new AppError('input', '本地尚无电费历史快照', {
        hint: '请先至少运行一次 `uestc power query` 采集宿舍电费数据',
      });
    }
    const list = Object.hasOwn(rooms, chosenRoom) ? rooms[chosenRoom]! : [];
    return calculatePowerTrend(chosenRoom, list, days);
  }

  getHistory(roomName?: string, limit = 30): { roomName: string; total: number; snapshots: PowerSnapshot[] } {
    const rooms = this.loadOwnPowerHistory();
    const chosenRoom = roomName ?? this.pickLatestRoom(rooms);
    if (!chosenRoom) {
      return { roomName: '', total: 0, snapshots: [] };
    }
    const list = Object.hasOwn(rooms, chosenRoom) ? rooms[chosenRoom]! : [];
    const safeLimit = Math.max(1, Math.min(365, Math.floor(limit)));
    return {
      roomName: chosenRoom,
      total: list.length,
      snapshots: list.slice(-safeLimit),
    };
  }
}
