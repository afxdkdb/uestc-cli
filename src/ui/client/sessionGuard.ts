export { examDay, isActiveExam } from '../../modules/examData.js';
export type SessionHealth = 'active' | 'expired' | 'signed-out' | 'checking' | 'unknown';

export type HydrationModuleKey = 'card' | 'inbox' | 'power' | 'profile' | 'loans' | 'news';

const KNOWN_HEALTH = new Set<SessionHealth>(['active', 'expired', 'signed-out', 'checking', 'unknown']);

const AUTH_ONLY_MODULES = new Set<string>(['card', 'inbox', 'power', 'profile', 'loans']);

const AUTH_HYDRATION_MODULES: readonly HydrationModuleKey[] = [
  'card',
  'inbox',
  'power',
  'profile',
  'loans',
  'news',
];

const PUBLIC_HYDRATION_MODULES: readonly HydrationModuleKey[] = ['news'];

/**
 * 规范化后端返回的会话状态值，未知字符串统一收敛为 'unknown'。
 */
export function normalizeSessionHealth(raw: unknown): SessionHealth {
  if (typeof raw === 'string' && KNOWN_HEALTH.has(raw as SessionHealth)) {
    return raw as SessionHealth;
  }
  return 'unknown';
}

/**
 * 判断统一身份认证会话是否已明确处于过期或未登录状态。
 */
export function isSessionInactive(health: string | null | undefined): boolean {
  return health === 'expired' || health === 'signed-out';
}

/**
 * 判断给定模块是否属于需要登录态的校园服务模块。
 */
export function isAuthModule(key: string): boolean {
  return AUTH_ONLY_MODULES.has(key);
}

/**
 * 判断当前会话状态下是否允许触发需要认证的模块请求（涵盖自动与手动单模块刷新）。
 */
export function canAccessAuthModule(health: string | null | undefined): boolean {
  return !isSessionInactive(health);
}

/**
 * 渐进加载阶段按会话状态决定需要并发拉取的模块集合：
 * 会话已明确过期或未登录时，跳过需登录的实时模块，只拉取公开教务公告与新闻。
 */
export function selectHydrationModules(
  connected: boolean,
  health: string | null | undefined
): HydrationModuleKey[] {
  if (!connected || isSessionInactive(health)) {
    return [...PUBLIC_HYDRATION_MODULES];
  }
  return [...AUTH_HYDRATION_MODULES];
}

/**
 * 仅在会话未明确失效时尝试拉取融合门户校内通知；
 * 若会话已过期/未登录，则跳过门户通知，仅加载公开教务处公告。
 */
export function shouldFetchPortalNotices(health: string | null | undefined): boolean {
  return !isSessionInactive(health);
}
