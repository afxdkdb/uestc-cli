import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const LAUNCH_MS = 120_000;
const IDLE_MS = 2 * 60 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;
const MAX_SESSIONS = 8;
const COOKIE = 'uestc_ui_token';

function digest(token: string) {
  return createHash('sha256').update(token).digest();
}

// Reject ambiguous credentials. Keep the wire format used by both native launchers.
export function readSessionToken(raw?: string): string | undefined {
  let token: string | undefined;
  for (const field of raw?.split(';') ?? []) {
    const pair = field.trim();
    if (!pair.startsWith(COOKIE + '=')) continue;
    const value = pair.slice(COOKIE.length + 1);
    if (token || !/^[0-9a-f]{48}$/.test(value)) return undefined;
    token = value;
  }
  return token;
}

export function localSessions(native = false, now: () => number = Date.now) {
  // The registry needs only digests, never the original bearer credentials.
  const clients = new Map<string, { issued: number; seen: number }>();
  let link: { hash: Buffer; expires: number } | undefined;

  function issueLink() {
    const token = randomBytes(24).toString('hex');
    link = { hash: digest(token), expires: now() + LAUNCH_MS };
    return token;
  }

  function issueCookie() {
    const token = randomBytes(24).toString('hex');
    const issued = now();
    if (clients.size >= MAX_SESSIONS) clients.delete(clients.keys().next().value!);
    clients.set(digest(token).toString('hex'), { issued, seen: issued });
    return COOKIE + '=' + token + '; HttpOnly; SameSite=Strict; Path=/';
  }

  function authenticate(token: string | undefined, touch = true) {
    if (!token) return;
    const key = digest(token).toString('hex');
    const record = clients.get(key);
    if (!record) return;
    const time = now();
    // The native WebView has no link launcher. Its private server dies with the app.
    if (!native && (time - record.seen >= IDLE_MS || time - record.issued >= MAX_AGE_MS || time < record.seen)) {
      clients.delete(key);
      return;
    }
    if (touch) record.seen = time;
    return key;
  }

  function exchange(tokens: string[], current?: string) {
    const token = tokens[0];
    if (!link || tokens.length !== 1 || !token || !/^[0-9a-f]{48}$/.test(token) ||
        now() >= link.expires || !timingSafeEqual(digest(token), link.hash)) return;
    link = undefined;
    if (current) clients.delete(current);
    return issueCookie();
  }

  function clear() {
    link = undefined;
    clients.clear();
  }

  function rotate() {
    clear();
    return issueCookie();
  }

  return { issueLink, authenticate, exchange, rotate, clear };
}
