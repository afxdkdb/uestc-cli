import { AppError } from '../core/errors.js';
import { sanitizeControlChars } from '../core/redact.js';

export const CHARGER_API_ORIGIN = 'https://wemp.issks.com';
export const CHARGER_NEAR_URL = `${CHARGER_API_ORIGIN}/device/v1/near/station`;
export const QINGSHUIHE_CENTER = {
  latitude: 30.74566536567867,
  longitude: 103.92188101700906,
} as const;
export const CHARGER_CENTERS = {
  qsh: QINGSHUIHE_CENTER,
  sh: { latitude: 30.6758, longitude: 104.1015 },
} as const;
export type ChargerCampus = keyof typeof CHARGER_CENTERS;

export function parseChargerCampus(value: string | null): ChargerCampus {
  if (value === null || value === 'qsh') return 'qsh';
  if (value === 'sh') return 'sh';
  throw new AppError('input', '充电桩校区无效，请选择清水河或沙河校区');
}

const DEFAULT_TIMEOUT_MS = 12_000;
const TILE_TIMEOUT_MS = 8_000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_TILE_BYTES = 256 * 1024;
const TILE_CACHE_LIMIT = 160;
const CAMPUS_MAX_RADIUS_METERS = { qsh: 2_800, sh: 1_500 };

const CHARGER_HEADERS: Record<string, string> = {
  'sec-ch-ua-platform': '"Android"',
  'sec-ch-ua': '"Chromium";v="142", "Android WebView";v="142", "Not_A Brand";v="99"',
  systemphone: 'Android 16',
  'sec-ch-ua-mobile': '?1',
  brands: '2407FRK8EC',
  'user-agent':
    'Mozilla/5.0 (Linux; Android 16; 2407FRK8EC Build/BP2A.250605.031.A3; wv) ' +
    'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  'content-type': 'application/json;charset=utf-8',
  accept: '*/*',
  origin: 'https://api.issks.com',
  'x-requested-with': 'com.tencent.mm',
  'sec-fetch-site': 'same-site',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
  referer: 'https://api.issks.com/',
  'accept-language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
};

const QINGSHUIHE_NAME_RE =
  /电子科大|清水河|成电|硕丰|学知苑|博翰苑|朝阳餐厅|紫荆餐厅|学子餐厅|经管|物理学院|数学科学|光电|立人楼|集成电路|众创空间|研究院大楼|基础教学|主楼|后勤|科研教学/;

export type OutletStatus = 1 | 2 | 3; // 1=空闲, 2=充电中, 3=故障

export interface ChargerStation {
  stationId: number;
  stationName: string;
  stationNo: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  freeNum: number;
  totalSlots: number;
  distance: number | null;
  inCampus: boolean;
}

export interface ChargerStationsResult {
  campus: ChargerCampus;
  updatedAt: string;
  center: { latitude: number; longitude: number };
  summary: {
    stationCount: number;
    freeStations: number;
    fullStations: number;
    totalFreeOutlets: number;
    totalSlots: number;
    locatedStations: number;
  };
  stations: ChargerStation[];
}

export interface ChargerOutlet {
  stationId: number;
  serial: number;
  outletNo: string;
  status: OutletStatus;
  powerW: number | null;
  fee: number | null;
  usedMin: number | null;
}

export interface ChargerOutletsResult {
  stationId: number;
  updatedAt: string;
  counts: {
    free: number;
    busy: number;
    broken: number;
    total: number;
  };
  outlets: ChargerOutlet[];
}

export type ChargerFetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

interface TileCacheEntry {
  contentType: string;
  data: Buffer;
  storedAt: number;
}

const tileCache = new Map<string, TileCacheEntry>();

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function readBodyLimited(resp: Response, maxBytes: number): Promise<Buffer> {
  if (!resp.body) {
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new AppError('service', '充电桩接口响应体过大');
    }
    return Buffer.from(ab);
  }
  const reader = resp.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new AppError('service', '充电桩接口响应体超出限制');
        }
        chunks.push(Buffer.from(value));
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

async function fetchJsonSafe(
  url: string,
  init: RequestInit,
  fetchImpl: ChargerFetchLike,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<unknown> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'wemp.issks.com') {
    throw new AppError('security', '拒绝访问非授权充电桩主机');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetchImpl(parsed, {
      ...init,
      redirect: 'error',
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      throw new AppError('service', `充电桩接口返回 HTTP ${resp.status}`);
    }
    const buf = await readBodyLimited(resp, MAX_JSON_BYTES);
    try {
      return JSON.parse(buf.toString('utf8'));
    } catch {
      throw new AppError('schema_changed', '充电桩接口返回了非 JSON 数据');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('service', '充电桩接口请求超时，请检查网络连接');
    }
    throw new AppError('service', `充电桩接口请求失败：${err instanceof Error ? err.message : String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}

function asFiniteNumber(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function cleanText(v: unknown, maxLen = 160): string {
  if (typeof v !== 'string') return '';
  return sanitizeControlChars(v).trim().slice(0, maxLen);
}

export function normalizeStation(raw: Record<string, unknown>, campus: ChargerCampus = 'qsh'): ChargerStation | null {
  const center = CHARGER_CENTERS[campus];
  const stationId = asFiniteNumber(raw.stationId);
  if (stationId === null || !Number.isInteger(stationId) || stationId <= 0) return null;

  const stationName = cleanText(raw.stationName, 120) || `站点 ${stationId}`;
  const stationNo = cleanText(raw.stationNo, 64);
  const address = cleanText(raw.address, 200);
  const freeNum = Math.max(0, Math.round(asFiniteNumber(raw.freeNum) ?? 0));
  const rawSlots = asFiniteNumber(raw.switchType);
  const totalSlots = rawSlots && rawSlots > 0 ? Math.max(freeNum, Math.round(rawSlots)) : Math.max(freeNum, 0);

  const rawLat = asFiniteNumber(raw.latitude);
  const rawLng = asFiniteNumber(raw.longitude);
  let latitude: number | null = rawLat;
  let longitude: number | null = rawLng;
  let computedDist: number | null = null;
  let coordInCampus = false;

  if (
    rawLat !== null &&
    rawLng !== null &&
    rawLat >= -90 &&
    rawLat <= 90 &&
    rawLng >= -180 &&
    rawLng <= 180
  ) {
    computedDist = Math.round(haversineMeters(center.latitude, center.longitude, rawLat, rawLng));
    coordInCampus = computedDist <= CAMPUS_MAX_RADIUS_METERS[campus];
  }

  const label = stationName + ' ' + address;
  // Both search circles also contain residential or business parks.
  const explicitlyNamed = campus === 'sh' ? /沙河校区/.test(label) : /清水河/.test(label);
  if (campus === 'sh' ? /清水河/.test(label) : /沙河校区/.test(label)) return null;
  const campusLandmark = campus === 'sh'
    ? /电子科技大学|电子科大|成电|万人公寓/.test(label)
    : QINGSHUIHE_NAME_RE.test(label) || /电子科技大学/.test(label);
  if (!explicitlyNamed && !(coordInCampus && campusLandmark)) return null;

  // Some campus stations (e.g. West Gate) report erroneous far-away coordinates in the upstream API;
  // keep them in the list but clear bogus coordinates so they don't distort the campus map.
  if (!coordInCampus) {
    latitude = null;
    longitude = null;
  }

  const apiDist = asFiniteNumber(raw.distance);
  const distance = coordInCampus
    ? computedDist
    : apiDist !== null && apiDist >= 0 && apiDist <= CAMPUS_MAX_RADIUS_METERS[campus]
      ? Math.round(apiDist)
      : null;

  return {
    stationId,
    stationName,
    stationNo,
    address,
    latitude,
    longitude,
    freeNum,
    totalSlots,
    distance,
    inCampus: true,
  };
}

export async function fetchChargerStations(
  fetchImpl: ChargerFetchLike = fetch,
  campus: ChargerCampus = 'qsh'
): Promise<ChargerStationsResult> {
  const center = CHARGER_CENTERS[campus];
  const payload = {
    page: 1,
    pageSize: 200,
    scale: 3,
    ...center,
    userLatitude: center.latitude,
    userLongitude: center.longitude,
  };

  const raw = (await fetchJsonSafe(
    CHARGER_NEAR_URL,
    {
      method: 'POST',
      headers: CHARGER_HEADERS,
      body: JSON.stringify(payload),
    },
    fetchImpl
  )) as Record<string, unknown>;

  if (String(raw?.code ?? '') !== '1') {
    throw new AppError('service', `充电桩列表接口异常：${cleanText(raw?.msg, 80) || '未知错误'}`);
  }

  const dataObj = raw.data as Record<string, unknown> | undefined;
  const rows = Array.isArray(dataObj?.elecStationData) ? dataObj.elecStationData : [];
  const seen = new Map<number, ChargerStation>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const normalized = normalizeStation(item as Record<string, unknown>, campus);
    if (normalized && !seen.has(normalized.stationId)) {
      seen.set(normalized.stationId, normalized);
    }
  }

  const stations = [...seen.values()];
  let freeStations = 0;
  let totalFreeOutlets = 0;
  let totalSlots = 0;
  let locatedStations = 0;
  for (const s of stations) {
    if (s.freeNum > 0) freeStations++;
    totalFreeOutlets += s.freeNum;
    totalSlots += s.totalSlots;
    if (s.latitude !== null && s.longitude !== null) locatedStations++;
  }

  return {
    updatedAt: new Date().toISOString(),
    campus,
    center: { ...center },
    summary: {
      stationCount: stations.length,
      freeStations,
      fullStations: stations.length - freeStations,
      totalFreeOutlets,
      totalSlots,
      locatedStations,
    },
    stations,
  };
}

const SAFE_OUTLET_NO_RE = /^[A-Za-z0-9_-]{4,40}$/;

async function fetchOutletDetail(
  outletNo: string,
  fetchImpl: ChargerFetchLike
): Promise<Pick<ChargerOutlet, 'powerW' | 'fee' | 'usedMin'> | null> {
  if (!SAFE_OUTLET_NO_RE.test(outletNo)) return null;
  const url = `${CHARGER_API_ORIGIN}/charge/v1/charging/outlet/${encodeURIComponent(outletNo)}`;
  try {
    const raw = (await fetchJsonSafe(
      url,
      { method: 'GET', headers: CHARGER_HEADERS },
      fetchImpl,
      10_000
    )) as Record<string, unknown>;
    if (String(raw?.code ?? '') !== '1') return null;
    const d = (raw.data ?? {}) as Record<string, unknown>;
    const powerFee = (d.powerFee ?? {}) as Record<string, unknown>;
    const match = /^(\d+(?:\.\d+)?)\s*(k?w)?$/i.exec(String(powerFee.billingPower ?? '').trim());
    const watts = match ? Number(match[1]) * (match[2]?.toLowerCase() === 'kw' ? 1000 : 1) : NaN;
    const fee = asFiniteNumber(d.usedfee);
    const minutes = asFiniteNumber(d.usedmin);
    return {
      powerW: Number.isFinite(watts) ? watts : null,
      fee: fee === null ? null : Math.round(fee * 100) / 100,
      usedMin: minutes === null ? null : Math.max(0, Math.round(minutes)),
    };
  } catch {
    return null;
  }
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      const item = items[idx];
      if (item !== undefined) {
        await worker(item);
      }
    }
  });
  await Promise.all(workers);
}

export async function fetchChargerOutlets(
  stationId: number,
  fetchImpl: ChargerFetchLike = fetch
): Promise<ChargerOutletsResult> {
  if (!Number.isInteger(stationId) || stationId <= 0 || stationId > 999_999_999) {
    throw new AppError('input', '站点编号无效');
  }
  const url = `${CHARGER_API_ORIGIN}/charge/v1/outlet/station/outlets/${stationId}`;
  const raw = (await fetchJsonSafe(
    url,
    { method: 'GET', headers: CHARGER_HEADERS },
    fetchImpl
  )) as Record<string, unknown>;

  if (String(raw?.code ?? '') !== '1') {
    throw new AppError('service', `插座列表接口异常：${cleanText(raw?.msg, 80) || '未知错误'}`);
  }

  const rows = Array.isArray(raw.data) ? raw.data : [];
  const outlets: ChargerOutlet[] = [];
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawStatus = asFiniteNumber(rec.currentChargingRecordId);
    const status: OutletStatus = rawStatus === 1 || rawStatus === 2 || rawStatus === 3 ? rawStatus : 3;
    const serial = Math.max(0, Math.round(asFiniteNumber(rec.outletSerialNo) ?? outlets.length + 1));
    const outletNo = cleanText(rec.outletNo, 40);
    outlets.push({
      stationId,
      serial,
      outletNo,
      status,
      powerW: null,
      fee: null,
      usedMin: null,
    });
  }

  const busyOutlets = outlets.filter((o) => o.status === 2 && SAFE_OUTLET_NO_RE.test(o.outletNo));
  if (busyOutlets.length > 0) {
    await runWithConcurrency(busyOutlets, 6, async (outlet) => {
      const detail = await fetchOutletDetail(outlet.outletNo, fetchImpl);
      if (detail) {
        outlet.powerW = detail.powerW;
        outlet.fee = detail.fee;
        outlet.usedMin = detail.usedMin;
      }
    });
  }

  outlets.sort((a, b) => a.serial - b.serial);
  let free = 0;
  let busy = 0;
  let broken = 0;
  for (const o of outlets) {
    if (o.status === 1) free++;
    else if (o.status === 2) busy++;
    else broken++;
  }

  return {
    stationId,
    updatedAt: new Date().toISOString(),
    counts: { free, busy, broken, total: outlets.length },
    outlets,
  };
}

function latLngToTile(lat: number, lng: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}

export function isAllowedCampusTile(z: number, x: number, y: number): boolean {
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (z < 12 || z > 18) return false;
  // Restrict strictly to the greater Chengdu / UESTC bounding box to prevent open-proxy abuse.
  const nw = latLngToTile(30.92, 103.68, z);
  const se = latLngToTile(30.58, 104.22, z);
  return x >= nw.x - 1 && x <= se.x + 1 && y >= nw.y - 1 && y <= se.y + 1;
}

export async function fetchCampusMapTile(
  z: number,
  x: number,
  y: number,
  fetchImpl: ChargerFetchLike = fetch
): Promise<{ contentType: string; data: Buffer }> {
  if (!isAllowedCampusTile(z, x, y)) {
    throw new AppError('input', '地图瓦片坐标超出校园范围');
  }

  const key = `${z}/${x}/${y}`;
  const cached = tileCache.get(key);
  if (cached && Date.now() - cached.storedAt < 60 * 60 * 1000) {
    return { contentType: cached.contentType, data: cached.data };
  }

  const sub = ((x + y) & 3) + 1;
  const tileUrl = new URL(
    `https://webrd0${sub}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=${x}&y=${y}&z=${z}`
  );
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TILE_TIMEOUT_MS);
  try {
    const resp = await fetchImpl(tileUrl, {
      method: 'GET',
      redirect: 'error',
      signal: ctrl.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36',
        accept: 'image/png,image/*;q=0.8',
      },
    });
    if (!resp.ok) {
      throw new AppError('service', `地图瓦片加载失败 (HTTP ${resp.status})`);
    }
    const contentType = resp.headers.get('content-type')?.split(';')[0]?.trim() || 'image/png';
    if (!contentType.startsWith('image/')) {
      throw new AppError('service', '地图瓦片返回了非图像内容');
    }
    const data = await readBodyLimited(resp, MAX_TILE_BYTES);
    if (tileCache.size >= TILE_CACHE_LIMIT) {
      const oldestKey = tileCache.keys().next().value;
      if (oldestKey) tileCache.delete(oldestKey);
    }
    tileCache.set(key, { contentType, data, storedAt: Date.now() });
    return { contentType, data };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('service', '地图瓦片加载失败');
  } finally {
    clearTimeout(timer);
  }
}
