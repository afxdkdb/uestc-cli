import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isTrustedBfpCookie, type StoredCookie } from './cookies.js';
import {
  decryptLocalBlob,
  encryptLocalBlob,
  generateBfp,
  type EncryptedBlob,
} from './crypto.js';
import { AppError } from './errors.js';
import { writeDiag } from './output.js';

export interface ReauthMethodInfo {
  id: number;
  name: string;
  current: boolean;
  kind: 'password' | 'dynamic_code' | 'wechat' | 'unsupported';
}

export interface PendingReauthState {
  createdAt: number;
  principal?: string;
  service: string;
  reAuthType: string;
  /** Absent for school-approved interactive QR-only challenges. */
  isMultifactor?: string;
  reAuthUserId: string;
  pwdEncryptSalt?: string;
  availableMethods: ReauthMethodInfo[];
}

export interface PendingWechatState {
  createdAt: number;
  mode: 'login' | 'reauth';
  appid: string;
  redirectUri: string;
  state: string;
  uuid: string;
  lastCode?: string;
  skipTmpReauth?: boolean;
  reauthService?: string;
}

export interface CachedSemesterEntry {
  id: string;
  schoolYear: string;
  termName: string;
  label: string;
}

export interface CachedSemestersState {
  fetchedAt: number;
  items: CachedSemesterEntry[];
}

export interface PersistedSessionData {
  v: 1;
  principal?: string;
  bfp: string;
  updatedAt: number;
  cookies: StoredCookie[];
  savedPassword?: string;
  pendingReauth?: PendingReauthState;
  pendingWechat?: PendingWechatState;
  readySubsystems?: Record<string, number>;
  cachedSemesters?: CachedSemestersState;
}

export interface PowerSnapshot {
  ts: number;
  date: string; // YYYY-MM-DD (Asia/Shanghai)
  roomName: string;
  remainingEnergy: number;
  remainingMoney: number;
}

export interface PowerHistoryStore {
  v: 1;
  principal?: string;
  rooms: Record<string, PowerSnapshot[]>;
}

type ScheduleVersion = NonNullable<AcademicCacheStore['schedule']>;

// Preserve replaced tables inside the existing account's encrypted academic
// cache. Repeated refreshes and reordering of otherwise equal rows take no space.
export function scheduleVersions(before: AcademicCacheStore, next: AcademicCacheStore): ScheduleVersion[] {
  if (!next.principal || before.principal !== next.principal) return [];
  const key = (s: ScheduleVersion) => s.semesterLabel || s.semesterId;
  const rows = (cache: AcademicCacheStore) => [cache.schedule, ...(cache.schedules || [])]
    .filter((s): s is ScheduleVersion => !!s?.courses?.length);
  const updated = rows(next);
  const same = (a: ScheduleVersion, b: ScheduleVersion) =>
    key(a) === key(b) || ((!a.semesterLabel || !b.semesterLabel) && a.semesterId === b.semesterId);
  const signature = (s: ScheduleVersion) => JSON.stringify(s.courses.map(c => JSON.stringify([
    c.courseId, c.courseName, c.teacher, c.room, [...(c.weeks || [])].sort(),
    (c.slots || []).map(slot => [slot.dayOfWeek, slot.startSection, slot.endSection].join('/')).sort(),
  ])).sort());
  const result: ScheduleVersion[] = [];
  let bytes = 0;
  for (const item of [...rows(before), ...(before.scheduleHistory || [])].sort((a,b)=>b.syncedAt-a.syncedAt)) {
    const active = updated.find(t => same(t, item));
    if (!active || !item.courses?.length || !Number.isFinite(item.syncedAt)) continue;
    const history = result.filter(t => same(t, active));
    if (history.length >= 8 || history.some(t => t.syncedAt === item.syncedAt) ||
        signature(history.at(-1) || active) === signature(item)) continue;
    const version = {...item, semesterId:active.semesterId, semesterLabel:key(active)};
    const size = Buffer.byteLength(JSON.stringify(version));
    if (bytes + size > 512 * 1024) continue;
    result.push(version);
    bytes += size;
    if (result.length === 32) break;
  }
  return result;
}

export interface AcademicCacheStore {
  scheduleHistory?: ScheduleVersion[];
  academicSync?: { route: 'auto' | 'direct' | 'webvpn'; enabled: boolean; completedAt?: number; schoolWeb?: true };
  calendar?: import('../modules/life.js').CampusCalendarTerm[];
  schedules?: NonNullable<AcademicCacheStore['schedule']>[];
  papers?: NonNullable<AcademicCacheStore['exams']>[];
  v: 1;
  principal?: string;
  schedule?: {
    semesterId: string;
    semesterLabel?: string;
    syncedAt: number;
    imported?: boolean;
    courses: Array<{
      courseId: string;
      courseName: string;
      teacher: string;
      room: string;
      weeks: number[];
      weeksText: string;
      slots: Array<{ dayOfWeek: number; startSection: number; endSection: number }>;
    }>;
  };
  exams?: {
    semesterId: string;
    examType: string;
    syncedAt: number;
    imported?: boolean;
    exams: Array<{
      courseCode?: string;
      courseName: string;
      examType: number;
      examTypeName: string;
      date: string;
      timeRange: string;
      address: string;
      seat: string;
      status: string;
    }>;
  };
}

const MAX_POWER_HISTORY_DAYS = 365;
const LOCAL_KEY_FILE = 'local.key';
const SESSION_FILE = 'session.enc.json';
const POWER_HISTORY_FILE = 'power_history.json';
const ACADEMIC_CACHE_FILE = 'academic_cache.enc.json';

export function resolveConfigDir(overrideDir?: string): string {
  const chosen = overrideDir || process.env.UESTC_CLI_CONFIG_DIR;
  if (chosen && chosen.trim()) {
    return path.resolve(chosen.trim());
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'uestc-cli');
  }
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg && xdg.trim()) {
    return path.join(path.resolve(xdg.trim()), 'uestc-cli');
  }
  return path.join(os.homedir(), '.config', 'uestc-cli');
}

const DARWIN_SYSTEM_ROOT_SYMLINKS = new Set(['/tmp', '/var', '/etc']);

function assertNotSymlink(targetPath: string): void {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new AppError('security', `拒绝操作符号链接路径：${targetPath}`);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    // ENOENT 忽略
  }
}

function assertAncestorsNotSymlink(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  const parsed = path.parse(resolved);
  const parts = resolved.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let cur = parsed.root;
  for (const part of parts) {
    cur = path.join(cur, part);
    if (process.platform === 'darwin' && DARWIN_SYSTEM_ROOT_SYMLINKS.has(cur)) {
      continue;
    }
    assertNotSymlink(cur);
  }
}

function ensurePrivateDir(dir: string): void {
  assertAncestorsNotSymlink(dir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  assertAncestorsNotSymlink(dir);
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(dir, 0o700);
    } catch {
      // ignore if filesystem lacks POSIX chmod
    }
  }
}

function atomicWritePrivateFile(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  ensurePrivateDir(dir);
  assertNotSymlink(filePath);
  const tmpName = `${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  const fd = fs.openSync(tmpPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o600);
  try {
    try {
      fs.writeFileSync(fd, content, { encoding: 'utf8' });
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(tmpPath, 0o600);
      } catch {
        // ignore
      }
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

export class ConfigStore {
  readonly dir: string;
  private readonly keyOverride?: string;

  constructor(dir?: string, keyOverride?: string) {
    this.dir = resolveConfigDir(dir);
    if (keyOverride !== undefined) {
      this.keyOverride = keyOverride;
    }
  }

  get sessionFilePath(): string {
    return path.join(this.dir, SESSION_FILE);
  }

  get localKeyFilePath(): string {
    return path.join(this.dir, LOCAL_KEY_FILE);
  }

  get powerHistoryPath(): string {
    return path.join(this.dir, POWER_HISTORY_FILE);
  }

  get academicCachePath(): string {
    return path.join(this.dir, ACADEMIC_CACHE_FILE);
  }

  private readExistingLocalKey(keyPath: string): string {
    assertNotSymlink(keyPath);
    if (process.platform !== 'win32') {
      try {
        const mode = fs.statSync(keyPath).mode & 0o777;
        if ((mode & 0o077) !== 0) {
          fs.chmodSync(keyPath, 0o600);
        }
      } catch {
        // ignore
      }
    }
    const raw = fs.readFileSync(keyPath, 'utf8').trim();
    if (raw.length < 32) {
      throw new AppError('config', '本地密钥文件损坏或长度不足', {
        hint: '请删除配置目录中的 local.key 和 session.enc.json 后重新登录',
      });
    }
    return raw;
  }

  private resolveSecret(): string {
    const envKey = this.keyOverride ?? process.env.UESTC_CLI_KEY;
    if (envKey && envKey.length > 0) {
      return envKey;
    }
    ensurePrivateDir(this.dir);
    const keyPath = this.localKeyFilePath;
    if (fs.existsSync(keyPath)) {
      return this.readExistingLocalKey(keyPath);
    }
    const generated = crypto.randomBytes(32).toString('hex');
    try {
      // 使用 O_CREAT | O_EXCL 原子独占创建，避免多进程并发启动覆写已有 local.key
      const fd = fs.openSync(
        keyPath,
        fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
        0o600
      );
      try {
        fs.writeFileSync(fd, `${generated}\n`, { encoding: 'utf8' });
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      if (process.platform !== 'win32') {
        try {
          fs.chmodSync(keyPath, 0o600);
        } catch {
          // ignore
        }
      }
      return generated;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') {
        return this.readExistingLocalKey(keyPath);
      }
      throw err;
    }
  }

  loadSession(): PersistedSessionData {
    const filePath = this.sessionFilePath;
    if (!fs.existsSync(filePath)) {
      return {
        v: 1,
        bfp: generateBfp(),
        updatedAt: Date.now(),
        cookies: [],
      };
    }
    assertNotSymlink(filePath);
    let blob: EncryptedBlob;
    try {
      blob = JSON.parse(fs.readFileSync(filePath, 'utf8')) as EncryptedBlob;
    } catch (err) {
      throw new AppError('config', '本地会话文件不是有效的 JSON', {
        hint: '请删除损坏的 session.enc.json 后重新登录',
        cause: err,
      });
    }
    const secret = this.resolveSecret();
    const plaintext = decryptLocalBlob(blob, secret);
    try {
      const parsed = JSON.parse(plaintext) as PersistedSessionData;
      if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.cookies)) {
        throw new Error('invalid schema');
      }
      if (!parsed.bfp || !/^[0-9A-F]{32}$/.test(parsed.bfp)) {
        parsed.bfp = generateBfp();
      }
      return parsed;
    } catch (err) {
      throw new AppError('config', '解密后的会话数据结构无效', { cause: err });
    }
  }

  saveSession(data: PersistedSessionData): void {
    const secret = this.resolveSecret();
    const normalized: PersistedSessionData = {
      ...data,
      v: 1,
      bfp: /^[0-9A-F]{32}$/.test(data.bfp) ? data.bfp : generateBfp(),
      updatedAt: Date.now(),
    };
    const blob = encryptLocalBlob(JSON.stringify(normalized), secret);
    atomicWritePrivateFile(this.sessionFilePath, `${JSON.stringify(blob, null, 2)}\n`);
  }

  clearSession(keepDeviceFingerprint = true): void {
    if (!fs.existsSync(this.sessionFilePath)) return;
    if (!keepDeviceFingerprint) {
      assertNotSymlink(this.sessionFilePath);
      fs.unlinkSync(this.sessionFilePath);
      return;
    }
    try {
      const existing = this.loadSession();
      const bfpCookies = existing.cookies.filter((c) => isTrustedBfpCookie(c));
      this.saveSession({
        v: 1,
        bfp: existing.bfp,
        updatedAt: Date.now(),
        cookies: bfpCookies,
      });
    } catch {
      assertNotSymlink(this.sessionFilePath);
      fs.unlinkSync(this.sessionFilePath);
    }
  }

  loadPowerHistory(): PowerHistoryStore {
    const empty = (): PowerHistoryStore => ({
      v: 1,
      rooms: Object.create(null) as Record<string, PowerSnapshot[]>,
    });
    const filePath = this.powerHistoryPath;
    if (!fs.existsSync(filePath)) {
      return empty();
    }
    assertNotSymlink(filePath);
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as PowerHistoryStore;
      if (!parsed || parsed.v !== 1 || typeof parsed.rooms !== 'object' || parsed.rooms === null) {
        return empty();
      }
      const safeRooms = Object.create(null) as Record<string, PowerSnapshot[]>;
      for (const [k, v] of Object.entries(parsed.rooms)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (Array.isArray(v)) {
          safeRooms[k] = v;
        }
      }
      return {
        v: 1,
        ...(typeof parsed.principal === 'string' && parsed.principal.trim()
          ? { principal: parsed.principal.trim() }
          : {}),
        rooms: safeRooms,
      };
    } catch {
      return empty();
    }
  }

  appendPowerSnapshot(snapshot: PowerSnapshot, principal?: string): void {
    const roomKey = snapshot.roomName;
    if (!roomKey || roomKey === '__proto__' || roomKey === 'constructor' || roomKey === 'prototype') {
      throw new AppError('security', '拒绝写入非法房间名到电费历史存储');
    }
    const store = this.loadPowerHistory();
    const cleanPrincipal = principal?.trim();
    if (cleanPrincipal && store.principal && store.principal !== cleanPrincipal) {
      store.rooms = Object.create(null) as Record<string, PowerSnapshot[]>;
    }
    if (cleanPrincipal) {
      store.principal = cleanPrincipal;
    }
    const list = Object.hasOwn(store.rooms, roomKey) ? store.rooms[roomKey]! : [];
    list.push(snapshot);
    const cutoffMs = Date.now() - MAX_POWER_HISTORY_DAYS * 24 * 3600 * 1000;
    const pruned = list
      .filter((s) => s.ts >= cutoffMs)
      .sort((a, b) => a.ts - b.ts);
    store.rooms[roomKey] = pruned;
    atomicWritePrivateFile(this.powerHistoryPath, `${JSON.stringify(store, null, 2)}\n`);
  }

  restorePowerHistory(data: PowerHistoryStore): void {
    atomicWritePrivateFile(this.powerHistoryPath, JSON.stringify(data) + '\n');
  }

  clearPowerHistory(): void {
    const filePath = this.powerHistoryPath;
    if (!fs.existsSync(filePath)) return;
    assertNotSymlink(filePath);
    fs.unlinkSync(filePath);
  }

  loadAcademicCache(): AcademicCacheStore {
    const filePath = this.academicCachePath;
    if (!fs.existsSync(filePath)) {
      return { v: 1 };
    }
    assertNotSymlink(filePath);
    try {
      const blob = JSON.parse(fs.readFileSync(filePath, 'utf8')) as EncryptedBlob;
      const secret = this.resolveSecret();
      const plaintext = decryptLocalBlob(blob, secret);
      const parsed = JSON.parse(plaintext) as AcademicCacheStore;
      if (!parsed || parsed.v !== 1) return { v: 1 };
      const out: AcademicCacheStore = { v: 1 };
      if (typeof parsed.principal === 'string' && parsed.principal.trim()) {
        out.principal = parsed.principal.trim();
      }
      if (
        parsed.schedule &&
        typeof parsed.schedule === 'object' &&
        typeof parsed.schedule.semesterId === 'string' &&
        typeof parsed.schedule.syncedAt === 'number' &&
        Array.isArray(parsed.schedule.courses)
      ) {
        out.schedule = parsed.schedule;
      }
      if (
        parsed.exams &&
        typeof parsed.exams === 'object' &&
        typeof parsed.exams.semesterId === 'string' &&
        typeof parsed.exams.syncedAt === 'number' &&
        Array.isArray(parsed.exams.exams)
      ) {
        out.exams = parsed.exams;
      }
      const sync = parsed.academicSync;
      if (sync && ['auto', 'direct', 'webvpn'].includes(sync.route) && typeof sync.enabled === 'boolean') {
        out.academicSync = { route: sync.route, enabled: sync.enabled };
        if (sync.enabled && sync.schoolWeb === true && sync.route !== 'webvpn') out.academicSync.schoolWeb = true;
        if (typeof sync.completedAt === 'number' && sync.completedAt > 0 && sync.completedAt <= Date.now())
          out.academicSync.completedAt = sync.completedAt;
      }
      if (Array.isArray(parsed.calendar)) out.calendar = parsed.calendar.filter(t =>
        typeof t?.academicYear === 'string' && typeof t.semester === 'string' &&
        /^\d{4}-\d\d-\d\d$/.test(t.startDate) && Number.isSafeInteger(t.totalWeeks));
      if (Array.isArray(parsed.scheduleHistory)) out.scheduleHistory = parsed.scheduleHistory.filter(s =>
        typeof s?.semesterId === 'string' && typeof s.syncedAt === 'number' && Array.isArray(s.courses)).slice(0,32);
      if (Array.isArray(parsed.schedules)) out.schedules = parsed.schedules.filter(s =>
        typeof s?.semesterId === 'string' && typeof s.syncedAt === 'number' && Array.isArray(s.courses));
      if (Array.isArray(parsed.papers)) out.papers = parsed.papers.filter(e =>
        typeof e?.semesterId === 'string' && typeof e.syncedAt === 'number' && Array.isArray(e.exams));
      return out;
    } catch {
      writeDiag('本地教务离线缓存文件无法解密或已损坏，已忽略缓存（可重新运行 `uestc eams sync --webvpn` 重建）');
      return { v: 1 };
    }
  }

  saveAcademicCache(data: AcademicCacheStore): void {
    const secret = this.resolveSecret();
    const normalized: AcademicCacheStore = { ...data, v: 1 };
    const versions = scheduleVersions(this.loadAcademicCache(), normalized);
    if (versions.length) normalized.scheduleHistory = versions;
    else delete normalized.scheduleHistory;
    const blob = encryptLocalBlob(JSON.stringify(normalized), secret);
    atomicWritePrivateFile(this.academicCachePath, `${JSON.stringify(blob, null, 2)}\n`);
  }

  // One authenticated envelope per profile, principal and purpose. Never fall
  // back to a different key or overwrite unreadable backups.
  desktopRecord(principal: string, purpose: 'watch' | 'vault' | 'history' | 'assistant' | 'workspace' | 'courseLibrary' | 'courseVault', value?: unknown, deviceKey?: string) {
    if (!principal) throw new AppError('unauthenticated', '请先登录');
    const id = crypto.createHash('sha256').update(principal).digest('hex');
    const file = path.join(this.dir, purpose + '-' + id + '.enc.json');
    if (purpose === 'assistant') {
      if (!deviceKey) throw new AppError('config', '无法使用设备加密，请从桌面重新打开控制台');
      assertAncestorsNotSymlink(this.dir);
      assertNotSymlink(file);
      if (value === null) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
        return;
      }
    }
    const secret = deviceKey || this.resolveSecret();
    if (value === undefined) {
      if (!fs.existsSync(file)) return null;
      try {
        if (fs.statSync(file).size > 24 * 1024 * 1024) throw Error();
        const saved = JSON.parse(decryptLocalBlob(JSON.parse(fs.readFileSync(file, 'utf8')), secret));
        if (saved.id !== id || saved.purpose !== purpose) throw Error();
        return saved.value;
      } catch { throw new AppError('config', '无法打开本机加密记录，请检查当前设备和 Windows 用户'); }
    }
    const raw = JSON.stringify({ id, purpose, value });
    if (Buffer.byteLength(raw) > 16 * 1024 * 1024) throw new AppError('input', '记录过大，请先导出备份');
    ensurePrivateDir(this.dir);
    atomicWritePrivateFile(file, JSON.stringify(encryptLocalBlob(raw, secret)) + '\n');
  }

  localPlanner(action: string, name: string, passphrase: string, draft?: unknown): unknown {
    if (typeof name !== 'string' || !name.trim() || name.length > 80 ||
        typeof passphrase !== 'string' || passphrase.trim().length < 8 || passphrase.length > 512)
      throw new AppError('input', '请填写本地档案名和至少 8 位的独立口令');
    const id = crypto.createHash('sha256').update(name.trim().normalize('NFC')).digest('hex');
    const file = path.join(this.dir, 'local-plan-' + id + '.enc.json');
    const encode = (value: unknown) =>
      JSON.stringify(encryptLocalBlob(JSON.stringify({ id, draft: value }), passphrase));
    if (action === 'create') {
      ensurePrivateDir(this.dir);
      assertNotSymlink(file);
      try {
        fs.writeFileSync(file, encode(null), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      } catch {
        throw new AppError('input', '无法创建，请检查档案名是否已使用');
      }
      return null;
    }
    assertNotSymlink(file);
    let stored;
    try {
      const blob = JSON.parse(fs.readFileSync(file, 'utf8'));
      stored = JSON.parse(decryptLocalBlob(blob, passphrase));
      if (stored.id !== id) throw Error();
    } catch {
      throw new AppError('input', '档案名或口令不正确，或本地档案已损坏');
    }
    if (action === 'open') return stored.draft;
    if (action !== 'save' || draft === undefined) throw new AppError('input', '无效操作');
    atomicWritePrivateFile(file, encode(draft));
    return null;
  }

  private selectionPath(owner: string): string {
    if (!owner.trim()) throw new AppError('unauthenticated', '请先登录');
    return path.join(this.dir, 'selection-' + crypto.createHash('sha256').update(owner).digest('hex') + '.enc.json');
  }

  readSelection(owner: string): unknown {
    const file = this.selectionPath(owner);
    if (!fs.existsSync(file)) return null;
    assertNotSymlink(file);
    const value = JSON.parse(decryptLocalBlob(JSON.parse(fs.readFileSync(file, 'utf8')), this.resolveSecret()));
    if (value?.owner !== owner) throw new AppError('security', '方案归属不匹配');
    return value.draft;
  }

  writeSelection(owner: string, draft: unknown): void {
    const file = this.selectionPath(owner);
    if (draft === null) {
      if (fs.existsSync(file)) { assertNotSymlink(file); fs.unlinkSync(file); }
      return;
    }
    const blob = encryptLocalBlob(JSON.stringify({owner, draft}), this.resolveSecret());
    atomicWritePrivateFile(file, JSON.stringify(blob));
  }

  clearAcademicCache(): void {
    const filePath = this.academicCachePath;
    if (!fs.existsSync(filePath)) return;
    assertNotSymlink(filePath);
    fs.unlinkSync(filePath);
  }
}
