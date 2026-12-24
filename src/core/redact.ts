// ANSI CSI / OSC escape sequence matcher
const ANSI_ESCAPE_RE = /\u001b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\))/g;
// C0 and C1 control characters (including CR/LF/TAB when sanitizing single-line logs)
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/g;
// Unsafe terminal control characters (preserves \n and \t for multiline text/QR rendering)
const UNSAFE_JSON_CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

const SECRET_FIELD = /^(?:password|secret|passphrase|passwd|pwd|cardPassword|savedPassword|mailPassword|wx_?code|dynamic_?code|otp(?:_?code)?|access_?token|refresh_?token|id_?token|session_?token|client_?secret|token|uestc_ui_token|authorization|proxy-authorization|cookie|set-cookie|x-uestc-attempt|x-selection-owner|CASTGC|JSESSIONID|iPlanetDirectoryPro|p_auth_token|wengine_vpn_ticketwebvpn_uestc_edu_cn)$/i;

export const isSecretField = (key: string) => SECRET_FIELD.test(key);

const SENSITIVE_KV_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bsk-[A-Za-z0-9_-]{12,}/gi, replacement: '<redacted>' },
  {
    pattern: /\b(uestc_ui_token|CASTGC|JSESSIONID|iPlanetDirectoryPro|p_auth_token|MULTIFACTOR_BROWSER_FINGERPRINT|wengine_vpn_ticketwebvpn_uestc_edu_cn|route|SESSION|MOD_AUTH_CAS)=([^;\s,&"']+)/gi,
    replacement: '$1=<redacted>',
  },
  {
    pattern: /([?&](?:ticket|state|code|uuid|sign|data|password|secret|passphrase|pwd|token|(?:access|refresh|session|id)_?token|client_?secret|wx_?code|dynamic_?code|otp(?:_?code)?|uestc_ui_token)=)([^&#\s"']+)/gi,
    replacement: '$1<redacted>',
  },
  {
    pattern: /(^|[\s;])((?:password|secret|passphrase|pwd|cardPassword|savedPassword|wx_?code|(?:access|refresh|id|session)_?token|token|client_?secret|dynamic_?code|otp(?:_?code)?)=)([^&#\s;"']+)/gi,
    replacement: '$1$2<redacted>',
  },
  {
    pattern: /("(?:password|secret|passphrase|pwd|cardPassword|savedPassword|wx_?code|(?:access|refresh|id|session)_?token|token|client_?secret|dynamic_?code|otp(?:_?code)?|uestc_ui_token|authorization|cookie|set-cookie|x-uestc-attempt|x-selection-owner|CASTGC|JSESSIONID|iPlanetDirectoryPro|p_auth_token|wengine_vpn_ticketwebvpn_uestc_edu_cn)"\s*:\s*")((?:\\.|[^"\\])*)(")/gi,
    replacement: '$1<redacted>$3',
  },
  {
    pattern: /\b(Bearer)\s+([A-Za-z0-9._~+/=-]{8,})/gi,
    replacement: '$1 <redacted>',
  },
  {
    pattern: /\b(Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Uestc-Attempt|X-Selection-Owner)\s*:\s*([^\r\n]+)/gi,
    replacement: '$1: <redacted>',
  },
  {
    pattern: /(ST-[A-Za-z0-9._-]{8,})/g,
    replacement: 'ST-<redacted>',
  },
];

export function sanitizeControlChars(raw: string): string {
  return raw.replace(ANSI_ESCAPE_RE, '').replace(CONTROL_CHARS_RE, ' ');
}

export function sanitizeTerminalControlsPreservingNewlines(raw: string): string {
  return raw.replace(ANSI_ESCAPE_RE, '').replace(UNSAFE_JSON_CONTROL_RE, '');
}

export function sanitizeExternalText(raw: string, maxLen = 500): string {
  const cleaned = sanitizeControlChars(raw).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen)}…`;
}

export function redactUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const hadSensitive =
      parsed.search.length > 0 ||
      parsed.hash.length > 0 ||
      parsed.username.length > 0 ||
      parsed.password.length > 0;
    const hostPort = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
    const base = `${parsed.protocol}//${hostPort}${parsed.pathname}`;
    return sanitizeControlChars(hadSensitive ? `${base}?<redacted>` : base);
  } catch {
    return '<invalid-url>';
  }
}

export function redactSecrets(text: string, extraSecrets?: readonly string[]): string {
  let out = text;
  if (extraSecrets && extraSecrets.length > 0) {
    for (const secret of extraSecrets) {
      if (!secret) continue;
      if (secret.length >= 2) {
        out = out.split(secret).join('<redacted>');
      }
      const variants = new Set<string>([
        encodeURIComponent(secret),
        new URLSearchParams({ k: secret }).toString().slice(2),
      ]);
      for (const variant of variants) {
        if (variant !== secret && variant.length >= 4) {
          out = out.split(variant).join('<redacted>');
        }
      }
    }
  }
  for (const { pattern, replacement } of SENSITIVE_KV_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function maskIdentifier(id: string): string {
  const clean = sanitizeExternalText(id, 64);
  if (clean.length <= 4) return '****';
  return `${clean.slice(0, 4)}${'*'.repeat(Math.max(2, clean.length - 6))}${clean.slice(-2)}`;
}
