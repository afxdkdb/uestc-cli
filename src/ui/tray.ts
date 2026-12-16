import { AppError } from '../core/errors.js';

export type TraySink = (payload: object) => void;
const validClock = (s: unknown) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// Only accept display data. Never pass through an arbitrary line or URL to the launcher.
export function trayPayload(body: Buffer, owner: string) {
  let data;
  const invalid = new AppError('input', '无效的托盘配置');
  try {
    data = JSON.parse(body.toString());
  } catch {
    throw invalid;
  }
  if (
    !owner ||
    data?.owner !== owner ||
    typeof data.balance !== 'string' ||
    !/^(\-?\d{1,8}\.\d\d)?$/.test(data.balance) ||
    !Array.isArray(data.quiet) ||
    data.quiet.length !== 2 ||
    !data.quiet.every(validClock) ||
    !Array.isArray(data.events) ||
    data.events.length > 72
  )
    throw invalid;
  const events = data.events.map((r: unknown) => {
    if (
      !Array.isArray(r) ||
      (r.length !== 4 && r.length !== 6) ||
      (r.length === 6 &&
        (typeof r[4] !== 'string' ||
          !/^[A-Za-z0-9+/]{16}$/.test(r[4]) ||
          !Number.isSafeInteger(r[5]) ||
          r[5] < r[1] ||
          r[5] > r[1] + 86400000)) ||
      !['上课', '考试', '日程', '班车'].includes(r[0]) ||
      !Number.isSafeInteger(r[1]) ||
      r[1] < 0 ||
      r[1] > 4102444800000 ||
      typeof r[2] !== 'string' ||
      r[2].length > 60 ||
      !Number.isInteger(r[3]) ||
      r[3] < 0 ||
      r[3] > 10080
    )
      throw invalid;
    return [r[0], r[1], r[2].replace(/[\x00-\x1f&]/g, ' '), r[3], ...r.slice(4)];
  });
  const health = ['active', 'expired', 'signed-out', 'unknown'].includes(data.health) ? data.health : undefined;
  return {
    owner,
    persist: data.persist === true && health === 'active',
    details: data.details === true,
    events,
    quiet: data.quiet,
    balance: data.balance,
    ...(health ? { health } : {}),
  };
}
