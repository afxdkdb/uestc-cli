// Shared mobile entry. On iOS the bundle is read-only, so the native launcher
// supplies its private Application Support directory as the first argument.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigStore } from './dist/core/config.js';
import { UestcAuth } from './dist/auth/idas.js';
import { SubsystemManager } from './dist/auth/subsystem.js';
import { EamsService } from './dist/modules/eams.js';
import { GradService } from './dist/modules/grad.js';
import { CampusLifeService } from './dist/modules/life.js';
import { MoocService } from './dist/modules/mooc.js';
import { PowerService } from './dist/modules/power.js';
import { TodayService } from './dist/modules/today.js';
import { createMobileVault } from './dist/ui/mobileVault.js';
import { startUiServer } from './dist/ui/server.js';

const root = process.argv[2] || fileURLToPath(new URL('../', import.meta.url));
// Take the random wrapping secret once. It is never passed to the WebView.
const mobileVault = createMobileVault(root, process.env.CAMPUS_VAULT_SECRET);
delete process.env.CAMPUS_VAULT_SECRET;
const portFile = path.join(root, 'port');
const ready = path.join(root, 'ready');
function publish(message) {
  fs.writeFileSync(ready + '.tmp', message, { mode: 0o600 });
  fs.renameSync(ready + '.tmp', ready);
}

async function start() {
  const store = new ConfigStore(path.join(root, 'account'));
  const auth = new UestcAuth({ store });
  const sub = new SubsystemManager(auth);
  const life = new CampusLifeService(auth, sub);
  const power = new PowerService(auth, sub, store);
  const mooc = new MoocService(auth, sub);
  const deps = {
    auth, life, power, today: new TodayService(auth, power, life, mooc),
    eams: new EamsService(auth, sub), grad: new GradService(auth, sub),
    mooc,
  };
  // Reuse the origin for WebView preferences, never connect to an occupied port.
  const saved = fs.existsSync(portFile) ? Number(fs.readFileSync(portFile, 'utf8')) : 0;
  const port = Number.isInteger(saved) && saved >= 1024 && saved <= 65535 ? saved : 0;
  const mobile = process.argv[3] === 'harmony' ? { harmony: true } : process.argv[2] ? { ios: true } : { android: true };
  const server = await startUiServer(deps, { port, mobileVault, ...mobile }).catch((err) => {
    if (err.code !== 'EADDRINUSE' || !port) throw err;
    return startUiServer(deps, { port: 0, mobileVault, ...mobile });
  });
  // Redeem the one-time URL here. Never put it in browser history, intents or logs.
  const response = await fetch(server.launchUrl, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
  const cookie = response.headers.get('set-cookie');
  if (response.status !== 302 || !cookie) throw Error('bootstrap');
  fs.writeFileSync(portFile, String(server.port));
  publish(JSON.stringify({ base: server.baseUrl, cookie }));
}
start().catch(() => publish('{}'));
