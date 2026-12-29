const CAMPUS_LABELS = { qsh: '清水河校区', sh: '沙河校区' } as const;
type Campus = keyof typeof CAMPUS_LABELS;

interface ChargerStationItem {
  stationId: number;
  stationName: string;
  stationNo: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  freeNum: number;
  totalSlots: number;
  distance: number | null;
  inCampus: boolean;
}

interface ChargerStationsPayload {
  campus: Campus;
  updatedAt: string;
  center: { latitude: number; longitude: number };
  summary: {
    stationCount: number;
    freeStations: number;
    fullStations: number;
    totalFreeOutlets: number;
    totalSlots: number;
    locatedStations: number;
  };
  stations: ChargerStationItem[];
}

interface ChargerOutletItem {
  stationId: number;
  serial: number;
  outletNo: string;
  status: 1 | 2 | 3;
  powerW: number | null;
  fee: number | null;
  usedMin: number | null;
}

interface ChargerOutletsPayload {
  stationId: number;
  updatedAt: string;
  counts: {
    free: number;
    busy: number;
    broken: number;
    total: number;
  };
  outlets: ChargerOutletItem[];
}

interface TrackedPoint {
  timeMs: number;
  powerW: number;
  fee: number | null;
  usedMin: number | null;
}

interface TrackedOutlet {
  stationId: number;
  stationName: string;
  outletNo: string;
  serial: number;
  points: TrackedPoint[];
  done: boolean;
  abnormal: boolean;
  stale: boolean;
  lastPowerW: number | null;
  lastFee: number | null;
  lastUsedMin: number | null;
}

type ViewMode = 'map' | 'list';
type StationFilter = 'all' | 'free' | 'full';
type StationSort = 'free' | 'distance' | 'name' | 'watch' | 'smart';
type OutletSort = 'serial' | 'power' | 'fee' | 'duration';

interface StationGroup {
  key: string;
  lat: number;
  lng: number;
  items: ChargerStationItem[];
  freeSum: number;
}

const REFRESH_INTERVAL_MS = 1_000;
const TILE_SIZE = 256;
const MIN_ZOOM = 14;
const MAX_ZOOM = 18;
const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
  }
  return node;
}

const CHG_ICON_PATHS = {
  chevronRight: 'm9 6 6 6-6 6',
  chevronLeft: 'm15 6-6 6 6 6',
  refresh: 'M20 5v5h-5M4 19v-5h5M4 9a8.4 8.4 0 0 1 16 1M20 15a8.4 8.4 0 0 1-16-1',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  list: 'M4 6h.1M8 6h12M4 12h.1M8 12h12M4 18h.1M8 18h12',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
  plug: 'M9 3v5m6-5v5M5 8h14M6.5 8v3a5.5 5.5 0 0 0 11 0V8M12 17v4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  focus: 'M3 9V6a3 3 0 0 1 3-3h3m6 0h3a3 3 0 0 1 3 3v3m0 6v3a3 3 0 0 1-3 3h-3m-6 0H6a3 3 0 0 1-3-3v-3M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-7z',
  station: 'M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10ZM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  full: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM8.5 8.5l7 7M15.5 8.5l-7 7',
  check: 'M5 13l4 4L19 7',
  alert: 'M12 8v5m0 3.5h.01M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z',
  moon: 'M20.8 14.5A9.5 9.5 0 0 1 9.5 3.2a9.3 9.3 0 1 0 11.3 11.3Z',
} as const;

function chgIcon(name: keyof typeof CHG_ICON_PATHS, size = 18): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    class: 'ic',
  });
  svg.append(svgEl('path', { d: CHG_ICON_PATHS[name] }));
  return svg;
}

function fmtMin(m: number | null): string {
  if (m === null || !Number.isFinite(m)) return '-';
  if (m < 60) return `${m}分`;
  const h = Math.floor(m / 60);
  const mn = m % 60;
  return mn ? `${h}h${String(mn).padStart(2, '0')}m` : `${h}h`;
}

function fmtDistance(d: number | null): string {
  if (d === null || !Number.isFinite(d)) return '校内';
  return d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${Math.round(d)} m`;
}

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

function calcBaselinePower(pts: readonly TrackedPoint[]): number {
  const powers = pts.map((p) => p.powerW).filter((w) => w >= 30);
  if (!powers.length) return 150;
  const sorted = [...powers].sort((a, b) => a - b);
  const idx = Math.floor(sorted.length * 0.7);
  return sorted[Math.min(idx, sorted.length - 1)] ?? 150;
}

function detectAbnormalEnd(pts: readonly TrackedPoint[]): boolean {
  if (pts.length < 3) return false;
  const baseline = calcBaselinePower(pts);
  const last = pts[pts.length - 1];
  if (!last) return false;
  return last.powerW > Math.max(50, baseline * 0.45);
}

function buildPowerChart(points: readonly TrackedPoint[], baseline: number): SVGSVGElement {
  const W = 480;
  const H = 116;
  const P = 10;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  const xs = points.map((p) => p.timeMs);
  const ys = points.map((p) => p.powerW);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMax = Math.max(...ys, baseline, 60) * 1.15;
  const mapX = (t: number) => P + (xMax === xMin ? (W - 2 * P) / 2 : ((t - xMin) / (xMax - xMin)) * (W - 2 * P));
  const mapY = (v: number) => H - P - (v / yMax) * (H - 2 * P);

  const defs = svgEl('defs');
  const grad = svgEl('linearGradient', { id: 'chgPowGrad', x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.append(
    svgEl('stop', { offset: '0', 'stop-color': '#0a84ff', 'stop-opacity': '0.38' }),
    svgEl('stop', { offset: '1', 'stop-color': '#0a84ff', 'stop-opacity': '0' })
  );
  defs.append(grad);
  svg.append(defs);

  const baseY = mapY(baseline);
  svg.append(
    svgEl('line', {
      x1: P,
      y1: baseY.toFixed(1),
      x2: W - P,
      y2: baseY.toFixed(1),
      stroke: 'rgba(255,214,10,0.45)',
      'stroke-width': '1',
      'stroke-dasharray': '4 4',
    })
  );

  let lineD = '';
  let areaD = '';
  points.forEach((pt, idx) => {
    const px = mapX(pt.timeMs).toFixed(1);
    const py = mapY(pt.powerW).toFixed(1);
    lineD += (idx === 0 ? 'M' : 'L') + px + ' ' + py + ' ';
    areaD += (idx === 0 ? 'M' : 'L') + px + ' ' + py + ' ';
  });
  const firstX = mapX(xs[0] ?? 0).toFixed(1);
  const lastX = mapX(xs[xs.length - 1] ?? 0).toFixed(1);
  areaD += `L${lastX} ${H - P} L${firstX} ${H - P} Z`;

  svg.append(
    svgEl('path', { d: areaD, fill: 'url(#chgPowGrad)' }),
    svgEl('path', {
      d: lineD,
      fill: 'none',
      stroke: '#0a84ff',
      'stroke-width': '2.2',
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

export function initCharger(): void {
  const root = document.getElementById('view-charger');
  if (!root || root.dataset.chargerInit === '1') return;
  root.dataset.chargerInit = '1';

  const apiGet = async <T,>(path: string): Promise<T> => {
    const win = window as unknown as { __uestcApi?: (p: string) => Promise<T> };
    if (typeof win.__uestcApi === 'function') {
      return win.__uestcApi(path);
    }
    const resp = await fetch(path, { credentials: 'same-origin' });
    const j = (await resp.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
    if (!resp.ok || !j.ok || j.data === undefined) {
      throw new Error(j.error?.message || `HTTP ${resp.status}`);
    }
    return j.data;
  };

  const demo = root.dataset.demo === 'true';
  // Keep the existing campus key. A demo must not change the real dashboard's preferences.
  const campusKey = demo ? 'charger-campus-demo' : 'charger-campus';
  const refreshKey = demo ? 'charger-auto-refresh-demo' : 'charger-auto-refresh';
  function readSetting(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function remember(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* WebViews may only support in-memory choices. */ }
  }
  let campus: Campus = readSetting(campusKey) === 'sh' ? 'sh' : 'qsh';
  let autoRefresh = readSetting(refreshKey) !== 'false';
  // Public campus totals and opt-in station samples. No extra requests or saved coordinates.
  const lastSample = new Map<Campus,number>();
  function recordAvailability(data: ChargerStationsPayload) {
    const now = Date.now();
    const bucket = Math.floor(now/900000) * 900000;
    if (lastSample.get(data.campus) === bucket || !data.stations.length) return;
    const free = data.summary?.totalFreeOutlets, total = data.summary?.totalSlots;
    if (![free,total].every(Number.isSafeInteger) || total <= 0 || free < 0 || free > total) return;
    const updated = Date.parse(data.updatedAt);
    if (!Number.isFinite(updated) || Math.abs(updated-now)>900000) return;
    lastSample.set(data.campus,bucket);
    const key = 'charger-history-v1-' + data.campus + (demo ? '-demo' : '');
    let raw: unknown = [];
    try { raw = JSON.parse(readSetting(key) || '[]'); } catch { /* Replace corrupt aggregate history. */ }
    const points = Array.isArray(raw) ? raw.filter(p => Array.isArray(p) && p.length===3 &&
      p.every(Number.isSafeInteger) && p[0] > now-30*86400000 && p[0] < bucket) : [];
    points.push([bucket,free,total]);
    remember(key, JSON.stringify(points.slice(-2880)));
    trackWatched(data,bucket);
    updateForecast();
  }


  // Independent, device-local preferences for public stations in each campus.
  function readWatched(){
    try {
      const values:unknown=JSON.parse(readSetting(campusKey+'-watch-'+campus)||'[]');
      return new Set<number>(Array.isArray(values)?values.filter(Number.isSafeInteger):[]);
    }catch{return new Set<number>();}
  }
  let watching=readWatched();
  // A manually chosen landmark lasts only until the user leaves this campus.
  // Keep coarse availability for followed stations only. Never store coordinates.
  let origin:ChargerStationItem|undefined;
  type Sight=[number,number,number];
  const watchKey=()=>campusKey+'-estimates-'+campus+(demo?'-demo':'');
  function sightings():Sight[]{
    try{
      const old:unknown=JSON.parse(readSetting(watchKey())||'[]');
      return Array.isArray(old)?old.filter(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isSafeInteger)&&
        v[0]>Date.now()-30*86400000&&v[0]<=Date.now()&&watching.has(v[1])&&v[2]>=0).slice(-12000):[];
    }catch{return [];}
  }
  let past=sightings();
  function trackWatched(data:ChargerStationsPayload,bucket:number){
    if(!watching.size||document.documentElement.classList.contains('private'))return;
    const current:Sight[]=[];
    for(const s of data.stations)if(watching.has(s.stationId)&&Number.isSafeInteger(s.freeNum)&&s.freeNum>=0&&s.freeNum<=s.totalSlots&&s.totalSlots>0)
      current.push([bucket,s.stationId,s.freeNum]);
    past=past.filter(p=>p[0]<bucket&&p[0]>bucket-30*86400000&&watching.has(p[1])).concat(current).slice(-12000);
    remember(watchKey(),JSON.stringify(past));
  }
  function travelDistance(s:ChargerStationItem){
    if(!origin)return s.distance;
    if(s.latitude===null||s.longitude===null||origin.latitude===null||origin.longitude===null)return null;
    return Math.round(Math.hypot((s.latitude-origin.latitude)*111195,
      (s.longitude-origin.longitude)*111195*Math.cos(origin.latitude*Math.PI/180)));
  }
  function arrival(s:ChargerStationItem){
    const distance=travelDistance(s);
    if(distance===null||!Number.isFinite(distance)||distance<0)return '';
    const walk=Math.ceil(distance/75);
    const now=Date.now(), eta=new Date(now+walk*60000+28800000);
    const weekend=(d:Date)=>[0,6].includes(d.getUTCDay());
    const msg='直线距离折算约 '+walk+' 分钟 · '+eta.toISOString().slice(11,16)+' 到达';
    if(!watching.has(s.stationId))return msg;
    const samples=past.filter(([time,id])=>{
      if(s.stationId!==id||time<now-30*86400000||time>=now-900000)return false;
      const local=new Date(time+28800000);
      return local.getUTCHours()===eta.getUTCHours()&&weekend(local)===weekend(eta);
    });
    const days=new Set(samples.map(p=>Math.floor((p[0]+28800000)/86400000)));
    return msg+(days.size<3?' · 同时段样本不足 3 天':
      ' · 同类日此时段有空位 '+samples.filter(p=>p[2]>0).length+'/'+samples.length+' 次，仅供参考');
  }
  const forecast=el('div','chg-forecast');
  const watchAlert=el('div','chg-watch-alert');
  watchAlert.setAttribute('role','status');
  watchAlert.hidden=true;
  function updateWatch(incoming:ChargerStationItem[]){
    if(document.documentElement.classList.contains('private')||!visible()) {watchAlert.hidden=true;return;}
    const free=incoming.filter(s=>watching.has(s.stationId)&&s.freeNum>0);
    const opened=free.filter(s=>stations.some(old=>old.stationId===s.stationId&&old.freeNum===0));
    if(!opened.length){
      if(!free.some(s=>s.stationId===Number(watchAlert.dataset.id)))watchAlert.hidden=true;
      return;
    }
    const first=opened[0]!;
    const link=el('button','chg-mini-btn','查看');
    link.type='button';link.onclick=()=>void openStationDetail(first);
    const close=el('button','chg-mini-btn','收起');
    close.type='button';close.onclick=()=>{watchAlert.hidden=true;};
    watchAlert.replaceChildren(first.stationName+(opened.length>1?' 等 '+opened.length+' 站':'')+' 有插座空出',link,close);
    watchAlert.dataset.id=String(first.stationId);
    watchAlert.hidden=false;
  }
  function updateForecast(){
    const key='charger-history-v1-'+campus+(demo?'-demo':'');
    const samples=new Map<number,number[]>();
    try{
      const rows:unknown=JSON.parse(readSetting(key)||'[]');
      if(Array.isArray(rows))for(const row of rows){
        if(!Array.isArray(row)||!row.every(Number.isSafeInteger)||row.length!==3||row[2]<=0||row[1]<0||row[1]>row[2]||
            row[0]<Date.now()-30*86400000||row[0]>Date.now())continue;
        const h=new Date(row[0]+28800000).getUTCHours();
        const v=samples.get(h)||[];
        v.push(row[1]/row[2]);
        samples.set(h,v);
      }
    }catch{/* No usable samples yet. */}
    const points=[...samples].filter(([,v])=>v.length>=3).map(([h,v])=>
      ({h,n:v.length,p:v.reduce((x,y)=>x+y,0)/v.length})).sort((a,b)=>b.p-a.p);
    const hint=(r:typeof points[number])=>r.h+' 时约 '+Math.round(r.p*100)+'%（'+r.n+' 次）';
    forecast.textContent=(points.length>=2?'近 30 天已采样时段空闲率 · 较高 '+hint(points[0]!)+' · 较低 '+hint(points[points.length-1]!)+'，仅供错峰参考。':
      '每 15 分钟在本机取样，至少两个时段各有 3 次记录后可比较空闲率。')+' 关注后，本站从满位变为空闲时将在此页提醒。';
  }
  let failures=0;
  let batteryLow=false;
  const network=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
  type PowerState=EventTarget & {level:number;charging:boolean};
  void (navigator as Navigator & {getBattery?:()=>Promise<PowerState>}).getBattery?.().then(b=>{
    const refresh=()=>{batteryLow=!b.charging&&b.level<.2;syncPolling();};
    b.addEventListener('levelchange',refresh);b.addEventListener('chargingchange',refresh);refresh();
  }).catch(()=>{});

  let campusVersion = 0;
  const campusName = () => CAMPUS_LABELS[campus];
  const source = demo ? '演示模式 · 模拟数据' : '闪开来电';
  let loadedOnce = false;
  let loading = false;
  let mode: ViewMode = 'map';
  let stationFilter: StationFilter = 'all';
  let stationSort: StationSort = 'free';
  let outletSort: OutletSort = 'serial';
  let searchQuery = '';
  let darkTilesManual: boolean | null = null;
  const isGlobalDark = () => document.documentElement.dataset.theme === 'dark';
  const isDarkTiles = () => (darkTilesManual !== null ? darkTilesManual : isGlobalDark());
  let autoTimer: number | null = null;
  let stations: ChargerStationItem[] = [];
  let updatedAt = '';
  let selectedStation: ChargerStationItem | null = null;
  let currentOutlets: ChargerOutletsPayload | null = null;
  let selectedGroupKey: string | null = null;
  let tracked: TrackedOutlet | null = null;
  const paused = new Map<Campus, TrackedOutlet>();

  let mapCenter = { lat: 0, lng: 0 };
  let mapZoom = 15;
  let hasAutoFitted = false;

  const shell = el('div', 'charger-shell');
  root.replaceChildren(shell);

  // Header
  const topBar = el('div', 'chg-top');
  const titleWrap = el('div', 'chg-title-wrap');
  const brandBadge = el('div', 'chg-brand-badge');
  brandBadge.append(chgIcon('bolt', 24));
  const titleBlock = el('div');
  const titleLine = el('div', 'chg-title-line');
  const statusDot = el('span', 'chg-dot');
  const titleEl = el('h2', 'chg-title', '校园充电站');
  titleLine.append(titleEl, statusDot);
  const subEl = el('div', 'chg-sub');
  subEl.setAttribute('role', 'status');
  titleBlock.append(titleLine, subEl);
  titleWrap.append(brandBadge, titleBlock);

  const campusSeg = el('div', 'chg-seg chg-campus');
  campusSeg.setAttribute('role', 'group');
  campusSeg.setAttribute('aria-label', '选择充电桩校区');
  for (const code of ['qsh', 'sh'] as const) {
    const button = el('button', 'chg-campus-btn', CAMPUS_LABELS[code]);
    button.type = 'button';
    button.dataset.campus = code;
    button.setAttribute('aria-pressed', String(campus === code));
    button.addEventListener('click', () => switchCampus(code));
    campusSeg.append(button);
  }

  const actionsWrap = el('div', 'chg-actions');
  const modeSeg = el('div', 'chg-seg chg-view');
  modeSeg.setAttribute('role', 'group');
  modeSeg.setAttribute('aria-label', '充电站视图');
  const btnMapMode = el('button', 'chg-seg-btn on', '地图');
  btnMapMode.type = 'button';
  const btnListMode = el('button', 'chg-seg-btn', '列表');
  btnListMode.type = 'button';
  btnMapMode.prepend(chgIcon('map', 16));
  btnListMode.prepend(chgIcon('list', 16));
  modeSeg.append(btnMapMode, btnListMode);

  const btnAuto = el('button', 'chg-btn chg-auto', '自动刷新');
  btnAuto.setAttribute('role', 'switch');
  btnAuto.setAttribute('aria-label', '自动刷新，每 1 秒更新一次');
  btnAuto.title = '仅在充电站页面可见时每 1 秒刷新';
  btnAuto.append(el('span', 'chg-track'));
  btnAuto.type = 'button';
  const btnRefresh = el('button', 'chg-btn primary');
  btnRefresh.type = 'button';
  btnRefresh.setAttribute('aria-label', '刷新充电站数据');
  const refreshIcon = chgIcon('refresh', 17);
  const refreshLabel = el('span', '', '刷新');
  btnRefresh.append(refreshIcon, refreshLabel);
  actionsWrap.append(btnAuto, btnRefresh);

  topBar.append(titleWrap, campusSeg, actionsWrap);

  const errorBox = el('div', 'chg-error');
  errorBox.hidden = true;
  errorBox.setAttribute('role', 'alert');

  const statsBar = el('div', 'chg-overview');
  const trackerBox = el('div');
  const contentBox = el('div');

  shell.append(topBar, errorBox, statsBar, forecast, watchAlert, trackerBox, contentBox);
  updateForecast();

  function showError(msg: string | null): void {
    if (!msg) {
      errorBox.hidden = true;
      errorBox.textContent = '';
    } else {
      errorBox.hidden = false;
      errorBox.textContent = msg;
    }
  }

  function filteredStations(): ChargerStationItem[] {
    const kw = searchQuery.trim().toLowerCase();
    const list = stations.filter((s) => {
      if (stationFilter === 'free' && s.freeNum <= 0) return false;
      if (stationFilter === 'full' && s.freeNum > 0) return false;
      if (kw) {
        return (
          s.stationName.toLowerCase().includes(kw) ||
          s.address.toLowerCase().includes(kw) ||
          String(s.stationId).includes(kw)
        );
      }
      return true;
    });
    list.sort((a, b) => {
      if (stationSort === 'smart') {
        const score=(s:ChargerStationItem)=>s.freeNum>0?s.freeNum/(1+(travelDistance(s)??3000)/500):-1;
        return score(b)-score(a)||b.freeNum-a.freeNum;
      }
      if(stationSort==='watch'&&watching.has(a.stationId)!==watching.has(b.stationId))return watching.has(a.stationId)?-1:1;
      if (stationSort === 'free'||stationSort==='watch') {
        if (b.freeNum !== a.freeNum) return b.freeNum - a.freeNum;
        return (travelDistance(a) ?? 99999) - (travelDistance(b) ?? 99999);
      }
      if (stationSort === 'distance') {
        return (travelDistance(a) ?? 99999) - (travelDistance(b) ?? 99999);
      }
      return a.stationName.localeCompare(b.stationName, 'zh-CN');
    });
    return list;
  }

  function renderStats(): void {
    const totalFree = stations.reduce((acc, s) => acc + s.freeNum, 0);
    const totalSlots = stations.reduce((acc, s) => acc + Math.max(s.totalSlots, s.freeNum), 0);
    const freeStations = stations.filter((s) => s.freeNum > 0).length;
    const fullStations = stations.length - freeStations;
    const freePct = totalSlots > 0 ? Math.round((totalFree / totalSlots) * 100) : 0;

    // Keep the summary steady across view changes and refreshes with unchanged counts.
    const signature = [totalFree, totalSlots, freeStations, fullStations].join(':');
    if (!statsBar.childElementCount || statsBar.dataset.counts !== signature) {
      statsBar.dataset.counts = signature;
      const outlets = el('div', 'chg-sockets');
      const meter = el('div', 'chg-dial');
      const dial = svgEl('svg', { viewBox: '0 0 56 56', 'aria-hidden': 'true' });
      const ring = { cx: 28, cy: 28, r: 24, fill: 'none', 'stroke-width': 4, pathLength: 100 };
      dial.append(svgEl('circle', { ...ring, opacity: 0.15 }), svgEl('circle', {
        ...ring, 'stroke-dasharray': 100, 'stroke-dashoffset': 100 - freePct,
        'stroke-linecap': totalFree ? 'round' : 'butt',
      }));
      meter.append(dial, chgIcon('plug', 23));
      const amount = el('div', 'chg-stat-body');
      const count = el('div', 'chg-figure');
      count.append(el('b', 'chg-stat-n', String(totalFree)), el('span', '', '/ ' + totalSlots));
      amount.append(el('div', 'chg-stat-l', '空闲插座'), count);
      const ratio = el('div', 'chg-ratio', '空闲率');
      ratio.append(el('b', '', totalSlots ? freePct + '%' : '—'));
      outlets.append(meter, amount, ratio);

      const split = el('div', 'chg-split');
      const segment = (label: string, value: number, tone: string) => {
        const part = el('div', 'chg-part ' + tone);
        part.append(el('span', 'chg-stat-l', label), el('b', 'chg-stat-n', String(value)));
        return part;
      };
      const gauge = el('div', 'chg-gauge');
      gauge.setAttribute('aria-hidden', 'true');
      const available = el('span');
      available.style.width = (freeStations / stations.length) * 100 + '%';
      gauge.append(available);
      split.append(
        segment('有空闲站点', freeStations, 'free'),
        el('span', 'chg-total', '共 ' + stations.length + ' 站'),
        segment('已满站点', fullStations, 'full'),
        gauge
      );
      statsBar.replaceChildren(outlets, split);
    }

    if (updatedAt) {
      const d = new Date(updatedAt);
      const ts = Number.isNaN(d.getTime()) ? updatedAt : d.toTimeString().slice(0, 8);
      subEl.textContent = `${source} · ${ts} 更新`;
    }
  }

  function renderTracker(): void {
    trackerBox.replaceChildren();
    if (!tracked) return;
    const t = tracked;
    const card = el('div', t.abnormal ? 'chg-tracker abnormal' : 'chg-tracker');

    const head = el('div', 'chg-tracker-head');
    const title = el('div', 'chg-tracker-title');
    title.append(chgIcon('bolt', 16), document.createTextNode(` 我的插座 · ${t.stationName} · 插座${t.serial}`));
    const statusBadge = el(
      'span',
      `chg-badge ${t.abnormal ? 'full' : t.done ? 'free' : 'busy'}`,
      t.abnormal ? '疑似异常断电' : t.done ? '充电已结束'
        : !autoRefresh ? '自动刷新已暂停' : t.stale ? '数据待更新' : '实时监控中'
    );
    const exitBtn = el('button', 'chg-mini-btn', '退出监控');
    exitBtn.type = 'button';
    exitBtn.addEventListener('click', () => {
      tracked = null;
      renderTracker();
      if (selectedStation) renderDetailView();
    });
    head.append(title, statusBadge, exitBtn);

    const chips = el('div', 'chg-chips');
    if (t.lastPowerW !== null) chips.append(el('span', 'chg-chip power', `${t.lastPowerW}W`));
    if (t.lastFee !== null) chips.append(el('span', 'chg-chip fee', `¥${t.lastFee.toFixed(2)}`));
    if (t.lastUsedMin !== null) chips.append(el('span', 'chg-chip dur', fmtMin(t.lastUsedMin)));
    chips.append(el('span', 'chg-pill', `已采样 ${t.points.length} 次`));
    const baseline = calcBaselinePower(t.points);
    if (t.points.length >= 2) {
      chips.append(el('span', 'chg-pill', `基准功率 ${baseline}W`));
    }

    card.append(head, chips);

    if (t.points.length >= 2) {
      const chartWrap = el('div', 'chg-tracker-chart');
      chartWrap.append(
        el('div', 'chg-sub', '实时功率曲线（黄色虚线为基准功率，自动刷新时持续采样）'),
        buildPowerChart(t.points, baseline)
      );
      card.append(chartWrap);
    }
    trackerBox.append(card);
  }

  function updateResults(): void {
    if (mode === 'map') renderMapMarkersAndSidePanel();
    else renderStationCardsOnly();
  }

  function createToolbar(): HTMLDivElement {
    const bar = el('div', 'chg-toolbar');
    const searchWrap = el('div', 'chg-search-wrap');
    searchWrap.append(chgIcon('search', 17));
    const input = el('input', 'chg-search');
    input.type = 'search';
    input.placeholder = '搜索站点、楼栋或地址';
    input.setAttribute('aria-label', '搜索充电站名称、编号或地址');
    input.value = searchQuery;
    input.addEventListener('input', () => {
      searchQuery = input.value;
      selectedGroupKey = null;
      updateResults();
    });
    searchWrap.append(input);

    const filters = el('div', 'chg-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '充电站空闲状态');
    const fDefs: Array<[StationFilter, string]> = [
      ['all', '全部'], ['free', '有空闲'], ['full', '已满'],
    ];
    for (const [key, label] of fDefs) {
      const b = el('button', 'chg-fbtn ' + key, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(stationFilter === key));
      b.addEventListener('click', () => {
        if (stationFilter === key) return;
        stationFilter = key;
        selectedGroupKey = null;
        for (const item of filters.querySelectorAll('button')) {
          item.setAttribute('aria-pressed', String(item === b));
        }
        updateResults();
      });
      filters.append(b);
    }

    const sortSel = el('select', 'chg-select');
    sortSel.setAttribute('aria-label', '站点排序方式');
    const opts: Array<[StationSort, string]> = [
      ['free', '空闲优先'],
      ['watch','关注优先'],
      ['smart','空闲与距离'],
      ['distance', '距离优先'],
      ['name', '名称排序'],
    ];
    for (const [val, label] of opts) {
      const opt = el('option', '', label);
      opt.value = val;
      if (val === stationSort) opt.selected = true;
      sortSel.append(opt);
    }
    sortSel.addEventListener('change', () => {
      stationSort = sortSel.value as StationSort;
      if (mode === 'map') renderSidePanel();
      else renderStationCardsOnly();
    });

    bar.append(searchWrap, filters, sortSel, modeSeg);
    return bar;
  }

  // Map DOM references
  let mapStageEl: HTMLDivElement | null = null;
  let mapTilesEl: HTMLDivElement | null = null;
  let mapMarkersEl: HTMLDivElement | null = null;
  let sidePanelEl: HTMLElement | null = null;
  let currentGroups: StationGroup[] = [];

  function groupStationsForMap(list: readonly ChargerStationItem[]): StationGroup[] {
    const map = new Map<string, StationGroup>();
    for (const s of list) {
      if (s.latitude === null || s.longitude === null) continue;
      const key = `${s.latitude.toFixed(5)},${s.longitude.toFixed(5)}`;
      let g = map.get(key);
      if (!g) {
        g = { key, lat: s.latitude, lng: s.longitude, items: [], freeSum: 0 };
        map.set(key, g);
      }
      g.items.push(s);
      g.freeSum += s.freeNum;
    }
    return [...map.values()];
  }

  function fitMapToStations(list: readonly ChargerStationItem[]): void {
    const points = groupStationsForMap(list);
    if (!points.length || !mapStageEl) return;
    const xs: number[] = [], ys: number[] = [];
    for (const g of points) {
      const { x, y } = latLngToWorld(g.lat, g.lng, MAX_ZOOM);
      xs.push(x);
      ys.push(y);
    }
    // Ignore isolated outliers on large campuses; include every result on a narrow search.
    const trim = Math.floor(points.length * 0.025);
    const bounds = (values: number[]) => {
      values.sort((a, b) => a - b);
      const lo = values[trim]!, hi = values[values.length - 1 - trim]!;
      return { center: (lo + hi) / 2, extent: hi - lo };
    };
    const x = bounds(xs), y = bounds(ys);
    mapCenter = worldToLatLng(x.center, y.center, MAX_ZOOM);
    const width = Math.max(100, (mapStageEl.clientWidth || 640) - 116);
    const height = Math.max(100, (mapStageEl.clientHeight || 460) - 116);
    const scale = Math.max(x.extent / width, y.extent / height, 2);
    mapZoom = Math.max(MIN_ZOOM, MAX_ZOOM - Math.ceil(Math.log2(scale)));
  }

  function updateMapTiles(layer: HTMLElement, x: number, y: number, w: number, h: number): void {
    if (demo) return;
    // Keep visible tiles mounted when a marker is clicked or the viewport pans.
    const old = new Map(Array.from(layer.querySelectorAll('img'), img => [img.dataset.key, img] as const));
    const limit = 2 ** mapZoom;
    for (let tx = Math.floor(x / TILE_SIZE); tx <= Math.floor((x + w) / TILE_SIZE); tx++) {
      if (tx < 0 || tx >= limit) continue;
      for (let ty = Math.floor(y / TILE_SIZE); ty <= Math.floor((y + h) / TILE_SIZE); ty++) {
        if (ty < 0 || ty >= limit) continue;
        const key = `z=${mapZoom}&x=${tx}&y=${ty}`;
        const existing = old.get(key);
        const img = existing ?? el('img', 'chg-map-tile');
        if (existing) {
          old.delete(key);
        } else {
          img.dataset.key = key;
          img.alt = '';
          img.draggable = false;
          img.onerror = () => { img.hidden = true; };
          img.src = '/api/charger/tile?' + key;
          layer.append(img);
        }
        img.style.left = `${Math.round(tx * TILE_SIZE - x)}px`;
        img.style.top = `${Math.round(ty * TILE_SIZE - y)}px`;
      }
    }
    for (const stale of old.values()) stale.remove();
  }

  interface MapPoint {
    x: number;
    y: number;
    group: StationGroup;
    free: number;
    positions: number;
  }

  function projectMapPoints(left: number, top: number, w: number, h: number): MapPoint[] {
    const points: MapPoint[] = [];
    // Cluster in screen space only. Keep the exact-coordinate groups used by the station list intact.
    const groups = [...currentGroups].sort((a, b) => b.freeSum - a.freeSum || a.key.localeCompare(b.key));
    for (const group of groups) {
      const pixel = latLngToWorld(group.lat, group.lng, mapZoom);
      const x = pixel.x - left, y = pixel.y - top;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const nearby = mapZoom < MAX_ZOOM && group.key !== selectedGroupKey && points.find(p =>
        p.group.key !== selectedGroupKey && Math.abs(p.y - y) < 36 && Math.abs(p.x - x) < (p.free ? 52 : 34));
      if (nearby) {
        nearby.free += group.freeSum;
        nearby.positions++;
      } else {
        points.push({ x, y, group, free: group.freeSum, positions: 1 });
      }
    }
    return points;
  }

  function renderMapViewport(): void {
    if (!mapStageEl || !mapTilesEl || !mapMarkersEl || !mapStageEl.isConnected) return;
    const w = mapStageEl.clientWidth || 640, h = mapStageEl.clientHeight || 460;
    const center = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
    const x = center.x - w / 2, y = center.y - h / 2;
    updateMapTiles(mapTilesEl, x, y, w, h);
    const zoomIn = mapStageEl.querySelector<HTMLButtonElement>('.chg-zoom-in');
    const zoomOut = mapStageEl.querySelector<HTMLButtonElement>('.chg-zoom-out');
    if (zoomIn) zoomIn.disabled = mapZoom >= MAX_ZOOM;
    if (zoomOut) zoomOut.disabled = mapZoom <= MIN_ZOOM;

    const points = projectMapPoints(x, y, w, h);
    const frag = document.createDocumentFragment();
    const placed: MapPoint[] = [];
    for (const point of points) {
      const { group, free, positions } = point;
      const clustered = positions > 1;
      const selected = selectedGroupKey === group.key;
      const btn = el('button', 'chg-marker ' + (free ? 'free' : 'full'));
      btn.type = 'button';
      btn.classList.toggle('cluster', clustered);
      btn.classList.toggle('selected', selected);
      btn.dataset.key = group.key;
      const name = group.items[0]?.stationName ?? '';
      const label = group.items.length > 1 ? `${name}等 ${group.items.length} 个同址站点` : name;
      const hint = clustered ? `附近 ${positions} 个位置 · 点击放大` : label;
      btn.setAttribute('aria-label', `${hint} · 空闲 ${free} 个插座`);
      btn.dataset.hint = hint;
      if (!clustered) btn.setAttribute('aria-pressed', String(selected));
      if (free) btn.append(chgIcon('bolt', 13));
      btn.append(String(free));
      if (mapZoom === MAX_ZOOM) {
        // At maximum zoom nearby pins cannot be expanded further. Fan them out with a leader line.
        const conflicts = (x: number, y: number) =>
          placed.some(p => Math.abs(x - p.x) < 48 && Math.abs(y - p.y) < 34);
        if (conflicts(point.x, point.y)) {
          for (let i = 0; i < 32; i++) {
            const r = 52 * (1 + Math.floor(i / 8)), angle = i * Math.PI / 4;
            const px = point.x + r * Math.cos(angle), py = point.y + r * Math.sin(angle);
            if (px < 22 || px > w - 22 || py < 22 || py > h - 22 || conflicts(px, py)) continue;
            const line = el('span', 'chg-pin-line');
            line.style.left = `${point.x}px`;
            line.style.top = `${point.y}px`;
            line.style.width = `${r}px`;
            line.style.transform = `rotate(${angle}rad)`;
            frag.append(line);
            point.x = px;
            point.y = py;
            break;
          }
        }
        placed.push(point);
      }
      btn.classList.toggle('hint-below', point.y < 80);
      btn.style.setProperty('--pin-shift', Math.max(104 - point.x, Math.min(0, w - point.x - 104)) + 'px');
      btn.style.left = `${Math.round(point.x)}px`;
      btn.style.top = `${Math.round(point.y)}px`;
      btn.addEventListener('click', e => {
        if (clustered) {
          mapCenter = { lat: group.lat, lng: group.lng };
          mapZoom++;
          selectedGroupKey = null;
        } else {
          selectedGroupKey = selected ? null : group.key;
        }
        renderMapViewport();
        renderSidePanel();
        if (e.detail === 0) {
          const next = mapMarkersEl?.querySelector<HTMLButtonElement>(`[data-key="${group.key}"]`);
          (next ?? mapStageEl)?.focus({ preventScroll: true });
        }
      });
      frag.append(btn);
    }
    if (!points.length) {
      const msg = currentGroups.length ? '当前视野外有站点，点击复位查看' :
        filteredStations().length ? '匹配的站点暂无坐标' : '暂无匹配站点';
      frag.append(el('div', 'chg-map-note', msg));
    }
    mapMarkersEl.replaceChildren(frag);
  }

  // Use the same availability summary in the map and the stand-alone list.
  function stationCard(s: ChargerStationItem, compact: boolean, pinned = false): HTMLElement {
    const card = el('article', compact ? 'chg-side-item' : 'chg-card');
    card.dataset.stationId = String(s.stationId);

    const top = el('div', 'chg-card-top');
    const title = el('h4', 'chg-card-name', s.stationName);
    const total = Math.max(s.totalSlots, s.freeNum);
    const status = el('div', 'chg-capacity' + (s.freeNum > 0 ? ' free' : ''));
    if (s.freeNum > 0) {
      status.append(el('strong', '', String(s.freeNum)), ' / ' + total + ' 空闲');
    } else {
      status.append(total ? '已满 · ' + total + ' 座' : '暂无空闲');
    }
    if (total > 0) {
      const meter = el('div', 'chg-meter');
      meter.setAttribute('aria-hidden', 'true');
      // Segment only when each slot can be distinguished at this width.
      if (total <= 16) meter.style.setProperty('--slots', String(total));
      const fill = el('div', 'chg-meter-fill');
      fill.style.width = (100 * s.freeNum / total) + '%';
      meter.append(fill);
      status.append(meter);
    }
    top.append(title, status);
    card.append(top);
    if (!compact) card.append(el('div', 'chg-card-addr', s.address || '电子科技大学' + campusName()));

    const foot = el('div', 'chg-card-foot');
    const hasCoords = s.latitude !== null && s.longitude !== null;
    const meters=travelDistance(s);
    const distance = fmtDistance(meters);
    const distanceLabel = meters === null ? distance : (origin?'距'+origin.stationName+' ':'距校区中心 ') + distance;
    if (!pinned && hasCoords) {
      const locate = el('button', 'chg-mini-btn chg-locate');
      locate.type = 'button';
      locate.append(chgIcon('station', 16), distance, el('span', '', compact ? '定位' : '地图定位'));
      locate.title = distanceLabel + ' · 在地图上定位';
      locate.setAttribute('aria-label', '地图定位 ' + s.stationName + '，' + distanceLabel);
      locate.addEventListener('click', () => locateStationOnMap(s));
      foot.append(locate);
    } else {
      const label = el('span', 'chg-station-distance', distanceLabel);
      foot.append(label);
    }

    const view = el('button', 'chg-mini-btn accent', '查看插座');
    view.type = 'button';
    view.setAttribute('aria-label', '查看插座 · ' + s.stationName);
    view.append(chgIcon('chevronRight', 15));
    view.addEventListener('click', () => {
      void openStationDetail(s);
      contentBox.querySelector<HTMLButtonElement>('.chg-back')?.focus();
    });
    const watch=el('button','chg-mini-btn');
    const paint=()=>{
      const yes=watching.has(s.stationId);
      watch.type='button';
      watch.setAttribute('aria-pressed',String(yes));
      watch.textContent=yes?'已关注':'关注';
      watch.setAttribute('aria-label',watch.textContent+' · '+s.stationName);
    };
    watch.onclick=()=>{
      if(watching.has(s.stationId))watching.delete(s.stationId);else watching.add(s.stationId);
      remember(campusKey+'-watch-'+campus,JSON.stringify([...watching]));
      paint();
      if(!watching.has(Number(watchAlert.dataset.id)))watchAlert.hidden=true;
      if(!watching.has(s.stationId)){
        past=past.filter(v=>v[1]!==s.stationId);remember(watchKey(),JSON.stringify(past));
      }
      updateResults();
    };
    paint();foot.append(watch,view);
    card.append(foot);
    if(s.latitude!==null&&s.longitude!==null){
      const active=origin?.stationId===s.stationId;
      const choose=el('button','chg-mini-btn',active?'恢复校区中心':'从此站出发');
      choose.type='button';
      choose.onclick=()=>{origin=active?undefined:s;updateResults();};
      const estimate=el('div','chg-card-foot');
      estimate.append(el('span','chg-station-distance',(origin?'距'+origin.stationName:'距校区中心')+' · '+arrival(s)),choose);
      card.append(estimate);
    }
    return card;
  }

  let sideScrollKey = '';
  let sideScrollTop = 0;

  function renderSidePanel(): void {
    if (!sidePanelEl) return;
    const selectedGroup = selectedGroupKey
      ? currentGroups.find((item) => item.key === selectedGroupKey) ?? null
      : null;
    const list = filteredStations().filter((station) =>
      !selectedGroup || selectedGroup.items.includes(station)
    );
    const head = el('div', 'chg-side-head');
    const titleCol = el('div', 'chg-side-title-col');
    const title = el('h3', 'chg-side-title', selectedGroup ? '已选位置' : '充电站点');
    const count = el('span', 'chg-side-count', String(list.length));
    count.setAttribute('aria-live', 'polite');
    title.append(count);
    titleCol.append(title);
    head.append(titleCol);
    if (selectedGroup) {
      titleCol.append(el('div', 'chg-side-sub', selectedGroup.items[0]?.address || campusName()));
      const back = el('button', 'chg-mini-btn', '全部站点');
      back.type = 'button';
      back.prepend(chgIcon('chevronLeft', 14));
      back.addEventListener('click', () => {
        selectedGroupKey = null;
        renderMapViewport();
        renderSidePanel();
        sidePanelEl?.querySelector<HTMLButtonElement>('.chg-mini-btn')?.focus();
      });
      head.append(back);
    } else {
      head.append(el('span', 'chg-side-sub', '距离以校区中心为准'));
    }
    const listWrap = el('div', 'chg-side-list');
    if (!list.length) listWrap.append(el('div', 'chg-empty', '没有匹配的充电站'));
    for (const s of list) listWrap.append(stationCard(s, true, !!selectedGroup));
    sidePanelEl.replaceChildren(head, listWrap);
    // Keep the user's place on refresh, reset for a different result set.
    const key = JSON.stringify([campus, selectedGroup?.key, searchQuery, stationFilter, stationSort]);
    if (key !== sideScrollKey) sideScrollTop = 0;
    sideScrollKey = key;
    listWrap.scrollTop = sideScrollTop;
    listWrap.addEventListener('scroll', () => {
      if (listWrap.isConnected) sideScrollTop = listWrap.scrollTop;
    });
  }

  let mappedFilter = '';
  function renderMapMarkersAndSidePanel(): void {
    const list = filteredStations();
    currentGroups = groupStationsForMap(list);
    const filter = campus + ':' + stationFilter + ':' + searchQuery.trim();
    if (!currentGroups.some(g => g.key === selectedGroupKey)) selectedGroupKey = null;
    if (mappedFilter !== filter || !hasAutoFitted) {
      mappedFilter = filter;
      if (!selectedGroupKey) fitMapToStations(list);
      hasAutoFitted = currentGroups.length > 0;
    }
    const count = mapStageEl?.querySelector('.chg-map-count');
    if (count) count.textContent = `已定位 ${currentGroups.reduce((n, g) => n + g.items.length, 0)} 站`;
    renderMapViewport();
    renderSidePanel();
  }

  function renderMapView(): void {
    contentBox.replaceChildren(createToolbar());
    const layout = el('div', 'chg-map-layout');
    const stage = el('div', `chg-map-stage${isDarkTiles() ? ' dark-tiles' : ''}`);
    stage.tabIndex = 0;
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', campusName() + '充电地图，方向键平移，加减号缩放，Home 复位');
    const tilesLayer = el('div', 'chg-map-tiles');
    const markersLayer = el('div', 'chg-map-markers');
    const legend = el('div', 'chg-map-legend');
    const example = el('span', 'chg-map-symbol');
    example.append(chgIcon('bolt', 12));
    legend.append(example, '空闲插座数', el('span', 'chg-map-symbol full', '0'), '已满');
    const count = el('div', 'chg-map-count');
    const attr = el('div', 'chg-map-attr', demo ? '模拟点位' : '© 高德地图 · GCJ-02');
    const warning = el('div', 'chg-map-warning', '底图加载不全');
    warning.setAttribute('role', 'status');

    const ctrls = el('div', 'chg-map-ctrls');
    const control = (icon: keyof typeof CHG_ICON_PATHS, label: string, run: () => void) => {
      const btn = el('button', 'chg-map-ctrl');
      btn.append(chgIcon(icon, 18));
      btn.type = 'button';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', run);
      ctrls.append(btn);
      return btn;
    };
    const zoom = (delta: number, dx = 0, dy = 0) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, mapZoom + delta));
      if (next === mapZoom) return;
      // Preserve the geographic point below the cursor during wheel zoom.
      const center = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
      const ratio = 2 ** (next - mapZoom);
      mapCenter = worldToLatLng((center.x + dx) * ratio - dx, (center.y + dy) * ratio - dy, next);
      mapZoom = next;
      renderMapViewport();
    };
    const fit = () => {
      selectedGroupKey = null;
      fitMapToStations(currentGroups.length ? filteredStations() : stations);
      renderMapViewport();
      renderSidePanel();
    };
    control('plus', '放大', () => zoom(1)).classList.add('chg-zoom-in');
    control('minus', '缩小', () => zoom(-1)).classList.add('chg-zoom-out');
    control('focus', '重置' + campusName() + '视角', fit);
    const dark = control('moon', '切换暗色底图', () => {
      darkTilesManual = !isDarkTiles();
      stage.classList.toggle('dark-tiles', isDarkTiles());
      dark.classList.toggle('on', isDarkTiles());
      dark.setAttribute('aria-pressed', String(isDarkTiles()));
    });
    dark.classList.toggle('on', isDarkTiles());
    dark.setAttribute('aria-pressed', String(isDarkTiles()));

    let drag: { id: number; x: number; y: number } | null = null;
    let frame = 0;
    stage.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      const start = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
      drag = { id: e.pointerId, x: e.clientX + start.x, y: e.clientY + start.y };
      stage.classList.add('dragging');
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      mapCenter = worldToLatLng(drag.x - e.clientX, drag.y - e.clientY, mapZoom);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (stage === mapStageEl) renderMapViewport();
      });
    });
    stage.addEventListener('lostpointercapture', e => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      stage.classList.remove('dragging');
    });
    stage.addEventListener('wheel', e => {
      if (e.ctrlKey || drag || !e.deltaY) return;
      const rect = stage.getBoundingClientRect();
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1 : -1, e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2);
    }, { passive: false });
    stage.addEventListener('keydown', e => {
      if (e.altKey || e.metaKey || e.ctrlKey || drag) return;
      const center = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
      switch (e.key) {
        case 'ArrowLeft': center.x -= 72; break;
        case 'ArrowRight': center.x += 72; break;
        case 'ArrowUp': center.y -= 72; break;
        case 'ArrowDown': center.y += 72; break;
        case '+': case '=': zoom(1); break;
        case '-': zoom(-1); break;
        case 'Home': fit(); break;
        default: return;
      }
      e.preventDefault();
      if (e.key.startsWith('Arrow')) {
        mapCenter = worldToLatLng(center.x, center.y, mapZoom);
        renderMapViewport();
      }
      stage.focus({ preventScroll: true });
    });

    const sidePanel = el('aside', 'chg-side-panel');
    mapStageEl = stage;
    mapTilesEl = tilesLayer;
    mapMarkersEl = markersLayer;
    sidePanelEl = sidePanel;
    stage.append(tilesLayer, markersLayer, ctrls, legend, count, warning, attr);
    layout.append(stage, sidePanel);
    contentBox.append(layout);
    renderMapMarkersAndSidePanel();
  }

  let stationGridEl: HTMLDivElement | null = null;

  function renderStationCardsOnly(): void {
    if (!stationGridEl) return;
    const list = filteredStations();
    if (!list.length) {
      stationGridEl.replaceChildren(el('div', 'chg-empty', stations.length ? '没有匹配的充电站' : '暂无充电站数据'));
      return;
    }
    stationGridEl.replaceChildren(...list.map((s) => stationCard(s, false)));
  }

  function renderListView(): void {
    stationGridEl = el('div', 'chg-station-grid');
    contentBox.replaceChildren(createToolbar(), stationGridEl);
    renderStationCardsOnly();
  }

  function locateStationOnMap(s: ChargerStationItem): void {
    if (s.latitude === null || s.longitude === null) return;
    selectedStation = null;
    currentOutlets = null;
    mapCenter = { lat: s.latitude, lng: s.longitude };
    mapZoom = 17;
    hasAutoFitted = true;
    selectedGroupKey = s.latitude.toFixed(5) + ',' + s.longitude.toFixed(5);
    if (mode === 'map' && mapStageEl?.isConnected) {
      renderMapViewport();
      renderSidePanel();
    } else {
      mode = 'map';
      renderMain();
    }
    sidePanelEl?.querySelector<HTMLButtonElement>('.chg-side-head button')?.focus({ preventScroll: true });
    mapStageEl?.scrollIntoView({ block: 'nearest' });
  }

  function sortOutlets(list: readonly ChargerOutletItem[]): ChargerOutletItem[] {
    const arr = [...list];
    arr.sort((a, b) => {
      if (outletSort === 'power') {
        const av = a.powerW ?? -1;
        const bv = b.powerW ?? -1;
        if (bv !== av) return bv - av;
      } else if (outletSort === 'fee') {
        const av = a.fee ?? -1;
        const bv = b.fee ?? -1;
        if (bv !== av) return bv - av;
      } else if (outletSort === 'duration') {
        const av = a.usedMin ?? -1;
        const bv = b.usedMin ?? -1;
        if (bv !== av) return bv - av;
      }
      return a.serial - b.serial;
    });
    return arr;
  }

  function markStale(stationId?: number): void {
    if (!tracked || tracked.done || (stationId !== undefined && tracked.stationId !== stationId)) return;
    tracked.stale = true;
    renderTracker();
  }

  function updateTrackedFromOutlets(station: ChargerStationItem, outlets: readonly ChargerOutletItem[]): void {
    if (!tracked || tracked.done || tracked.stationId !== station.stationId) return;
    const target = tracked;
    const hit = outlets.find((o) => o.outletNo === target.outletNo);
    if (!hit) return markStale();
    // A shorter elapsed time can indicate a new session between polls.
    const restarted = hit.usedMin !== null && target.lastUsedMin !== null && hit.usedMin < target.lastUsedMin;
    if (hit.status === 2 && !restarted) {
      tracked.stale = hit.powerW === null;
      if (hit.powerW !== null) {
        tracked.points.push({
          timeMs: Date.now(),
          powerW: hit.powerW,
          fee: hit.fee,
          usedMin: hit.usedMin,
        });
        if (tracked.points.length > 240) tracked.points.shift();
      }
      tracked.lastPowerW = hit.powerW;
      tracked.lastFee = hit.fee;
      tracked.lastUsedMin = hit.usedMin ?? tracked.lastUsedMin;
    } else {
      tracked.done = true;
      tracked.abnormal = detectAbnormalEnd(tracked.points);
    }
    renderTracker();
  }

  function startTrackingOutlet(station: ChargerStationItem, outlet: ChargerOutletItem): void {
    tracked = {
      stationId: station.stationId,
      stationName: station.stationName,
      outletNo: outlet.outletNo,
      serial: outlet.serial,
      points:
        outlet.powerW !== null
          ? [{ timeMs: Date.now(), powerW: outlet.powerW, fee: outlet.fee, usedMin: outlet.usedMin }]
          : [],
      done: false,
      abnormal: false,
      stale: outlet.powerW === null,
      lastPowerW: outlet.powerW,
      lastFee: outlet.fee,
      lastUsedMin: outlet.usedMin,
    };
    // Choosing an outlet must not override an explicit pause.
    renderTracker();
    renderDetailView();
  }

  function renderDetailView(): void {
    if (!selectedStation) return;
    const station = selectedStation;
    const wasBackFocused = document.activeElement?.classList.contains('chg-back');
    contentBox.replaceChildren();

    const head = el('div', 'chg-detail-head');
    const backBtn = el('button', 'chg-btn chg-back', '返回');
    backBtn.prepend(chgIcon('chevronLeft', 16));
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      selectedStation = null;
      currentOutlets = null;
      showError(null);
      renderMain();
      const origin = contentBox.querySelector<HTMLButtonElement>('[data-station-id="' + station.stationId + '"] .accent');
      origin?.focus({ preventScroll: true });
      origin?.closest('article')?.scrollIntoView({ block: 'nearest' });
    });

    const titleWrapEl = el('div', 'chg-detail-title');
    titleWrapEl.append(
      el('h3', '', station.stationName),
      el('p', '', `${station.address || campusName()} · 站点 ID ${station.stationId}`)
    );

    head.append(backBtn, titleWrapEl);
    if (station.latitude !== null && station.longitude !== null) {
      const mapBtn = el('button', 'chg-btn', '地图定位');
      mapBtn.prepend(chgIcon('station', 16));
      mapBtn.type = 'button';
      mapBtn.addEventListener('click', () => locateStationOnMap(station));
      head.append(mapBtn);
    }
    const reloadBtn = el('button', 'chg-btn primary', '刷新插座');
    reloadBtn.prepend(chgIcon('refresh', 16));
    reloadBtn.type = 'button';
    reloadBtn.addEventListener('click', () => { void loadOutlets(station); });
    head.append(reloadBtn);
    contentBox.append(head);
    if(!document.documentElement.classList.contains('private')){
      const history=el('div','pulse-hours');
      const related=past.filter(v=>v[1]===station.stationId);
      for(let hour=0;hour<24;hour++){
        const group=related.filter(([at])=>new Date(at+28800000).getUTCHours()===hour);
        const free=group.filter(row=>row[2]>0).length;
        const cell=el('span',!group.length?'':free*2>=group.length?'quiet':'busy',hour+'时 '+(group.length?Math.round(100*free/group.length)+'%':'—'));
        cell.title='有空位 '+free+' / '+group.length+' 个样本';
        history.append(cell);
      }
      const faultKey=watchKey()+'-fault-'+station.stationId;
      const toggle=el('button','chg-mini-btn');
      toggle.type='button';
      const paint=()=>{toggle.textContent=readSetting(faultKey)?'撤销本机报障标记':'标记疑似故障（仅本机）';};
      toggle.onclick=()=>{remember(faultKey,readSetting(faultKey)?'':String(Date.now()));paint();};
      paint();
      contentBox.append(el('p','chg-station-distance','关注期间近 30 天各时段有空位的采样占比 · — 为无样本'),history,toggle);
    }
    if (wasBackFocused) backBtn.focus({ preventScroll: true });

    if (!currentOutlets) {
      const pending = el('div', 'chg-empty chg-outlet-loading', '正在读取插座实时功率与状态…');
      pending.setAttribute('role', 'status');
      contentBox.append(pending);
      return;
    }

    const { counts, outlets } = currentOutlets;
    const summary = el('div', 'chg-outlet-summary');
    const countsBar = el('div', 'chg-chips');
    const status = (tone: string, label: string, count: number) => {
      const badge = el('span', 'chg-badge ' + tone, label + ' ');
      badge.append(el('strong', '', String(count)));
      return badge;
    };
    countsBar.append(
      status('free', '空闲', counts.free),
      status('busy', '充电中', counts.busy),
      status('full', '故障', counts.broken)
    );
    summary.append(countsBar);

    const sortBar = el('div', 'chg-sort-bar');
    sortBar.setAttribute('role', 'group');
    sortBar.setAttribute('aria-label', '插座排序');
    const sortDefs: Array<[OutletSort, string]> = [
      ['serial', '序号'],
      ['power', '功率'],
      ['fee', '费用'],
      ['duration', '时长'],
    ];
    for (const [key, label] of sortDefs) {
      const b = el('button', `chg-sort-btn${outletSort === key ? ' on' : ''}`, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(outletSort === key));
      b.addEventListener('click', () => {
        outletSort = key;
        renderDetailView();
        contentBox.querySelector<HTMLButtonElement>('.chg-sort-btn.on')?.focus({ preventScroll: true });
      });
      sortBar.append(b);
    }
    summary.append(sortBar);
    contentBox.append(summary);

    const listBox = el('div', 'chg-outlet-list');
    const sorted = sortOutlets(outlets);
    if (!sorted.length) {
      listBox.append(el('div', 'chg-empty', '该站点暂无插座数据'));
    } else {
      for (const o of sorted) {
        const cls = o.status === 1 ? 'free' : o.status === 2 ? 'busy' : 'broken';
        const statusText = o.status === 1 ? '空闲' : o.status === 2 ? '充电中' : '故障';
        const row = el('div', `chg-outlet-row ${cls}`);
        const serial = el('span', 'chg-outlet-serial', '插座 ' + o.serial);
        serial.prepend(chgIcon('plug', 17));
        row.append(serial);

        const chips = el('div', 'chg-chips');
        if (o.status === 2) {
          if (o.powerW !== null) chips.append(el('span', 'chg-chip power', `${o.powerW}W`));
          if (o.fee !== null) chips.append(el('span', 'chg-chip fee', `¥${o.fee.toFixed(2)}`));
          if (o.usedMin !== null) chips.append(el('span', 'chg-chip dur', fmtMin(o.usedMin)));
        }
        row.append(chips);
        row.append(el('span', `chg-outlet-status ${cls}`, statusText));

        if (o.status === 2) {
          const isMine = !tracked?.done && tracked?.stationId === station.stationId && tracked?.outletNo === o.outletNo;
          const myBtn = el('button', `chg-my-btn${isMine ? ' active' : ''}`);
          const label = isMine ? (autoRefresh ? '监控中' : '已暂停') : '我的插座';
          myBtn.append(chgIcon('bolt', 14), document.createTextNode(' ' + label));
          myBtn.type = 'button';
          myBtn.setAttribute('aria-label', label + ' · 插座 ' + o.serial);
          myBtn.disabled = isMine || !o.outletNo;
          myBtn.addEventListener('click', () => startTrackingOutlet(station, o));
          row.append(myBtn);
        }
        listBox.append(row);
      }
    }
    contentBox.append(listBox);
  }

  let outletRequest = 0;
  let loadingOutlet = false;
  async function loadOutlets(station: ChargerStationItem, polling = false): Promise<void> {
    loadingOutlet = true;
    const version = campusVersion;
    const request = ++outletRequest;
    const isCurrent = () => request === outletRequest && version === campusVersion && selectedStation === station;
    const pending = contentBox.querySelector('.chg-outlet-loading');
    if (pending) pending.textContent = '正在读取插座实时功率与状态…';
    const reload = contentBox.querySelector<HTMLButtonElement>('.chg-detail-head .primary');
    if (reload && !polling) {
      reload.disabled = true;
      reload.querySelector('svg')?.classList.add('chg-spin');
    }
    if (!polling) showError(null);
    try {
      const data = await apiGet<ChargerOutletsPayload>(`/api/charger/outlets?stationId=${station.stationId}`);
      if (isCurrent()) {
        showError(null);
        const unchanged = polling && currentOutlets &&
          JSON.stringify(currentOutlets.outlets) === JSON.stringify(data.outlets);
        const wasDone = tracked?.done;
        currentOutlets = data;
        updateTrackedFromOutlets(station, data.outlets);
        if (!unchanged || wasDone !== tracked?.done) renderDetailView();
      }
    } catch (err) {
      if (!isCurrent()) return;
      if (pending) pending.textContent = '暂时无法读取插座状态，点击「刷新插座」重试';
      if (reload) {
        reload.disabled = false;
        reload.querySelector('svg')?.classList.remove('chg-spin');
      }
      markStale(station.stationId);
      showError(`插座数据加载失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (request === outletRequest) loadingOutlet = false;
    }
  }

  async function openStationDetail(station: ChargerStationItem): Promise<void> {
    selectedStation = station;
    currentOutlets = null;
    renderDetailView();
    await loadOutlets(station);
  }

  function renderMain(): void {
    for (const button of [btnMapMode, btnListMode]) {
      const pressed = (button === btnMapMode) === (mode === 'map');
      button.classList.toggle('on', pressed);
      button.setAttribute('aria-pressed', String(pressed));
    }
    if (!loadedOnce || !stations.length) {
      statsBar.replaceChildren();
      renderTracker();
      const message = loadedOnce ? `${campusName()}暂无充电站数据，请稍后刷新`
        : loading ? `正在查询${campusName()}充电站…` : '未能连接到充电桩服务，请点击「刷新」重试';
      contentBox.replaceChildren(el('div', 'chg-empty', message));
      return;
    }
    renderStats();
    renderTracker();
    if (selectedStation) {
      renderDetailView();
    } else if (mode === 'map') {
      renderMapView();
    } else {
      renderListView();
    }
  }

  function switchCampus(next: Campus): void {
    if (next === campus) return;
    // Preserve the sampling history, but poll only the campus being viewed.
    if (tracked) {
      tracked.stale = true;
      paused.set(campus, tracked);
    }
    tracked = paused.get(next) ?? null;
    paused.delete(next);
    campus = next;
    watching=readWatched();origin=undefined;past=sightings();watchAlert.hidden=true;failures=0;updateForecast();syncPolling();
    campusVersion++;
    remember(campusKey, campus);
    for (const button of campusSeg.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.campus === campus));
    }
    outletRequest++;
    loadingOutlet = loading = loadedOnce = hasAutoFitted = false;
    selectedStation = currentOutlets = selectedGroupKey = null;
    stations = [];
    currentGroups = [];
    mapStageEl = mapTilesEl = mapMarkersEl = stationGridEl = sidePanelEl = null;
    updatedAt = searchQuery = '';
    stationFilter = 'all';
    void loadStations();
  }

  async function loadStations(polling = false): Promise<void> {
    if (loading) return;
    const version = campusVersion;
    loading = true;
    if (!polling) {
      btnRefresh.disabled = true;
      refreshIcon.classList.add('chg-spin');
      showError(null);
    }
    if (!loadedOnce && !polling) {
      statusDot.className = 'chg-dot';
      subEl.textContent = `${source} · ${campusName()} · 正在查询`;
      renderMain();
    }
    try {
      const data = await apiGet<ChargerStationsPayload>('/api/charger/stations?campus=' + campus);
      if (version !== campusVersion) return;
      if (data.campus !== campus) throw new Error('返回的站点校区不匹配，请刷新页面');
      recordAvailability(data);
      if(failures){failures=0;syncPolling();}
      if (!hasAutoFitted) {
        mapCenter = { lat: data.center.latitude, lng: data.center.longitude };
        mapZoom = campus === 'sh' ? 16 : 15;
      }
      // Do not replace identical map markers, focused controls or list rows every second.
      const incoming = data.stations ?? [];
      const unchanged = polling && loadedOnce && JSON.stringify(stations) === JSON.stringify(incoming);
      if (!unchanged){updateWatch(incoming);stations = incoming;}
      if (!selectedStation) showError(null);
      updatedAt = data.updatedAt ?? new Date().toISOString();
      statusDot.className = 'chg-dot ok';
      loadedOnce = true;
      if (!stations.length) {
        selectedStation = null;
        subEl.textContent = `${source} · ${campusName()} · 暂无站点`;
      }

      if (selectedStation) {
        const fresh = stations.find((s) => s.stationId === selectedStation!.stationId);
        if (fresh && !loadingOutlet) selectedStation = fresh;
        renderStats();
        if (!loadingOutlet) await loadOutlets(selectedStation, polling && unchanged);
        if (version !== campusVersion) return;
      } else if (stations.length && contentBox.contains(modeSeg)) {
        // Preserve keyboard focus, IME composition and map position during polling.
        renderStats();
        if (!unchanged) {
          renderTracker();
          updateResults();
        }
      } else {
        renderMain();
      }

      if (tracked && !tracked.done && (!selectedStation || selectedStation.stationId !== tracked.stationId)) {
        const trackedStation = stations.find((s) => s.stationId === tracked!.stationId);
        if (trackedStation) {
          const res = await apiGet<ChargerOutletsPayload>(`/api/charger/outlets?stationId=${trackedStation.stationId}`).catch(
            () => null
          );
          if (version !== campusVersion) return;
          if (res) updateTrackedFromOutlets(trackedStation, res.outlets);
          else markStale(trackedStation.stationId);
        } else {
          markStale();
        }
      }
    } catch (err) {
      if (version !== campusVersion) return;
      markStale();
      failures=Math.min(6,failures+1);syncPolling();
      statusDot.className = 'chg-dot err';
      if (!loadedOnce) subEl.textContent = `${source} · ${campusName()} · 查询失败`;
      showError(`充电桩数据获取失败：${err instanceof Error ? err.message : String(err)}`);
      if (!loadedOnce) {
        contentBox.replaceChildren(el('div', 'chg-empty', '未能连接到充电桩服务，请点击右上角「刷新」重试'));
      }
    } finally {
      if (version === campusVersion) {
        loading = false;
        btnRefresh.disabled = false;
        refreshIcon.classList.remove('chg-spin');
      }
    }
  }

  function changeMode(next: ViewMode, button: HTMLButtonElement): void {
    if (mode === next) return;
    mode = next;
    renderMain();
    button.focus({ preventScroll: true });
  }

  btnMapMode.addEventListener('click', () => changeMode('map', btnMapMode));
  btnListMode.addEventListener('click', () => changeMode('list', btnListMode));

  btnRefresh.addEventListener('click', () => {
    // A manual refresh should also retry visible tiles that previously failed.
    if (mode === 'map' && !selectedStation) {
      mapTilesEl?.querySelectorAll('img[hidden]').forEach(tile => tile.remove());
      renderMapViewport();
    }
    void loadStations();
  });

  const visible = () => !document.hidden && root.classList.contains('active');
  window.addEventListener('campus-network-mode',()=>syncPolling());
  function syncPolling(): void {
    btnAuto.classList.toggle('on', autoRefresh);
    btnAuto.setAttribute('aria-checked', String(autoRefresh));
    if (autoTimer !== null) {
      window.clearInterval(autoTimer);
      autoTimer = null;
    }
    const delay=Math.min(60000,Math.max(network?.saveData||batteryLow||document.documentElement.dataset.bandwidth==='low'?15000:0,REFRESH_INTERVAL_MS*2**failures));
    const info='仅在此页可见时每 '+(delay/1000)+' 秒刷新'+(failures?'，失败后逐步放慢':delay>1000?'，节省流量或电量':'');
    btnAuto.title=info;btnAuto.setAttribute('aria-label','自动刷新，'+info);
    if (autoRefresh && visible()) {
      autoTimer = window.setInterval(() => {
        if (visible() && !loadingOutlet) void loadStations(true);
      }, delay);
    }
  }

  btnAuto.addEventListener('click', () => {
    autoRefresh = !autoRefresh;
    remember(refreshKey, String(autoRefresh));
    syncPolling();
    renderTracker();
    if (tracked && selectedStation && currentOutlets) renderDetailView();
    if (autoRefresh && visible() && !loadingOutlet) void loadStations(true);
  });

  const onActivate = () => {
    syncPolling();
    if (!visible()) return markStale();
    if (!loadedOnce || autoRefresh) {
      if (!loadingOutlet) void loadStations(loadedOnce);
    } else if (mode === 'map' && !selectedStation) {
      requestAnimationFrame(() => renderMapViewport());
    }
  };

  onActivate();
  document.addEventListener('visibilitychange', onActivate);
  const obs = new MutationObserver(onActivate);
  obs.observe(root, { attributes: true, attributeFilter: ['class'] });
  const themeObs = new MutationObserver(() => {
    if (darkTilesManual === null && mapStageEl) {
      mapStageEl.classList.toggle('dark-tiles', isDarkTiles());
      const btn = mapStageEl.querySelector('.chg-map-ctrl[title="切换暗色底图"]');
      btn?.classList.toggle('on', isDarkTiles());
      btn?.setAttribute('aria-pressed', String(isDarkTiles()));
    }
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('resize', () => {
    if (root.classList.contains('active') && mode === 'map' && !selectedStation) {
      renderMapViewport();
    }
  });
}
