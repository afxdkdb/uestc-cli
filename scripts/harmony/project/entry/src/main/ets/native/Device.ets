import { common } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { userAuth } from '@kit.UserAuthenticationKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { notificationManager } from '@kit.NotificationKit';
import { countAlarms, receiveAlarms, testNotification, askPermission } from './Alarms';
import { refreshCards, saveWidget } from './Cards';
import { DeviceRequest, editCalendar } from './Calendar';
import { Snapshot, store } from './LocalData';

export function authenticate(context: common.UIAbilityContext): Promise<boolean> {
  return new Promise<boolean>((resolve: (ok: boolean) => void) => {
    try {
      const request = userAuth.getUserAuthInstance({
        challenge: cryptoFramework.createRandom().generateRandomSync(32).data,
        authType: [userAuth.UserAuthType.FACE, userAuth.UserAuthType.FINGERPRINT, userAuth.UserAuthType.PIN],
        authTrustLevel: userAuth.AuthTrustLevel.ATL1
      }, { title: '验证身份以打开成电校园', uiContext: context });
      request.on('result', {
        onResult(result: userAuth.UserAuthResult): void {
          resolve(result.result === userAuth.UserAuthResultCode.SUCCESS);
          try { request.off('result'); } catch {}
        }
      });
      request.start();
    } catch {
      resolve(false);
    }
  });
}

export async function protect(context: common.UIAbilityContext, protect: boolean): Promise<void> {
  const main = await window.getLastWindow(context);
  await main.setWindowPrivacyMode(protect);
}

async function action(context: common.UIAbilityContext, request: DeviceRequest): Promise<string> {
  const db = store(context);
  if (request.op === 'status') {
    const lock = db.getSync('lock', false) === true ? '1' : '0';
    const capture = db.getSync('capture', false) === true ? '1' : '0';
    const notify = await notificationManager.isNotificationEnabled();
    const count = notify ? await countAlarms().catch(() => 0) : 0;
    return lock + capture + (notify ? '/1/' : '/0/') + count.toString();
  }
  if (request.op === 'test') return String(await testNotification());
  if (request.op === 'lock' || request.op === 'capture') {
    if (typeof request.enabled !== 'boolean') return 'false';
    if (request.op === 'lock' && !await authenticate(context)) return 'false';
    if (request.op === 'capture') await protect(context, request.enabled);
    db.putSync(request.op, request.enabled);
    db.flushSync();
    return 'true';
  }
  if (request.op === 'calendar' || request.op === 'clear') return String(await editCalendar(context, request));
  return 'false';
}

export async function handleNative(context: common.UIAbilityContext, message: string): Promise<string> {
  if (message.length > 196608) return 'failed';
  if (message === 'permission') {
    try {
      return await askPermission(context) ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  if (message.startsWith('device:')) {
    const data = JSON.parse(message.slice(7)) as DeviceRequest;
    if (!Number.isSafeInteger(data.id) || data.id < 1) return 'failed';
    const result = await action(context, data).catch(() => 'false');
    return 'device:' + data.id + ':' + result;
  }
  const data = JSON.parse(message) as Snapshot;
  if (typeof data.widget !== 'boolean' || !Array.isArray(data.events) || data.events.length > 110 ||
    !Array.isArray(data.alarms) || data.alarms.length > 60 ||
    (data.reserve !== undefined && (!Array.isArray(data.reserve) || data.reserve.length > 360))) return 'failed';
  saveWidget(context, data);
  const cards = await refreshCards(context).then(() => true).catch(() => false);
  const alarms = await receiveAlarms(context, data).then(() => true).catch(() => false);
  return !cards ? 'cards-failed' : !alarms ? 'timers-failed' : 'saved';
}
