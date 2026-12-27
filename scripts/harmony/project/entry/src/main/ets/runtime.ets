import { common } from '@kit.AbilityKit';
import { asset } from '@kit.AssetStoreKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { util } from '@kit.ArkTS';
import { fileIo as fs } from '@kit.CoreFileKit';
import { BusinessError } from '@kit.BasicServicesKit';
import campus from 'libcampus.so';

export interface LocalPage {
  base: string;
  cookie: string;
}

// A missing Asset Store disables persistent assistant keys. Never fall back to a file.
async function wrappingKey(): Promise<string> {
  if (!canIUse('SystemCapability.Security.Asset')) return '';
  const alias = new util.TextEncoder().encodeInto('uestc-campus-vault-v1');
  const query: asset.AssetMap = new Map();
  query.set(asset.Tag.ALIAS, alias);
  query.set(asset.Tag.RETURN_TYPE, asset.ReturnType.ALL);
  let bytes: Uint8Array;
  try {
    const rows = await asset.query(query);
    if (!rows.length) return '';
    bytes = rows[0].get(asset.Tag.SECRET) as Uint8Array;
  } catch (error) {
    if ((error as BusinessError).code !== asset.ErrorCode.NOT_FOUND) return '';
    try {
      if (canIUse('SystemCapability.Security.CryptoFramework.Rand')) {
        bytes = (await cryptoFramework.createRandom().generateRandom(32)).data;
      } else {
        return '';
      }
      const record: asset.AssetMap = new Map();
      record.set(asset.Tag.ALIAS, alias);
      record.set(asset.Tag.SECRET, bytes);
      record.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_UNLOCKED);
      await asset.add(record);
    } catch {
      return '';
    }
  }
  return bytes.length === 32 ? new util.Base64Helper().encodeToStringSync(bytes) : '';
}

async function install(context: common.UIAbilityContext, root: string): Promise<void> {
  try {
    const dir = root + '/runtime';
    if (!fs.accessSync(dir + '/assets')) fs.mkdirSync(dir + '/assets', true);
    // Only resources signed into this HAP can supply executable code.
    for (const name of ['assets/uestc-light.png', 'assets/uestc-dark.png', 'package.json', 'main.mjs']) {
      const bytes = await context.resourceManager.getRawFileContent('runtime/' + name);
      const target = dir + '/' + name;
      const stream = fs.openSync(target + '.tmp', fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
      try {
        if (fs.writeSync(stream.fd, bytes.buffer, { length: bytes.byteLength }) !== bytes.byteLength) {
          throw new Error('Incomplete runtime');
        }
      } finally {
        fs.closeSync(stream);
      }
      fs.renameSync(target + '.tmp', target);
    }
  } catch {
    throw new Error('Unable to prepare campus files');
  }
}

let current: Promise<LocalPage> | undefined;

async function boot(context: common.UIAbilityContext): Promise<LocalPage> {
  const root = context.filesDir + '/campus';
  await install(context, root);
  const key = await wrappingKey().catch((): string => '');
  if (!campus.start(root, key)) throw new Error('Engine unavailable');
  const ready = root + '/ready';
  for (let n = 0; n < 300; ++n) {
    try {
      if (fs.accessSync(ready)) {
        const page = JSON.parse(fs.readTextSync(ready)) as LocalPage;
        if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(page.base) ||
          Number(page.base.split(':')[2]) > 65535 ||
          !/^uestc_ui_token=[a-f0-9]{48}; HttpOnly; SameSite=Strict; Path=\/$/.test(page.cookie)) {
          throw new Error('Invalid local page');
        }
        return page;
      }
    } catch {
      throw new Error('Cannot read engine readiness');
    }
    await new Promise<void>((resolve) => { setTimeout(resolve, 100); });
  }
  throw new Error('Local service timed out');
}

export function localPage(context: common.UIAbilityContext): Promise<LocalPage> {
  if (!current) {
    current = boot(context).catch((): LocalPage => {
      current = undefined;
      throw new Error('Local startup failed');
    });
  }
  return current;
}
