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
type StationSort = 'free' | 'distance' | 'name';
type OutletSort = 'serial' | 'power' | 'fee' | 'duration';

interface StationGroup {
  key: string;
  lat: number;
  lng: number;
  items: ChargerStationItem[];
  freeSum: number;
}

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
  const preference = demo ? 'charger-campus-demo' : 'charger-campus';
  let campus: Campus = 'qsh';
  try {
    if (localStorage.getItem(preference) === 'sh') campus = 'sh';
  } catch { /* Storage may be disabled in a WebView. */ }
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
  let autoRefresh = false;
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
  brandBadge.append(chgIcon('bolt', 19));
  const titleBlock = el('div');
  const titleLine = el('div', 'chg-title-line');
  const statusDot = el('span', 'chg-dot');
  const titleEl = el('h2', 'chg-title', '电子科技大学充电桩查找');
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
  const modeSeg = el('div', 'chg-seg');
  const btnMapMode = el('button', 'chg-seg-btn on', '地图');
  btnMapMode.type = 'button';
  const btnListMode = el('button', 'chg-seg-btn', '列表');
  btnListMode.type = 'button';
  modeSeg.append(btnMapMode, btnListMode);

  const btnAuto = el('button', 'chg-btn', '自动刷新');
  btnAuto.type = 'button';
  const btnRefresh = el('button', 'chg-btn primary');
  btnRefresh.type = 'button';
  const refreshIcon = el('span', '', '↻');
  const refreshLabel = el('span', '', '刷新');
  btnRefresh.append(refreshIcon, refreshLabel);
  actionsWrap.append(modeSeg, btnAuto, btnRefresh);

  topBar.append(titleWrap, campusSeg, actionsWrap);

  const errorBox = el('div', 'chg-error');
  errorBox.hidden = true;

  const statsBar = el('div', 'chg-stats');
  const trackerBox = el('div');
  const contentBox = el('div');

  shell.append(topBar, errorBox, statsBar, trackerBox, contentBox);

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
      if (stationSort === 'free') {
        if (b.freeNum !== a.freeNum) return b.freeNum - a.freeNum;
        return (a.distance ?? 99999) - (b.distance ?? 99999);
      }
      if (stationSort === 'distance') {
        return (a.distance ?? 99999) - (b.distance ?? 99999);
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

    const mkStat = (cls: string, label: string, val: string, hint: string, ico: keyof typeof CHG_ICON_PATHS) => {
      const box = el('div', `chg-stat ${cls}`);
      const body = el('div', 'chg-stat-body');
      body.append(
        el('div', 'chg-stat-l', label),
        el('div', 'chg-stat-n', val),
        el('div', 'chg-stat-hint', hint)
      );
      const icoBox = el('div', 'chg-stat-ico');
      icoBox.append(chgIcon(ico, 19));
      box.append(body, icoBox);
      return box;
    };

    statsBar.replaceChildren(
      mkStat('free', '空闲插座总数', String(totalFree), `空闲率 ${freePct}% · 共 ${totalSlots} 插座`, 'bolt'),
      mkStat('blue', '有空闲站点', `${freeStations} / ${stations.length}`, campusName(), 'station'),
      mkStat('broken', '已满站点', String(fullStations), fullStations ? '当前无空闲插座' : '全部站点均有空位', 'full')
    );

    if (updatedAt) {
      const d = new Date(updatedAt);
      const ts = Number.isNaN(d.getTime()) ? updatedAt : d.toTimeString().slice(0, 8);
      subEl.textContent = `${source} · ${campusName()} · ${ts} 更新`;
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

  function createToolbar(): HTMLDivElement {
    const bar = el('div', 'chg-toolbar');

    const searchWrap = el('div', 'chg-search-wrap');
    searchWrap.append(el('span', 'chg-search-ico', '⌕'));
    const input = el('input', 'chg-search');
    input.type = 'search';
    input.placeholder = '搜索站点名称、教学楼、宿舍区或地址…';
    input.value = searchQuery;
    input.addEventListener('input', () => {
      searchQuery = input.value;
      if (mode === 'map') renderMapMarkersAndSidePanel();
      else renderStationCardsOnly();
    });
    searchWrap.append(input);

    const filters = el('div', 'chg-filters');
    const freeCnt = stations.filter((s) => s.freeNum > 0).length;
    const fullCnt = stations.length - freeCnt;
    const fDefs: Array<[StationFilter, string, string, number]> = [
      ['all', '全部', '', stations.length],
      ['free', '有空闲', 'free', freeCnt],
      ['full', '全满', 'full', fullCnt],
    ];
    for (const [key, label, tone, count] of fDefs) {
      const b = el('button', `chg-fbtn ${tone}${stationFilter === key ? ' on' : ''}`);
      b.type = 'button';
      b.append(document.createTextNode(label + ' '), el('b', '', String(count)));
      b.addEventListener('click', () => {
        stationFilter = key;
        renderMain();
      });
      filters.append(b);
    }

    const sortSel = el('select', 'chg-select');
    sortSel.setAttribute('aria-label', '站点排序方式');
    const opts: Array<[StationSort, string]> = [
      ['free', '按空闲数排序'],
      ['distance', '按距离排序'],
      ['name', '按名称排序'],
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

    bar.append(searchWrap, filters, sortSel);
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
    const pts = list.filter((s) => s.latitude !== null && s.longitude !== null);
    if (!pts.length) return;
    // Use median center so outlier stations near campus edges don't pull the camera away from campus core
    const lats = pts.map((s) => s.latitude!).sort((a, b) => a - b);
    const lngs = pts.map((s) => s.longitude!).sort((a, b) => a - b);
    const mid = Math.floor(lats.length / 2);
    mapCenter = { lat: lats[mid]!, lng: lngs[mid]! };
    mapZoom = campus === 'sh' ? 16 : 15;
  }

  function renderMapViewport(): void {
    if (!mapStageEl || !mapTilesEl || !mapMarkersEl) return;
    const w = mapStageEl.clientWidth || 640;
    const h = mapStageEl.clientHeight || 460;
    const centerPx = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
    const topLeftX = centerPx.x - w / 2;
    const topLeftY = centerPx.y - h / 2;

    const minTileX = Math.floor(topLeftX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftX + w) / TILE_SIZE);
    const minTileY = Math.floor(topLeftY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftY + h) / TILE_SIZE);
    const maxIndex = 2 ** mapZoom;

    const tileFrag = document.createDocumentFragment();
    for (let tx = minTileX; !demo && tx <= maxTileX; tx++) {
      if (tx < 0 || tx >= maxIndex) continue;
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const img = el('img', 'chg-map-tile');
        img.alt = '';
        img.draggable = false;
        img.src = `/api/charger/tile?z=${mapZoom}&x=${tx}&y=${ty}`;
        img.style.left = `${Math.round(tx * TILE_SIZE - topLeftX)}px`;
        img.style.top = `${Math.round(ty * TILE_SIZE - topLeftY)}px`;
        tileFrag.append(img);
      }
    }
    mapTilesEl.replaceChildren(tileFrag);

    const markerFrag = document.createDocumentFragment();
    for (const g of currentGroups) {
      const pt = latLngToWorld(g.lat, g.lng, mapZoom);
      const sx = pt.x - topLeftX;
      const sy = pt.y - topLeftY;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
      const cls = g.freeSum > 0 ? 'free' : 'full';
      const btn = el('button', `chg-marker ${cls}${selectedGroupKey === g.key ? ' selected' : ''}`, String(g.freeSum));
      btn.type = 'button';
      btn.title = `${g.items[0]?.stationName ?? ''} 等 ${g.items.length} 个站点（空闲 ${g.freeSum}）`;
      btn.style.left = `${Math.round(sx)}px`;
      btn.style.top = `${Math.round(sy)}px`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedGroupKey = g.key;
        renderMapViewport();
        renderSidePanel();
      });
      markerFrag.append(btn);
    }
    mapMarkersEl.replaceChildren(markerFrag);
  }

  function renderSidePanel(): void {
    if (!sidePanelEl) return;
    const selectedGroup = selectedGroupKey
      ? currentGroups.find((item) => item.key === selectedGroupKey) ?? null
      : null;

    const head = el('div', 'chg-side-head');
    const titleCol = el('div', 'chg-side-title-col');
    const listWrap = el('div', 'chg-side-list');

    if (selectedGroup) {
      titleCol.append(
        el('div', 'chg-side-title', `${selectedGroup.items.length} 个同址站点 · 空闲 ${selectedGroup.freeSum}`),
        el('div', 'chg-side-sub', selectedGroup.items[0]?.address || '电子科技大学' + campusName())
      );
      const backBtn = el('button', 'chg-mini-btn', '全部站点');
      backBtn.type = 'button';
      backBtn.addEventListener('click', () => {
        selectedGroupKey = null;
        renderMapViewport();
        renderSidePanel();
      });
      head.append(titleCol, backBtn);

      for (const s of selectedGroup.items) {
        const item = el('div', 'chg-side-item');
        const top = el('div', 'chg-side-item-top');
        top.append(
          el('div', 'chg-side-item-name', s.stationName),
          el('span', `chg-badge ${s.freeNum > 0 ? 'free' : 'full'}`, s.freeNum > 0 ? `${s.freeNum} 空闲` : '全满')
        );
        const meta = el('div', 'chg-side-item-meta');
        meta.append(
          el('span', 'chg-sub', `共 ${s.totalSlots || s.freeNum} 插座 · ${fmtDistance(s.distance)}`),
          el('button', 'chg-mini-btn accent', '查看插座 ›')
        );
        item.append(top, meta);
        item.addEventListener('click', () => {
          void openStationDetail(s);
        });
        listWrap.append(item);
      }
    } else {
      const list = filteredStations();
      titleCol.append(
        el('div', 'chg-side-title', `校园充电站点（${list.length}）`),
        el('div', 'chg-side-sub', '点击地图圆点筛选同址站点，或直接点选下方站点')
      );
      head.append(titleCol);

      if (!list.length) {
        listWrap.append(el('div', 'chg-empty', '没有匹配的充电站'));
      } else {
        for (const s of list) {
          const item = el('div', 'chg-side-item');
          const top = el('div', 'chg-side-item-top');
          top.append(
            el('div', 'chg-side-item-name', s.stationName),
            el('span', `chg-badge ${s.freeNum > 0 ? 'free' : 'full'}`, `${s.freeNum}/${s.totalSlots || s.freeNum}`)
          );
          const meta = el('div', 'chg-side-item-meta');
          meta.append(
            el('span', 'chg-sub', fmtDistance(s.distance)),
            (() => {
              const btns = el('div', 'chg-pills');
              if (s.latitude !== null && s.longitude !== null) {
                const pinBtn = el('button', 'chg-mini-btn', '定位');
                pinBtn.type = 'button';
                pinBtn.addEventListener('click', (e) => {
                  e.stopPropagation();
                  mapCenter = { lat: s.latitude!, lng: s.longitude! };
                  mapZoom = 17;
                  selectedGroupKey = `${s.latitude!.toFixed(5)},${s.longitude!.toFixed(5)}`;
                  renderMapViewport();
                  renderSidePanel();
                });
                btns.append(pinBtn);
              }
              const viewBtn = el('button', 'chg-mini-btn accent', '查看插座 ›');
              viewBtn.type = 'button';
              btns.append(viewBtn);
              return btns;
            })()
          );
          item.append(top, meta);
          item.addEventListener('click', () => {
            void openStationDetail(s);
          });
          listWrap.append(item);
        }
      }
    }

    sidePanelEl.replaceChildren(head, listWrap);
  }

  function renderMapMarkersAndSidePanel(): void {
    currentGroups = groupStationsForMap(filteredStations());
    renderMapViewport();
    renderSidePanel();
  }

  function renderMapView(): void {
    contentBox.replaceChildren();
    contentBox.append(createToolbar());

    const layout = el('div', 'chg-map-layout');
    const mapCol = el('div', 'chg-map-col');

    const legend = el('div', 'chg-map-legend');
    const mkLg = (dotCls: string, label: string) => {
      const sp = el('span', 'chg-lg-item');
      if (dotCls) sp.append(el('span', `chg-lg-dot ${dotCls}`));
      sp.append(document.createTextNode(label));
      return sp;
    };
    const locatedCnt = stations.filter((s) => s.latitude !== null && s.longitude !== null).length;
    legend.append(
      mkLg('green', '有空闲'),
      mkLg('red', '无空闲'),
      mkLg('', '圆点数字 = 该位置空闲插座数'),
      mkLg('', `已定位 ${locatedCnt} 站 · 滚轮缩放 / 拖拽平移`)
    );

    const stage = el('div', `chg-map-stage${isDarkTiles() ? ' dark-tiles' : ''}`);
    const tilesLayer = el('div', 'chg-map-tiles');
    const markersLayer = el('div', 'chg-map-markers');

    const ctrls = el('div', 'chg-map-ctrls');
    const btnIn = el('button', 'chg-map-ctrl', '+');
    btnIn.type = 'button';
    btnIn.title = '放大';
    btnIn.addEventListener('click', () => {
      if (mapZoom < MAX_ZOOM) {
        mapZoom++;
        renderMapViewport();
      }
    });
    const btnOut = el('button', 'chg-map-ctrl', '−');
    btnOut.type = 'button';
    btnOut.title = '缩小';
    btnOut.addEventListener('click', () => {
      if (mapZoom > MIN_ZOOM) {
        mapZoom--;
        renderMapViewport();
      }
    });
    const btnFit = el('button', 'chg-map-ctrl', '⌖');
    btnFit.type = 'button';
    btnFit.title = '重置' + campusName() + '视角';
    btnFit.addEventListener('click', () => {
      selectedGroupKey = null;
      fitMapToStations(stations);
      renderMapViewport();
      renderSidePanel();
    });
    const btnDarkMap = el('button', `chg-map-ctrl${isDarkTiles() ? ' on' : ''}`);
    btnDarkMap.append(chgIcon('moon', 16));
    btnDarkMap.type = 'button';
    btnDarkMap.title = '切换暗色底图';
    btnDarkMap.addEventListener('click', () => {
      darkTilesManual = !isDarkTiles();
      stage.classList.toggle('dark-tiles', isDarkTiles());
      btnDarkMap.classList.toggle('on', isDarkTiles());
    });
    ctrls.append(btnIn, btnOut, btnFit, btnDarkMap);

    const attr = el('div', 'chg-map-attr', '© 高德地图 · GCJ-02');
    stage.append(tilesLayer, markersLayer, ctrls, attr);

    // Drag pan & wheel zoom
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let startWorld = { x: 0, y: 0 };

    stage.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.chg-marker, .chg-map-ctrls')) return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      startWorld = latLngToWorld(mapCenter.lat, mapCenter.lng, mapZoom);
      stage.classList.add('dragging');
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      mapCenter = worldToLatLng(startWorld.x - dx, startWorld.y - dy, mapZoom);
      renderMapViewport();
    });
    const endDrag = () => {
      dragging = false;
      stage.classList.remove('dragging');
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, mapZoom + delta));
        if (nextZoom !== mapZoom) {
          mapZoom = nextZoom;
          renderMapViewport();
        }
      },
      { passive: false }
    );

    const sidePanel = el('aside', 'chg-side-panel');
    mapStageEl = stage;
    mapTilesEl = tilesLayer;
    mapMarkersEl = markersLayer;
    sidePanelEl = sidePanel;

    mapCol.append(legend, stage);
    layout.append(mapCol, sidePanel);
    contentBox.append(layout);

    if (!hasAutoFitted && stations.length) {
      fitMapToStations(stations);
      hasAutoFitted = true;
    }
    renderMapMarkersAndSidePanel();
    requestAnimationFrame(() => renderMapViewport());
  }

  let stationGridEl: HTMLDivElement | null = null;

  function renderStationCardsOnly(): void {
    if (!stationGridEl) return;
    const list = filteredStations();
    if (!list.length) {
      stationGridEl.replaceChildren(el('div', 'chg-empty', stations.length ? '没有匹配的充电站' : '暂无充电站数据'));
      return;
    }
    const frag = document.createDocumentFragment();
    for (const s of list) {
      const total = Math.max(s.totalSlots, s.freeNum, 1);
      const pct = Math.min(100, Math.round((s.freeNum / total) * 100));
      const card = el('article', `chg-card${s.freeNum > 0 ? ' has-free' : ''}`);

      const top = el('div', 'chg-card-top');
      top.append(
        el('div', 'chg-card-name', s.stationName),
        el('span', `chg-badge ${s.freeNum > 0 ? 'free' : 'full'}`, s.freeNum > 0 ? `${s.freeNum} / ${total} 空闲` : '已满')
      );

      const addr = el('div', 'chg-card-addr', s.address || '电子科技大学' + campusName());

      const meter = el('div', 'chg-meter');
      const fill = el('div', 'chg-meter-fill');
      fill.style.width = `${pct}%`;
      meter.append(fill);

      const foot = el('div', 'chg-card-foot');
      const pills = el('div', 'chg-pills');
      pills.append(el('span', 'chg-pill d', fmtDistance(s.distance)));

      const actions = el('div', 'chg-pills');
      if (s.latitude !== null && s.longitude !== null) {
        const locBtn = el('button', 'chg-mini-btn', '地图定位');
        locBtn.type = 'button';
        locBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          locateStationOnMap(s);
        });
        actions.append(locBtn);
      }
      const viewBtn = el('button', 'chg-mini-btn accent', '查看插座 ›');
      viewBtn.type = 'button';
      actions.append(viewBtn);

      foot.append(pills, actions);
      card.append(top, addr, meter, foot);
      card.addEventListener('click', () => {
        void openStationDetail(s);
      });
      frag.append(card);
    }
    stationGridEl.replaceChildren(frag);
  }

  function renderListView(): void {
    contentBox.replaceChildren();
    contentBox.append(createToolbar());
    stationGridEl = el('div', 'chg-station-grid');
    contentBox.append(stationGridEl);
    renderStationCardsOnly();
  }

  function locateStationOnMap(s: ChargerStationItem): void {
    selectedStation = null;
    currentOutlets = null;
    mode = 'map';
    btnMapMode.classList.add('on');
    btnListMode.classList.remove('on');
    if (s.latitude !== null && s.longitude !== null) {
      mapCenter = { lat: s.latitude, lng: s.longitude };
      mapZoom = 17;
      hasAutoFitted = true;
      selectedGroupKey = `${s.latitude.toFixed(5)},${s.longitude.toFixed(5)}`;
    }
    renderMain();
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
    setAutoRefresh(true);
    renderDetailView();
  }

  function renderDetailView(): void {
    if (!selectedStation) return;
    const station = selectedStation;
    contentBox.replaceChildren();

    const head = el('div', 'chg-detail-head');
    const backBtn = el('button', 'chg-btn', '‹ 返回');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      selectedStation = null;
      currentOutlets = null;
      renderMain();
    });

    const titleWrapEl = el('div', 'chg-detail-title');
    titleWrapEl.append(
      el('h3', '', station.stationName),
      el('p', '', `${station.address || campusName()} · 站点 ID ${station.stationId}`)
    );

    head.append(backBtn, titleWrapEl);
    if (station.latitude !== null && station.longitude !== null) {
      const mapBtn = el('button', 'chg-btn', '地图定位');
      mapBtn.type = 'button';
      mapBtn.addEventListener('click', () => locateStationOnMap(station));
      head.append(mapBtn);
    }
    const reloadBtn = el('button', 'chg-btn primary', '↻ 刷新插座');
    reloadBtn.type = 'button';
    reloadBtn.addEventListener('click', () => {
      void loadOutlets(station);
    });
    head.append(reloadBtn);
    contentBox.append(head);

    if (!currentOutlets) {
      contentBox.append(el('div', 'chg-empty', '正在读取插座实时功率与状态…'));
      return;
    }

    const { counts, outlets } = currentOutlets;
    const stBar = el('div', 'chg-stats');
    const mk = (cls: string, label: string, n: number, ico: keyof typeof CHG_ICON_PATHS) => {
      const c = el('div', `chg-stat ${cls}`);
      const b = el('div', 'chg-stat-body');
      b.append(el('div', 'chg-stat-l', label), el('div', 'chg-stat-n', String(n)));
      const icoBox = el('div', 'chg-stat-ico');
      icoBox.append(chgIcon(ico, 18));
      c.append(b, icoBox);
      return c;
    };
    stBar.append(
      mk('free', '空闲插座', counts.free, 'check'),
      mk('busy', '充电中', counts.busy, 'bolt'),
      mk('broken', '故障插座', counts.broken, 'alert')
    );
    contentBox.append(stBar);

    const sortBar = el('div', 'chg-sort-bar');
    sortBar.append(el('span', 'chg-sort-label', '插座排序：'));
    const sortDefs: Array<[OutletSort, string]> = [
      ['serial', '序号'],
      ['power', '功率'],
      ['fee', '费用'],
      ['duration', '时长'],
    ];
    for (const [key, label] of sortDefs) {
      const b = el('button', `chg-sort-btn${outletSort === key ? ' on' : ''}`, label);
      b.type = 'button';
      b.addEventListener('click', () => {
        outletSort = key;
        renderDetailView();
      });
      sortBar.append(b);
    }
    contentBox.append(sortBar);

    const listBox = el('div', 'chg-outlet-list');
    const sorted = sortOutlets(outlets);
    if (!sorted.length) {
      listBox.append(el('div', 'chg-empty', '该站点暂无插座数据'));
    } else {
      for (const o of sorted) {
        const cls = o.status === 1 ? 'free' : o.status === 2 ? 'busy' : 'broken';
        const statusText = o.status === 1 ? '空闲' : o.status === 2 ? '充电中' : '故障';
        const row = el('div', `chg-outlet-row ${cls}`);
        row.append(el('span', 'chg-outlet-serial', `插座${o.serial}`));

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
          myBtn.append(chgIcon('bolt', 14), document.createTextNode(isMine ? ' 监控中' : ' 我的插座'));
          myBtn.type = 'button';
          myBtn.disabled = isMine || !o.outletNo;
          myBtn.addEventListener('click', () => startTrackingOutlet(station, o));
          row.append(myBtn);
        }
        listBox.append(row);
      }
    }
    contentBox.append(listBox);
  }

  async function loadOutlets(station: ChargerStationItem): Promise<void> {
    const version = campusVersion;
    showError(null);
    try {
      const data = await apiGet<ChargerOutletsPayload>(`/api/charger/outlets?stationId=${station.stationId}`);
      if (version === campusVersion && selectedStation === station) {
        currentOutlets = data;
        updateTrackedFromOutlets(station, data.outlets);
        renderDetailView();
      }
    } catch (err) {
      if (version !== campusVersion || selectedStation !== station) return;
      markStale(station.stationId);
      showError(`插座数据加载失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function openStationDetail(station: ChargerStationItem): Promise<void> {
    selectedStation = station;
    currentOutlets = null;
    renderDetailView();
    await loadOutlets(station);
  }

  function renderMain(): void {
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
    campusVersion++;
    try { localStorage.setItem(preference, campus); } catch { /* keep this tab's selection */ }
    for (const button of campusSeg.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.campus === campus));
    }
    loading = loadedOnce = hasAutoFitted = false;
    selectedStation = currentOutlets = selectedGroupKey = null;
    stations = [];
    currentGroups = [];
    mapStageEl = mapTilesEl = mapMarkersEl = stationGridEl = sidePanelEl = null;
    updatedAt = searchQuery = '';
    stationFilter = 'all';
    void loadStations();
  }

  async function loadStations(): Promise<void> {
    if (loading) return;
    const version = campusVersion;
    loading = true;
    btnRefresh.disabled = true;
    refreshIcon.classList.add('chg-spin');
    showError(null);
    if (!loadedOnce) {
      statusDot.className = 'chg-dot';
      subEl.textContent = `${source} · ${campusName()} · 正在查询`;
      renderMain();
    }
    try {
      const data = await apiGet<ChargerStationsPayload>('/api/charger/stations?campus=' + campus);
      if (version !== campusVersion) return;
      if (data.campus !== campus) throw new Error('返回的站点校区不匹配，请刷新页面');
      if (!hasAutoFitted) {
        mapCenter = { lat: data.center.latitude, lng: data.center.longitude };
        mapZoom = campus === 'sh' ? 16 : 15;
      }
      stations = data.stations ?? [];
      updatedAt = data.updatedAt ?? new Date().toISOString();
      statusDot.className = 'chg-dot ok';
      loadedOnce = true;
      if (!stations.length) {
        selectedStation = null;
        subEl.textContent = `${source} · ${campusName()} · 暂无站点`;
      }

      if (selectedStation) {
        const fresh = stations.find((s) => s.stationId === selectedStation!.stationId);
        if (fresh) selectedStation = fresh;
        renderStats();
        await loadOutlets(selectedStation);
        if (version !== campusVersion) return;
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

  btnMapMode.addEventListener('click', () => {
    selectedStation = null;
    currentOutlets = null;
    mode = 'map';
    btnMapMode.classList.add('on');
    btnListMode.classList.remove('on');
    renderMain();
  });

  btnListMode.addEventListener('click', () => {
    selectedStation = null;
    currentOutlets = null;
    mode = 'list';
    btnListMode.classList.add('on');
    btnMapMode.classList.remove('on');
    renderMain();
  });

  btnRefresh.addEventListener('click', () => {
    void loadStations();
  });

  const setAutoRefresh = (enabled: boolean): void => {
    autoRefresh = enabled;
    renderTracker();
    btnAuto.classList.toggle('on', autoRefresh);
    btnAuto.textContent = autoRefresh ? '自动刷新 ✓' : '自动刷新';
    if (autoTimer !== null) {
      window.clearInterval(autoTimer);
      autoTimer = null;
    }
    if (autoRefresh) {
      autoTimer = window.setInterval(() => {
        if (!document.hidden && root.classList.contains('active')) {
          void loadStations();
        }
      }, 30_000);
    }
  };

  btnAuto.addEventListener('click', () => {
    setAutoRefresh(!autoRefresh);
    if (autoRefresh) void loadStations();
  });

  const onActivate = () => {
    if (!root.classList.contains('active') || document.hidden) return markStale();
    if (!loadedOnce || autoRefresh) {
      void loadStations();
    } else if (mode === 'map' && !selectedStation) {
      requestAnimationFrame(() => renderMapViewport());
    }
  };

  if (root.classList.contains('active')) onActivate();
  document.addEventListener('visibilitychange', onActivate);
  const obs = new MutationObserver(onActivate);
  obs.observe(root, { attributes: true, attributeFilter: ['class'] });
  const themeObs = new MutationObserver(() => {
    if (darkTilesManual === null && mapStageEl) {
      mapStageEl.classList.toggle('dark-tiles', isDarkTiles());
      const btn = mapStageEl.querySelector('.chg-map-ctrl[title="切换暗色底图"]');
      if (btn) btn.classList.toggle('on', isDarkTiles());
    }
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('resize', () => {
    if (root.classList.contains('active') && mode === 'map' && !selectedStation) {
      renderMapViewport();
    }
  });
}
