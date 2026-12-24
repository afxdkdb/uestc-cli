import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../core/errors.js';
import type { ConfigStore } from '../core/config.js';
import { CLI_VERSION } from '../cli/help.js';

export function desktopChannel() {
  let key = '',
    action = '',
    seq = 0,
    issued = 0;
  const id = process.env.UESTC_DESKTOP_TAG || '';
  const tag = /^[a-f0-9]{8}$/.test(id) ? id : randomUUID().slice(0, 8);
  return {
    // Only the launcher's private stdin can supply a device key or a command.
    receive(line: string) {
      if (!key && /^device [0-9a-f]{64}$/.test(line)) key = line.slice(7);
      if (/^action (find|today|exams|privacy|lock|grade|inbox|schedule)$/.test(line)) {
        action = line.slice(7);
        seq++;
        issued = Date.now();
      }
    },
    poll() {
      return { action: action === 'lock' || Date.now() - issued < 15000 ? action : '', seq, tag };
    },
    about() {
      const build = process.env.UESTC_DESKTOP_BUILD || '';
      return {
        version: CLI_VERSION,
        build: /^[a-f0-9]{12}$/.test(build) ? build : '',
        installed: Number(process.env.UESTC_DESKTOP_INSTALLED) || 0,
        protected: !!key,
        profile: Number(process.env.UESTC_DESKTOP_PROFILE || 0) + 1,
        channel: process.env.UESTC_DESKTOP_BUNDLE === '1' ? 'Windows 独立版' : 'Windows 托盘版',
      };
    },
    assistantStorage(store: ConfigStore, principal: string) {
      // Never use the ordinary CLI key or include credentials in preference snapshots.
      const access = (value?: unknown) => {
        if (!key || !principal) throw new AppError('config', '设备加密不可用，请从桌面重新打开控制台');
        try {
          return store.desktopRecord(principal, 'assistant', value, key);
        } catch {
          throw new AppError('config', '无法访问本机加密密钥，请核对 Windows 用户和设备');
        }
      };
      return {
        load: () => access(),
        save: (record: { key: string; model: string; id: string }) => access(record),
        forget: () => access(null),
      };
    },
    vault(store: ConfigStore, principal: string, body: Buffer) {
      // Narrow the IPC surface to one account. Never send keys or paths to the browser.
      let req;
      try {
        req = JSON.parse(body.toString(), (k, v) => {
          if (['constructor', '__proto__', 'prototype'].includes(k)) throw Error();
          return v;
        });
      } catch {
        throw new AppError('input', '本机数据格式有误');
      }
      const owner = 'uestc-campus-v1-' + createHash('sha256').update(principal).digest('base64');
      if (!principal || !key || req?.owner !== owner)
        throw new AppError('security', '请核对本机加密服务和当前账号');
      type Snapshot = { at: number; prefs: Record<string, unknown> };
      const current: { rev: string; saved: Snapshot; history: Snapshot[] } | null = store.desktopRecord(
        principal,
        'vault',
        undefined,
        key
      );
      if (req.op === 'load') return current || { rev: '', history: [] };
      if (req.rev !== (current?.rev || ''))
        throw new AppError('input', '其他窗口已更新本机数据，请刷新后再编辑');
      if (
        !['save', 'copy'].includes(req.op) ||
        !req.prefs ||
        Array.isArray(req.prefs) ||
        typeof req.prefs !== 'object' ||
        Buffer.byteLength(JSON.stringify(req.prefs)) > 1400000
      )
        throw new AppError('input', '请检查本机数据大小');
      const saved = { at: Date.now(), prefs: req.prefs };
      const history = current?.history || [];
      const due = !history.length || saved.at - history[0]!.at >= 86400000;
      if (req.op === 'copy' || due) history.unshift(saved);
      const value = { saved, rev: randomUUID(), history: history.slice(0, 7) };
      store.desktopRecord(principal, 'vault', value, key);
      return { rev: value.rev, at: saved.at, history: value.history.map((h) => h.at) };
    },
  };
}
