import { createHash } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { gzipSync } from 'node:zlib';
import { clientParts } from './generated/clientRuntime.js';
import { gradeWidgets } from './gradeWidgets.js';
import { dashboardStyles } from './dashboard-styles.js';
import { deskStyle } from './deskStyle.js';
import { upgradesStyle } from './upgradesStyle.js';
import { chargerStyle } from './chargerStyle.js';
import { webStyle } from './webStyle.js';

// Only build-time constants belong here. HTML, snapshot data and API results stay no-store.
interface Asset {
  type: string;
  bytes: Buffer;
  gzip?: Buffer;
}
const assets = new Map<string, Asset>();
function register(name: string, body: string, ext = 'js'): string {
  const tag = createHash('sha256').update(body).digest('hex').slice(0, 20);
  const path = '/assets/ui/' + name + '.' + tag + '.' + ext;
  assets.set(path, { type: ext === 'css' ? 'text/css' : 'text/javascript', bytes: Buffer.from(body) });
  return path;
}
export const desktopCss = register('campus', dashboardStyles + deskStyle + upgradesStyle + chargerStyle + webStyle, 'css');
const sources = {
  degree: register('degree', clientParts.degree + '\n' + gradeWidgets + '\n__campus_degree.createGradeWidgets = createGradeWidgets;'),
  selection: register('selection', clientParts.selection),
  campusExtensions: register('campusExtensions', clientParts.campusExtensions),
  charger: register('charger', clientParts.charger),
  studyRoom: register('studyRoom', clientParts.studyRoom),
};

function acceptsGzip(value: string | undefined): boolean {
  return !!value?.split(',').some(entry => {
    const [encoding, quality] = entry.trim().split(/\s*;\s*q\s*=\s*/i);
    return encoding?.toLowerCase() === 'gzip' && (quality === undefined || Number(quality) > 0);
  });
}

// Serialize only the live shell here. The per-request CSP nonce is never cached.
export function sendWebPage(html: string, accepts: string | undefined, res: ServerResponse): void {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  if (!acceptsGzip(accepts)) {
    res.end(html);
    return;
  }
  res.setHeader('Content-Encoding', 'gzip');
  res.end(gzipSync(html, {level: 2}));
}

export function sendWebAsset(path: string, accepts: string | undefined, res: ServerResponse): boolean {
  const asset = assets.get(path);
  if (!asset) return false;
  const compressed = acceptsGzip(accepts);
  res.setHeader('Content-Type', asset.type + '; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  if (compressed) res.setHeader('Content-Encoding', 'gzip');
  res.end(compressed ? (asset.gzip ??= gzipSync(asset.bytes)) : asset.bytes);
  return true;
}

// Capture the nonce while the parser is still executing the authorized bootstrap.
// Failed loads may be retried. Page names and user input are never used as URLs.
export const desktopRuntime = clientParts.sessionGuard + '\nconst sources = ' + JSON.stringify(sources) + ';\n' + String.raw`
  const scriptNonce = document.currentScript.nonce;
  const modules = new Map();
  function feature(name) {
    if (!Object.hasOwn(sources, name)) return Promise.reject(Error('没有找到此功能'));
    if (!modules.has(name)) {
      const task = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const failed = () => reject(Error('组件未加载，请重试或刷新页面'));
        script.nonce = scriptNonce;
        script.src = sources[name];
        script.onload = () => {
          const loaded = window['__campus_' + name];
          if (loaded) resolve(loaded);
          else failed();
        };
        script.onerror = failed;
        document.head.append(script);
      });
      modules.set(name, task);
      task.catch(() => modules.delete(name));
    }
    return modules.get(name);
  }
  const startPlanner = $('openSelection');
  let loadingPlanner = false, selectionEpoch = 0;
  document.addEventListener('selection-reset', () => {
    selectionEpoch++;
    delete startPlanner.dataset.course;
  });
  startPlanner.onclick = async () => {
    if (loadingPlanner) return;
    loadingPlanner = true;
    const epoch = selectionEpoch;
    startPlanner.setAttribute('aria-busy', 'true');
    try {
      const module = await feature('selection');
      if (epoch !== selectionEpoch) return;
      module.initSelection(false, downloadFile);
      startPlanner.click();
    } catch (e) { showToast(e.message); }
    finally {
      startPlanner.removeAttribute('aria-busy');
      loadingPlanner = false;
    }
  };
  function pageFeatures(page) {
    const task = page === 'charger' ? feature('charger').then(m => m.initCharger()) :
      ['plan','grade','inbox','search'].includes(page) ? feature('campusExtensions').then(m => m.initCampusExtensions()) : null;
    task?.catch(e => showToast(e.message));
  }
`;
