import { join } from 'node:path';
import { ConfigStore } from '../core/config.js';
import { AppError } from '../core/errors.js';
import type { SavedAssistant } from './assistant.js';

// Only the in-process mobile server has the OS-protected wrapping secret.
// Reuse the existing authenticated encrypted file format in a separate,
// non-exported directory. No enabled flag means no credential persistence.
export function createMobileVault(root: string, secret: string | undefined) {
  const files = new ConfigStore(join(root, 'mobile-vault'));
  const available = !!secret && /^[a-zA-Z0-9+/]{43}=$/.test(secret);
  const valid = (owner: string) => /^uestc-campus-v1-[A-Za-z0-9+/]{43}=$/.test(owner);
  type Entry = { enabled: true; record: SavedAssistant | null };
  const access = (owner: string, value?: Entry | null): Entry | null => {
    if (!available || !valid(owner)) throw new AppError('config', '设备加密不可用，请检查系统设置');
    try {
      return files.desktopRecord(owner, 'assistant', value, secret) ?? null;
    } catch {
      throw new AppError('config', '本机加密记录不可用，请确认设备已解锁');
    }
  };
  return {
    preference(owner: string, body: Buffer) {
      let req;
      try { req = JSON.parse(body.toString()); } catch { throw new AppError('input', '无效的保存设置'); }
      if (!valid(owner) || owner !== req?.owner) throw new AppError('security', '请核对当前校园账号');
      if (!['enable','disable','status'].includes(req.op)) throw new AppError('input', '无效的保存设置');
      if (!available && req.op === 'status') return { available, enabled: false };
      if (req.op === 'disable') {
        access(owner, null);
        return { available, enabled: false };
      }
      const enabled = access(owner)?.enabled === true;
      if (req.op === 'enable' && !enabled) access(owner, { enabled:true, record:null });
      return { available, enabled:enabled || req.op === 'enable' };
    },
    storage(owner: string) {
      if (!available || !valid(owner) || !access(owner)?.enabled) return undefined;
      function save(record: SavedAssistant | null) {
        // An earlier exchange cannot re-enable storage after the user disables it.
        if (!access(owner)?.enabled) throw new AppError('config', '已关闭本机保存');
        access(owner, { enabled:true, record });
      }
      return { load: () => access(owner)?.record ?? null, save, forget: () => save(null) };
    },
  };
}
