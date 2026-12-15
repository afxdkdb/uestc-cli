import { badges, campus, icon } from './art.js';
import type { AcademicCacheStore, PowerSnapshot } from '../core/config.js';
import type { PowerTrendReport } from '../modules/power.js';
import type { TodayBriefReport } from '../modules/today.js';

export interface StaticDashboardSnapshot {
  mode: 'static';
  brief: TodayBriefReport;
  cache: AcademicCacheStore;
  powerTrend: PowerTrendReport | null;
  powerHistory: PowerSnapshot[];
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const SAFE_NONCE_RE = /^[A-Za-z0-9+/=_-]{8,128}$/;

export function renderDashboardHtml(options: {
  nonce: string;
  staticSnapshot?: StaticDashboardSnapshot;
}): string {
  const { nonce, staticSnapshot } = options;
  if (!SAFE_NONCE_RE.test(nonce)) {
    throw new Error('Invalid CSP nonce format');
  }
  const bootstrapCode = staticSnapshot
    ? `window.__UESTC_STATIC__ = ${safeJsonForScript(staticSnapshot)};`
    : 'window.__UESTC_STATIC__ = null;';
  const staticCspMeta = staticSnapshot
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' data:; base-uri 'none'; form-action 'none';">`
    : '';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${staticCspMeta}
<title>成电校园 · UESTC Campus</title>
<link rel="icon" href="data:,">
<style nonce="${nonce}">
:root {
  --bg: #f6f6fc;
  --surface: #ffffff;
  --surface-alt: #f3f3fa;
  --border: #e8e8f2;
  --text: #222541;
  --muted: #62647c;
  --accent: #6652be;
  --accent-soft: #efeaff;
  --accent-text: #5942a6;
  --ok: #0f766e;
  --ok-soft: #e6f6f4;
  --warn: #b45309;
  --warn-soft: #fef3c7;
  --danger: #b91c1c;
  --danger-soft: #fee2e2;
  --radius: 18px;
  --radius-sm: 10px;
}
[data-theme="dark"] {
  --bg: #0f1217;
  --surface: #171b22;
  --surface-alt: #1f2530;
  --border: #2a3240;
  --text: #f1f5f9;
  --muted: #9aa4b2;
  --accent: #bbaaff;
  --accent-soft: #322c50;
  --accent-text: #c5baff;
  --ok: #2dd4bf;
  --ok-soft: #122b2b;
  --warn: #fbbf24;
  --warn-soft: #2e2412;
  --danger: #f87171;
  --danger-soft: #31171a;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.num { font-variant-numeric: tabular-nums; }
[hidden] { display: none !important; }
button, input { font: inherit; }
button { color: inherit; cursor: pointer; }
.app { max-width: 1180px; margin: auto; padding: 22px 24px 48px; overflow-wrap: anywhere; }
.icon { width: 17px; height: 17px; flex: none; }
.topbar, .brand, .tools, .nav, .nav button, .date, h2, .foot, .days {
  display: flex; align-items: center; gap: 8px;
}
.topbar {
  background: var(--surface); border-bottom: 1px solid var(--border);
  padding: 0 max(24px, (100% - 1132px)/2); justify-content: space-between;
}
.brand h1 { margin: 0; font-size: 18px; line-height: 1.15; }
.brand small { display: block; font-size: 9px; letter-spacing: 1.45px; margin-top: 3px; }
.mark { display: grid; grid-template-columns: 15px 15px; gap: 2px; }
.mark i { height: 15px; border-radius: 4px 5px 12px 5px; background: #9681ee; }
.mark i:nth-child(2) { background: #78c3fa; transform: rotate(90deg); }
.mark i:nth-child(3) { background: #70d3af; transform: rotate(-90deg); }
.mark i:last-child { background: #fac966; transform: rotate(180deg); }
.tools .btn { border: 0; padding: 10px; }
.tools .cap { width: 36px; height: 36px; padding: 7px; color: var(--accent); background: var(--accent-soft); border-radius: 50%; }
.tools [aria-pressed=true] { color: var(--accent); }
.hero {
  position: relative; isolation: isolate; border-radius: 21px; overflow: hidden;
  background: linear-gradient(110deg,#eee8ff,#dceaff 55%,#c9eef9); margin-bottom: 18px;
}
.campus {
  position: absolute; right: 0; bottom: 0; width: 66%; height: auto; max-height: 100%; z-index: -1;
  mask-image: linear-gradient(90deg,transparent,#000 30%);
}
.intro { padding: 35px 38px; }
.intro strong { font-size: clamp(24px,3vw,34px); letter-spacing: -.04em; }
.date { margin: 6px 0 19px; color: #4b506b; }
.hero .btn { padding: 9px 15px; box-shadow: 0 4px 12px #42337b0d; }
[data-theme=dark] .hero { background: linear-gradient(110deg,#282341,#203e5e); }
[data-theme=dark] .date { color: #d1cfea; }
[data-theme=dark] .campus { filter: brightness(.62) saturate(.8); }
.alerts:empty { display: none; }
.meta { font-size: 12px; color: var(--muted); }
.top-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nav { overflow-x: auto; }
.nav button {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
  padding: 21px 11px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  white-space: nowrap;
}
.nav button:hover { color: var(--text); }
.nav button.active { color: var(--accent); border-bottom-color: var(--accent); font-weight: 600; }
.btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  flex-shrink: 0;
}
.btn:hover { background: var(--surface-alt); }
.btn:disabled, .btn.disabled { opacity: 0.55; cursor: not-allowed; }
.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}
[data-theme="dark"] .btn-primary {
  background: #6953bc;
  border-color: #6953bc;
  color: #ffffff;
}
.btn-primary:hover { filter: brightness(0.94); background: var(--accent); }
[data-theme="dark"] .btn-primary:hover { background: #5741aa; }
.btn:focus-visible, .nav button:focus-visible, .tt-block:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.mt-8 { margin-top: 8px; }
.mt-10 { margin-top: 10px; }
.mt-16 { margin-top: 16px; }
.kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 20px;
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
  box-shadow: 0 5px 20px #34305e05;
  min-width: 0;
}
.kpis .card {
  position: relative; text-align: left; overflow: hidden; display: flex; flex-direction: column;
  background: linear-gradient(120deg, color-mix(in srgb,var(--tone) 9%,var(--surface)),color-mix(in srgb,var(--tone) 18%,var(--surface)));
}
.kpis .card:nth-child(1) { --tone: #9373ed; }
.kpis .card:nth-child(2) { --tone: #5caefb; }
.kpis .card:nth-child(3) { --tone: #ffbf35; }
.kpis .card:nth-child(4) { --tone: #44cd9f; }
.kpis svg { position: absolute; right: 6%; top: 14%; width: 31%; max-width: 84px; color: var(--tone); filter: drop-shadow(1px 6px 3px #273a681f); }
.kpi-label { font-weight: 550; }
.kpi-val { font-size: 27px; font-weight: 700; margin: 5px 0; max-width: 74%; }
.kpi-val small { font-size: 13px; margin-left: 5px; }
.kpi-sub { font-size: 12px; margin-top: auto; max-width: 100%; overflow-wrap: anywhere; }
.grid-2 { display: grid; grid-template-columns: minmax(0, 1.38fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.grid-2 > * { min-width: 0; }
.stack { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.section-head h2 { margin: 0; font-size: 16px; font-weight: 600; }
.list { display: flex; flex-direction: column; }
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--border);
}
.row:first-child { border-top: 0; padding-top: 0; }
.row:last-child { padding-bottom: 0; }
.row-title { font-size: 13px; font-weight: 600; color: var(--text); }
.row-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
.tag {
  display: inline-block;
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--surface-alt);
  color: var(--muted);
  white-space: nowrap;
}
.tag-ok { background: var(--ok-soft); color: var(--ok); }
.tag-warn { background: var(--warn-soft); color: var(--warn); }
.tag-danger { background: var(--danger-soft); color: var(--danger); }
.tag-accent { background: var(--accent-soft); color: var(--accent-text); }
.alerts { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.alert {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 13px;
}
.alert strong { flex-shrink: 0; }
.alert-warn { border-color: var(--warn); background: var(--warn-soft); color: var(--warn); }
.alert-danger { border-color: var(--danger); background: var(--danger-soft); color: var(--danger); }
.alert-info { border-color: var(--border); background: var(--surface-alt); color: var(--text); }
.empty { color: var(--muted); font-size: 13px; padding: 12px 0; }
.view { display: none; }
.view.active { display: block; }
/* 7x12 Timetable */
.tt-wrap { overflow-x: auto; }
.tt-table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  table-layout: fixed;
}
.tt-table th, .tt-table td {
  border: 1px solid var(--border);
  vertical-align: top;
  padding: 4px;
  font-size: 12px;
}
.tt-table th {
  background: var(--surface-alt);
  font-weight: 600;
  text-align: center;
  padding: 8px 4px;
}
.tt-table th.today-col { background: var(--accent-soft); color: var(--accent-text); }
.tt-period {
  width: 68px;
  text-align: center;
  background: var(--surface-alt);
  color: var(--muted);
  vertical-align: middle !important;
}
.tt-cell { height: 48px; }
.tt-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: 100%;
}
.tt-block {
  appearance: none;
  width: 100%;
  text-align: left;
  font: inherit;
  border-radius: 5px;
  padding: 6px;
  flex: 1 0 auto;
  min-height: 40px;
  cursor: pointer;
  background: var(--accent-soft);
  color: var(--accent-text);
  border: 1px solid transparent;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow: hidden;
}
.tt-block:hover { border-color: var(--accent); }
.tt-block.c1 { background: #e8f0fe; color: #163a70; }
.tt-block.c2 { background: #e6f4ea; color: #135334; }
.tt-block.c3 { background: #fef3e2; color: #7c4a03; }
.tt-block.c4 { background: #f3e8fd; color: #54227a; }
.tt-block.c5 { background: #e4f5f5; color: #0f4c5c; }
.tt-block.c6 { background: #fde8ec; color: #7f1d38; }
[data-theme="dark"] .tt-block.c1 { background: #1c2c4a; color: #a9c7ff; }
[data-theme="dark"] .tt-block.c2 { background: #163126; color: #8be0b0; }
[data-theme="dark"] .tt-block.c3 { background: #362814; color: #f6c478; }
[data-theme="dark"] .tt-block.c4 { background: #2c1e3d; color: #d3b2f9; }
[data-theme="dark"] .tt-block.c5 { background: #142f36; color: #84dce4; }
[data-theme="dark"] .tt-block.c6 { background: #381a24; color: #f7a7bc; }
.tt-name {
  font-weight: 600;
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.tt-meta {
  font-size: 12px;
  opacity: 0.85;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tt-conflict-badge {
  align-self: flex-start;
  font-size: 12px;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--warn-soft);
  color: var(--warn);
  font-weight: 600;
}
.search-bar { display: flex; gap: 8px; margin-bottom: 12px; }
.input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 7px 10px;
  font-size: 13px;
}
.input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
.svg-wrap { width: 100%; overflow-x: auto; }
.svg-wrap svg { width: 100%; min-width: 0; height: auto; display: block; }
.data-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.data-table th, .data-table td {
  border-bottom: 1px solid var(--border);
  padding: 8px 6px;
  text-align: left;
}
.data-table th { color: var(--muted); font-weight: 500; }
.toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  background: var(--text);
  color: var(--bg);
  padding: 9px 14px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  display: none;
  z-index: 50;
  max-width: min(360px,90vw); overflow-wrap: anywhere;
}
.toast.show { display: block; }
.drawer {
  margin: 0 0 12px;
  padding: 12px 14px;
  background: var(--surface-alt);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  display: none;
}
.drawer.show { display: block; }
a.link { color: var(--accent); text-decoration: none; }
a.link:hover { text-decoration: underline; }
h2 .icon { padding: 6px; width: 31px; height: 31px; background: var(--accent-soft); color: var(--accent-text); border-radius: 10px; }
h2 .bus, h2 .cap { background: #e2f2ff; color: #285782; }
h2 .exam { background: #fff4d6; color: #91670b; }
h2 .notice, h2 .inbox { background: #ddf8ee; color: #13735f; }
.days { gap: 0; background: var(--surface-alt); border-radius: 10px; padding: 3px; }
.days .btn { border: 0; background: transparent; }
.days [aria-pressed=true] { background: var(--surface); color: var(--accent-text); box-shadow: 0 2px 6px #24224512; }
.foot { justify-content: space-between; border-top: 1px solid var(--border); padding-top: 10px; margin-top: 16px; }
.jump, #view-today [data-export] { background: none; border: 0; color: var(--accent-text); font-size: 13px; padding: 4px; }
dialog.card { color: var(--text); width: min(360px,92vw); }
dialog::backdrop { background: #12112560; }
dialog [data-format] { display: grid; grid-template-columns: auto 1fr; width: 100%; text-align: left; padding: 12px; margin-top: 8px; font-size: 15px; white-space: normal; }
dialog small { grid-column: 2; color: var(--muted); }
#exportStatus:not(:empty) { margin-top: 12px; overflow-wrap: anywhere; }
.jump:hover { text-decoration: underline; }
.row > * { min-width: 0; }
.row .tag { flex: none; white-space: normal; max-width: 38%; }
.row-title { font-size: 14px; }
.lessons .row { padding: 15px 0; }
.period { font-size: 16px; font-weight: bold; flex: none; width: 57px; }
.period small { font-weight: 400; color: var(--muted); display: block; font-size: 12px; }
.subject { flex: 1; padding-left: 14px; border-left: 3px solid #a68bee; }
.row:nth-child(3n+2) .subject { border-color: #83bff2; }
.row:nth-child(3n) .subject { border-color: #74d4b6; }
.departure { flex: none; font-weight: 700; font-size: 18px; text-align: right; }
.departure .tag { margin-left: 6px; vertical-align: middle; font-weight: 500; max-width: none; }
.tt-wrap { scrollbar-color: var(--accent) var(--surface-alt); }
.tt-period { position: sticky; left: 0; z-index: 1; }
.tt-meta { max-width: 100%; }
@media (prefers-reduced-motion:no-preference) {
  .view.active { animation: enter .24s ease-out; }
  @keyframes enter { from { opacity: .25; transform: translateY(5px); } }
  .btn, .kpis .card { transition: transform .18s, box-shadow .18s; }
  .kpis .card:hover { transform: translateY(-3px); box-shadow: 0 6px 16px #49398514; }
  .btn:enabled:active { transform: scale(.96); }
}
@media (max-width: 1000px) {
  .topbar { flex-wrap: wrap; padding-top: 10px; }
  .nav { order: 3; width: 100%; justify-content: space-between; }
  .nav button { padding: 12px 6px; }
  .kpis { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .grid-2 { grid-template-columns: minmax(0,1fr); }
  .kpis svg { top: 10px; }
  .campus { height: auto; }
}
@media (max-width: 680px) {
  .app { padding: 12px 10px 36px; }
  .topbar { padding-inline: 10px; }
  .nav { gap: 0; }
  .nav button { flex-direction: column; gap: 4px; font-size: 11px; padding: 8px 1px; }
  .intro { padding: 18px 16px 96px; }
  .date { margin: 4px 0 10px; font-size: 12px; }
  .campus { width: 100%; max-width: 385px; }
  .hero .btn { padding: 7px 10px; }
  .hero, .kpis { margin-bottom: 10px; }
  .card { padding: 14px; }
  .kpis { gap: 8px; }
  .kpis .card { padding: 12px; }
  .kpis svg { width: 27%; top: 7px; right: 3%; }
  .kpi-val { font-size: 21px; max-width: 100%; margin-top: 11px; }
  .row { gap: 6px; }
  .period { width: 45px; font-size: 14px; }
  .subject { padding-left: 8px; }
  .departure .tag { display: block; margin: 2px 0; }
  .alert { flex-direction: column; align-items: flex-start; gap: 4px; }
  .input { font-size: 16px; }
  .tt-table { min-width: 660px; }
}
</style>
</head>
<body>
<header class="topbar">
  <div class="brand"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <h1>成电校园<small>UESTC CAMPUS</small></h1>
  </div>
  <nav class="nav" id="mainNav" role="tablist" aria-label="功能视图">
    <button type="button" role="tab" aria-selected="true" class="active" data-view="today">${icon('today')}今日总览</button>
    <button type="button" role="tab" aria-selected="false" data-view="schedule">${icon('schedule')}课表与考试</button>
    <button type="button" role="tab" aria-selected="false" data-view="power">${icon('power')}电费与一卡通</button>
    <button type="button" role="tab" aria-selected="false" data-view="search">${icon('search')}图书与教师</button>
    <button type="button" role="tab" aria-selected="false" data-view="inbox">${icon('inbox')}消息与校车</button>
  </nav>
  <div class="tools">
    <button class="btn" id="btnTheme" aria-label="深色模式" aria-pressed="false" title="深色模式">${icon('moon')}</button>
    <button class="btn" data-go="inbox" aria-label="校园消息" title="校园消息">${icon('bell')}</button>
    ${icon('cap')}
  </div>
</header>
<div class="app">
  <div class="hero">
    ${campus}
    <div class="intro">
      <strong id="greeting">你好，成电人</strong>
      <div class="date">${icon('schedule')}<span class="num" id="hdrMeta">正在加载校园数据…</span></div>
      <div class="top-actions">
        <button class="btn btn-primary" id="btnSync">${icon('sync')}同步课表</button>
        <button class="btn" id="btnRefresh">${icon('refresh')}刷新数据</button>
      </div>
    </div>
  </div>
  <template id="badges">${badges.join('')}</template>

  <div class="alerts" id="alertsBox"></div>

  <section class="view active" id="view-today">
    <div class="kpis" id="kpiStrip"></div>
    <div class="grid-2">
      <div class="stack">
        <div class="card">
          <div class="section-head">
            <h2>${icon('schedule')}课程安排</h2>
            <div class="days">
              <button class="btn" aria-pressed="true" data-day="today">今天</button>
              <button class="btn" aria-pressed="false" data-day="tomorrow">明天</button>
            </div>
          </div>
          <div class="list lessons" id="todayClassesList"></div>
          <div class="list lessons" id="tomorrowClassesList" hidden></div>
          <div class="foot"><span class="meta" id="todayClassMeta"></span><button class="jump" data-go="schedule">查看周课表 ›</button></div>
        </div>
        <div class="card">
          <div class="section-head">
            <h2>${icon('exam')}近期考试</h2>
            <button class="btn" data-export="exams">${icon('download')}导出考表</button>
          </div>
          <div class="list" id="todayExamsList"></div>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="section-head">
            <h2>${icon('bus')}下一班校车</h2>
            <span class="meta num" id="busNowMeta"></span>
          </div>
          <div class="list" id="todayBusList"></div>
          <div class="foot"><span class="meta" id="busType"></span><button class="jump" data-go="inbox" data-focus="fullBusList">查看班次 ›</button></div>
        </div>
        <div class="card">
          <div class="section-head">
            <h2>${icon('notice')}校园通知</h2>
            <button class="jump" data-go="inbox" data-focus="inboxNoticesList">查看全部 ›</button>
          </div>
          <div class="list" id="todayNoticesList"></div>
        </div>
      </div>
    </div>
  </section>

  <section class="view" id="view-schedule">
    <div class="card">
      <div class="section-head">
        <h2 id="ttHeading">${icon('schedule')}学期周课表</h2>
        <div class="top-actions">
          <button class="btn" id="btnPrevWeek">上一周</button>
          <span class="tag tag-accent num" id="weekIndicator">第 1 周</span>
          <button class="btn" id="btnNextWeek">下一周</button>
          <button class="btn" id="btnThisWeek">本周</button>
          <button class="btn btn-primary" data-export="schedule">${icon('download')}导出课表</button>
        </div>
      </div>
      <div class="drawer" id="courseDrawer"></div>
      <div class="tt-wrap" id="ttContainer"></div>
    </div>
    <div class="card mt-16">
      <div class="section-head">
        <h2>${icon('exam')}全部期末考试安排</h2>
        <button class="btn" data-export="exams">${icon('download')}导出考表</button>
      </div>
      <div class="list" id="allExamsList"></div>
    </div>
  </section>

  <section class="view" id="view-power">
    <div class="grid-2">
      <div class="card">
        <div class="section-head">
          <h2>${icon('power')}宿舍电量变化趋势（30 日）</h2>
          <button class="btn" id="btnQueryPower">立即查电费</button>
        </div>
        <div class="svg-wrap" id="powerChartBox"></div>
        <div class="meta num mt-10" id="powerTrendSummary"></div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="section-head"><h2>${icon('cap')}一卡通实时状态</h2></div>
          <div class="list" id="ecardDetailList"></div>
        </div>
        <div class="card">
          <div class="section-head"><h2>${icon('power')}最近电量采集记录</h2></div>
          <div id="powerHistoryTable"></div>
        </div>
      </div>
    </div>
  </section>

  <section class="view" id="view-search">
    <div class="grid-2">
      <div class="card">
        <div class="section-head">
          <h2>${icon('search')}图书馆 OPAC 馆藏检索</h2>
          <span class="meta" id="libLoanBadge"></span>
        </div>
        <form class="search-bar" id="libSearchForm">
          <input class="input" id="libQuery" aria-label="书名、作者或关键词" placeholder="输入书名、作者或关键词，例如：信号与系统">
          <button class="btn btn-primary" type="submit">检索</button>
        </form>
        <div class="drawer" id="libDetailDrawer"></div>
        <div class="list" id="libResults"></div>
      </div>
      <div class="card">
        <div class="section-head"><h2>${icon('cap')}成电教师主页检索</h2></div>
        <form class="search-bar" id="teacherSearchForm">
          <input class="input" id="teacherQuery" aria-label="教师姓名" placeholder="输入教师姓名，例如：张">
          <button class="btn btn-primary" type="submit">查找</button>
        </form>
        <div class="list" id="teacherResults"></div>
      </div>
    </div>
  </section>

  <section class="view" id="view-inbox">
    <div class="grid-2">
      <div class="stack">
        <div class="card">
          <div class="section-head">
            <h2>${icon('inbox')}企业微信与移动校园群发</h2>
            <span class="meta" id="inboxSummaryMeta"></span>
          </div>
          <div class="list" id="inboxMessagesList"></div>
        </div>
        <div class="card">
          <div class="section-head"><h2>${icon('notice')}校内通知公告</h2></div>
          <div class="list" id="inboxNoticesList"></div>
        </div>
      </div>
      <div class="card">
        <div class="section-head"><h2>${icon('bus')}清水河与沙河班车时刻</h2></div>
        <div class="list" id="fullBusList"></div>
      </div>
    </div>
  </section>
</div>
<dialog id="exportDialog" aria-labelledby="exportTitle" class="card">
  <div class="section-head"><h2 id="exportTitle">导出日程</h2><button class="btn" id="cancelExport">取消</button></div>
  <button class="btn" data-format="ics">${icon('schedule')}日历（.ics）<small>Apple 日历、Google 日历、Outlook</small></button>
  <button class="btn" data-format="xlsx">${icon('exam')}Excel（.xlsx）<small>按日期、日程和地点筛选</small></button>
  <div role="status" id="exportStatus"></div>
</dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script nonce="${nonce}">
${bootstrapCode}
(function() {
  'use strict';

  const PERIODS = [
    ['1', '08:30'], ['2', '09:20'], ['3', '10:20'], ['4', '11:10'],
    ['5', '14:30'], ['6', '15:20'], ['7', '16:20'], ['8', '17:10'],
    ['9', '19:30'], ['10', '20:20'], ['11', '21:10'], ['12', '22:00'],
  ];
  const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const state = {
    brief: null,
    courses: [],
    exams: [],
    powerTrend: null,
    powerHistory: [],
    selectedWeek: 1,
    currentWeek: null,
    maxWeek: 20,
    isStatic: Boolean(window.__UESTC_STATIC__),
  };

  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'className') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'onclick') node.addEventListener('click', v);
        else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
        else if (ch) node.appendChild(ch);
      }
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  let toastTimer = null;
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  async function apiGet(path) {
    const resp = await fetch(path, { credentials: 'same-origin' });
    const j = await resp.json();
    if (!resp.ok || !j.ok) {
      throw new Error((j.error && j.error.message) || ('HTTP ' + resp.status));
    }
    return j.data;
  }

  async function apiPost(path, body) {
    const resp = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Uestc-Ui': '1' },
      body: JSON.stringify(body || {}),
    });
    const j = await resp.json();
    if (!resp.ok || !j.ok) {
      throw new Error((j.error && j.error.message) || ('HTTP ' + resp.status));
    }
    return j.data;
  }

  function isSafeCampusUrl(raw) {
    if (typeof raw !== 'string' || !raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol !== 'https:' || u.username || u.password) return false;
      const host = u.hostname.toLowerCase();
      if (!host || host.includes('..') || host.startsWith('.') || host.endsWith('.')) return false;
      return host === 'uestc.edu.cn' || host.endsWith('.uestc.edu.cn');
    } catch {
      return false;
    }
  }

  function hashColorClass(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    return 'c' + ((Math.abs(h) % 6) + 1);
  }

  function renderHeaderAndAlerts() {
    const b = state.brief;
    if (!b) return;
    const hour = Number(b.beijingTime.split(':')[0]);
    const greeting = hour < 6 ? '凌晨好' : hour < 11 ? '上午好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    document.getElementById('greeting').textContent = greeting + '，成电人';
    const parts = [b.beijingDate.replace('-', '年').replace('-', '月') + '日  ' + b.weekdayLabel];
    if (b.term && b.term.currentWeek) {
      parts.push('第 ' + b.term.currentWeek + ' 周');
    }
    document.getElementById('ttHeading').title = b.term ? b.term.academicYear + ' ' + b.term.semester : '';
    document.querySelector('.tools').title = b.principal ? '账号 ' + b.principal : '';
    if (state.isStatic) parts.push('离线快照');
    document.getElementById('hdrMeta').textContent = parts.join(' · ');

    const box = document.getElementById('alertsBox');
    clear(box);
    for (const a of (b.alerts || [])) {
      const cls = a.level === 'danger' ? 'alert alert-danger' : a.level === 'warn' ? 'alert alert-warn' : 'alert alert-info';
      box.appendChild(el('div', { className: cls }, [
        el('strong', { text: a.title }),
        el('span', { text: a.detail }),
      ]));
    }
  }

  function renderKpis() {
    const b = state.brief;
    const strip = document.getElementById('kpiStrip');
    clear(strip);
    if (!b) return;

    const pwrVal = b.power ? (b.power.remainingEnergyKwh.toFixed(1) + ' 度') : '暂无';
    const pwrSub = b.power
      ? ('¥' + b.power.remainingMoneyCny.toFixed(2) + (b.power.estimatedDaysRemaining !== null ? (' · 约可用 ' + b.power.estimatedDaysRemaining + ' 天') : (' · 宿舍 ' + b.power.roomName)))
      : '登录后自动采集';

    const cardVal = b.ecard && b.ecard.balanceCny !== undefined ? (b.ecard.balanceCny.toFixed(2) + ' 元') : '暂无';
    const cardSub = b.ecard ? ('卡状态：' + (b.ecard.statusText || '未知')) : '需统一身份认证';

    const nextExam = (b.upcomingExams || [])[0];
    const examVal = !b.cacheStatus.hasExams ? '—' : nextExam && nextExam.daysLeft !== null ? (nextExam.daysLeft === 0 ? '今天' : nextExam.daysLeft + ' 天后') : (b.upcomingExams.length + ' 场');
    const examSub = nextExam ? (nextExam.courseName + ' · ' + nextExam.date) : b.cacheStatus.hasExams ? '暂无未考科目' : '考表未同步';

    const inboxVal = b.inbox ? (b.inbox.unreadMessages + ' 条') : '暂无';
    const inboxSub = b.inbox
      ? ('邮件未读 ' + b.inbox.unreadEmails + ' · 待办 ' + b.inbox.todoCount + (b.loans ? ' · 在借 ' + b.loans.currentLoanCount : ''))
      : '需融合门户会话';

    const cards = [
      ['宿舍剩余电量', pwrVal, pwrSub, 'power'],
      ['一卡通余额', cardVal, cardSub, 'power'],
      ['最近考试', examVal, examSub, 'schedule'],
      ['未读消息', inboxVal, inboxSub, 'inbox'],
    ];
    const art = document.getElementById('badges').content.children;
    cards.forEach(([label, val, sub, target], i) => {
      const [number, unit] = val.split(' ');
      strip.appendChild(el('button', { className: 'card', 'data-go': target,
        'data-focus': i === 2 ? 'allExamsList' : null }, [
        art[i].cloneNode(true),
        el('span', { className: 'kpi-label', text: label }),
        el('span', { className: 'kpi-val num' }, [number, el('small', { text: unit || '' })]),
        el('span', { className: 'kpi-sub num', text: sub }),
      ]));
    });
  }

  function renderClassList(container, items, emptyText) {
    clear(container);
    if (!items || items.length === 0) {
      container.appendChild(el('div', { className: 'empty', text: emptyText }));
      return;
    }
    for (const c of items) {
      const badge = c.status === 'ongoing'
        ? el('span', { className: 'tag tag-accent', text: '上课中' })
        : c.status === 'finished'
          ? el('span', { className: 'tag', text: '已结束' })
          : el('span', { className: 'tag tag-ok num', text: '第 ' + c.startSection + '–' + c.endSection + ' 节' });
      container.appendChild(el('div', { className: 'row' }, [
        el('div', { className: 'period num' }, [c.startTime, el('small', { text: c.endTime })]),
        el('div', { className: 'subject' }, [
          el('div', { className: 'row-title', text: c.courseName }),
          el('div', { className: 'row-sub num', text: (c.room || '待定') + ' · ' + (c.teacher || '未知教师') }),
        ]),
        badge,
      ]));
    }
  }

  function renderExamsList(container, exams) {
    clear(container);
    if (!exams || exams.length === 0) {
      container.appendChild(el('div', { className: 'empty', text: state.brief.cacheStatus.hasExams ? '暂无考试安排。' : missingCache('考表') }));
      return;
    }
    for (const ex of exams) {
      const hasDays = typeof ex.daysLeft === 'number';
      const tagCls = hasDays && ex.daysLeft <= 7 ? 'tag tag-warn num' : 'tag num';
      const tagText = hasDays
        ? (ex.daysLeft === 0 ? '今天' : (ex.daysLeft > 0 ? (ex.daysLeft + ' 天后') : '已结束'))
        : (ex.status || ex.date || '待定');
      container.appendChild(el('div', { className: 'row' }, [
        el('div', null, [
          el('div', { className: 'row-title', text: ex.courseName }),
          el('div', { className: 'row-sub num', text: ex.date + ' ' + ex.timeRange + ' · ' + ex.address + (ex.seat ? ('（座位 ' + ex.seat + '）') : '') }),
        ]),
        el('span', { className: tagCls, text: tagText }),
      ]));
    }
  }

  function renderBusList(container, departures) {
    clear(container);
    if (!departures || departures.length === 0) {
      container.appendChild(el('div', { className: 'empty', text: '暂无班车时刻信息' }));
      return;
    }
    for (const d of departures) {
      const tag = d.nextTime
        ? el('div', { className: 'departure num' }, [
            d.nextTime, el('span', { className: 'tag tag-ok', text: d.minutesUntil + ' 分钟后' }),
          ])
        : el('span', { className: 'tag', text: '今日班次已结束' });
      const nextSub = d.upcoming.length
        ? ('后续班次：' + d.upcoming.join(' / '))
        : (d.nextDayFirst
          ? ('明日首班（' + (d.nextDayType === 'weekday' ? '工作日' : '周末') + '）：' + d.nextDayFirst)
          : '明日首班请参考企业微信校车预约');
      container.appendChild(el('div', { className: 'row' }, [
        el('div', null, [
          el('div', { className: 'row-title', text: d.routeName }),
          el('div', { className: 'row-sub', text: d.boardingPoint }),
          container.id === 'todayBusList' && d.nextTime ? null : el('div', { className: 'row-sub num', text: nextSub }),
        ]),
        tag,
      ]));
    }
  }

  function missingCache(name) {
    return state.isStatic ? '离线快照未包含' + name + '。' : name + '尚未加载，请点击「同步课表」。';
  }

  function selectDay(day) {
    const b = state.brief;
    for (const button of document.querySelectorAll('[data-day]')) {
      const active = day === button.dataset.day;
      button.setAttribute('aria-pressed', String(active));
      document.getElementById(button.dataset.day + 'ClassesList').hidden = !active;
    }
    const count = document.getElementById('todayClassMeta');
    const week = day === 'today' ? b?.term?.currentWeek : b?.tomorrowWeek;
    count.textContent = b?.cacheStatus.hasSchedule && week
      ? (day === 'today' ? '今天' : '明天') + ' · ' + b[day + 'Classes'].length + ' 次课' : '';
  }

  function renderTodayView() {
    const b = state.brief;
    if (!b) return;
    for (const day of ['today', 'tomorrow']) {
      const empty = !b.cacheStatus.hasSchedule ? missingCache('课表')
        : !(day === 'today' ? b.term?.currentWeek : b.tomorrowWeek) ? '当前日期不在已知教学周内。'
        : (day === 'today' ? '今天' : '明天') + '没有排课。';
      renderClassList(document.getElementById(day + 'ClassesList'), b[day + 'Classes'], empty);
    }
    selectDay(document.querySelector('[data-day][aria-pressed="true"]').dataset.day);
    renderExamsList(document.getElementById('todayExamsList'), b.upcomingExams);
    const fullExams = state.exams && state.exams.length > 0 ? state.exams : b.upcomingExams;
    renderExamsList(document.getElementById('allExamsList'), fullExams);

    document.getElementById('busNowMeta').textContent = '截至 ' + b.nextBus.nowBeijing;
    document.getElementById('busType').textContent = b.nextBus.dayType === 'weekday' ? '工作日班次' : '周末班次';
    renderBusList(document.getElementById('todayBusList'), b.nextBus.departures);
    renderBusList(document.getElementById('fullBusList'), b.nextBus.departures);

    const notices = b.notices || [];
    const todayNotices = document.getElementById('todayNoticesList');
    clear(todayNotices);
    if (notices.length === 0) {
      todayNotices.appendChild(el('div', { className: 'empty', text: '暂无校内通知数据。' }));
    } else {
      for (const n of notices.slice(0, 5)) {
        todayNotices.appendChild(el('div', { className: 'row' }, [
          el('div', null, [
            el('div', { className: 'row-title', text: n.title }),
            el('div', { className: 'row-sub num', text: n.publishTime }),
          ]),
          n.isTop ? el('span', { className: 'tag tag-accent', text: '置顶' }) : null,
        ]));
      }
    }
    document.getElementById('libLoanBadge').textContent = b.loans ? ('当前在借 ' + b.loans.currentLoanCount + ' 册') : '';
  }

  function renderTimetable() {
    const week = state.selectedWeek;
    const isCurWeek = state.currentWeek !== null && week === state.currentWeek;
    document.getElementById('weekIndicator').textContent = '第 ' + week + ' 周' + (isCurWeek ? '（本周）' : '');
    const wrap = document.getElementById('ttContainer');
    clear(wrap);
    if (!state.brief) return;
    if (!state.courses || state.courses.length === 0) {
      wrap.appendChild(el('div', { className: 'empty', text: state.brief.cacheStatus.hasSchedule ? '课表中没有课程。' : missingCache('课表') }));
      return;
    }

    // 按天收集本周课程并合并重叠区间，杜绝同节冲突丢课或 rowspan 错列
    const dayRaw = Array.from({ length: 8 }, () => []);
    for (const c of state.courses) {
      if (!Array.isArray(c.weeks) || !c.weeks.includes(week)) continue;
      for (const slot of (c.slots || [])) {
        const d = slot.dayOfWeek;
        const s = slot.startSection;
        const e = Math.min(12, Math.max(s, slot.endSection));
        if (d < 1 || d > 7 || s < 1 || s > 12) continue;
        dayRaw[d].push({ course: c, start: s, end: e });
      }
    }

    const grid = Array.from({ length: 8 }, () => Array(13).fill(null));
    const covered = Array.from({ length: 8 }, () => Array(13).fill(false));
    for (let d = 1; d <= 7; d++) {
      const list = dayRaw[d];
      list.sort((a, b) => a.start - b.start || b.end - a.end);
      const groups = [];
      for (const item of list) {
        const prev = groups.length > 0 ? groups[groups.length - 1] : null;
        if (prev && item.start <= prev.end) {
          prev.end = Math.max(prev.end, item.end);
          prev.items.push(item);
        } else {
          groups.push({ start: item.start, end: item.end, items: [item] });
        }
      }
      for (const g of groups) {
        grid[d][g.start] = { span: g.end - g.start + 1, items: g.items };
        for (let k = g.start; k <= g.end; k++) covered[d][k] = true;
      }
    }

    const todayDow = state.brief ? state.brief.dayOfWeek : -1;
    const table = el('table', { className: 'tt-table' });
    const thead = el('thead');
    const htr = el('tr');
    htr.appendChild(el('th', { className: 'tt-period', text: '节次' }));
    for (let d = 1; d <= 7; d++) {
      const isTodayCol = isCurWeek && d === todayDow;
      htr.appendChild(el('th', { className: isTodayCol ? 'today-col' : '', text: DAYS[d - 1] + (isTodayCol ? ' · 今天' : '') }));
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (let sec = 1; sec <= 12; sec++) {
      const tr = el('tr');
      const p = PERIODS[sec - 1];
      tr.appendChild(el('td', { className: 'tt-period num' }, [
        el('div', { text: '第' + p[0] + '节' }),
        el('div', { className: 'meta', text: p[1] }),
      ]));
      for (let d = 1; d <= 7; d++) {
        const entry = grid[d][sec];
        if (entry) {
          const td = el('td', { className: 'tt-cell', rowspan: entry.span });
          const stack = el('div', { className: 'tt-stack' });
          const hasConflict = entry.items.length > 1;
          for (const item of entry.items) {
            const c = item.course;
            const fullTip = c.courseName + ' · 第' + item.start + '-' + item.end + '节 · ' + (c.room || '待定') + (c.teacher ? (' · ' + c.teacher) : '');
            const block = el('button', {
              type: 'button',
              title: fullTip,
              className: 'tt-block ' + hashColorClass(c.courseName),
              onclick: () => showCourseDetail(c, d, item.start, item.end),
            }, [
              hasConflict ? el('span', { className: 'tt-conflict-badge', text: '冲突 · 第' + item.start + '-' + item.end + '节' }) : null,
              el('div', { className: 'tt-name', text: c.courseName }),
              el('div', { className: 'tt-meta', text: c.room || '教室待定' }),
              el('div', { className: 'tt-meta', text: c.teacher || '' }),
            ]);
            stack.appendChild(block);
          }
          td.appendChild(stack);
          tr.appendChild(td);
        } else if (!covered[d][sec]) {
          tr.appendChild(el('td', { className: 'tt-cell' }));
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function showCourseDetail(c, day, s, e) {
    const drawer = document.getElementById('courseDrawer');
    clear(drawer);
    drawer.classList.add('show');
    drawer.appendChild(el('div', { className: 'section-head' }, [
      el('strong', { text: c.courseName + (c.courseId ? ('（' + c.courseId + '）') : '') }),
      el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }),
    ]));
    drawer.appendChild(el('div', { className: 'meta num', text: '时间：' + DAYS[day - 1] + ' 第' + s + '-' + e + '节 · 教室：' + (c.room || '待定') + ' · 教师：' + (c.teacher || '未知') + ' · 周次：' + (c.weeksText || c.weeks.join(',')) }));
    drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderPowerView() {
    const chartBox = document.getElementById('powerChartBox');
    const summaryEl = document.getElementById('powerTrendSummary');
    clear(chartBox);

    const trend = state.powerTrend;
    const pts = trend && trend.dailyPoints ? trend.dailyPoints : [];
    if (pts.length === 0) {
      chartBox.appendChild(el('div', { className: 'empty', text: '尚无历史电费记录。' }));
      summaryEl.textContent = '';
    } else {
      const W = Math.min(640, Math.max(300, window.innerWidth - 64)), H = 228, padL = 56, padR = 28, padT = 22, padB = 34;
      const vals = pts.map((p) => p.remainingEnergyKwh);
      const rawMin = Math.min(...vals);
      const rawMax = Math.max(...vals);
      const minV = rawMin >= 0 ? Math.max(0, Math.floor(rawMin * 0.9)) : Math.floor(rawMin * 1.1 - 2);
      const maxV = Math.ceil(Math.max(rawMax, minV + 10) * 1.05);
      const spanV = Math.max(1, maxV - minV);
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

      // Horizontal grid lines (3 ticks)
      for (let i = 0; i <= 2; i++) {
        const y = padT + (plotH * i) / 2;
        const val = maxV - (spanV * i) / 2;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', String(padL));
        line.setAttribute('x2', String(W - padR));
        line.setAttribute('y1', String(y));
        line.setAttribute('y2', String(y));
        line.setAttribute('stroke', 'var(--border)');
        line.setAttribute('stroke-width', '1');
        svg.appendChild(line);

        const txt = document.createElementNS(svgNS, 'text');
        txt.setAttribute('x', String(padL - 8));
        txt.setAttribute('y', String(y + 4));
        txt.setAttribute('text-anchor', 'end');
        txt.setAttribute('fill', 'var(--muted)');
        txt.setAttribute('font-size', '12');
        txt.textContent = val.toFixed(0);
        svg.appendChild(txt);
      }

      const coords = pts.map((p, idx) => {
        const x = pts.length === 1 ? padL + plotW / 2 : padL + (plotW * idx) / (pts.length - 1);
        const y = padT + plotH - ((p.remainingEnergyKwh - minV) / spanV) * plotH;
        return { x, y, p };
      });

      if (coords.length > 1) {
        const poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', 'var(--accent)');
        poly.setAttribute('stroke-width', '2');
        poly.setAttribute('points', coords.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' '));
        svg.appendChild(poly);
      }

      // 挑选 X 轴日期标签索引，确保相邻标签中心间距 >= 54px，杜绝尾部碰撞
      const minLabelGap = 54;
      const pickedIdx = [];
      for (let idx = 0; idx < coords.length; idx++) {
        if (pickedIdx.length === 0) {
          pickedIdx.push(idx);
          continue;
        }
        const prevIdx = pickedIdx[pickedIdx.length - 1];
        if (idx === coords.length - 1) {
          if (coords[idx].x - coords[prevIdx].x < minLabelGap && pickedIdx.length > 1) {
            pickedIdx.pop();
          }
          if (coords[idx].x - coords[pickedIdx[pickedIdx.length - 1]].x >= 38) {
            pickedIdx.push(idx);
          }
        } else if (coords[idx].x - coords[prevIdx].x >= minLabelGap) {
          pickedIdx.push(idx);
        }
      }
      const pickedSet = new Set(pickedIdx);

      coords.forEach((c, idx) => {
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', c.x.toFixed(1));
        dot.setAttribute('cy', c.y.toFixed(1));
        dot.setAttribute('r', '4');
        dot.setAttribute('fill', c.p.recharged ? 'var(--ok)' : 'var(--accent)');
        const title = document.createElementNS(svgNS, 'title');
        title.textContent = c.p.date + '：' + c.p.remainingEnergyKwh + ' 度 / ¥' + c.p.remainingMoneyCny + (c.p.recharged ? '（充值）' : '');
        dot.appendChild(title);
        svg.appendChild(dot);

        if (pickedSet.has(idx)) {
          const xlbl = document.createElementNS(svgNS, 'text');
          xlbl.setAttribute('x', c.x.toFixed(1));
          xlbl.setAttribute('y', String(H - 10));
          xlbl.setAttribute('text-anchor', 'middle');
          xlbl.setAttribute('fill', 'var(--muted)');
          xlbl.setAttribute('font-size', '12');
          xlbl.textContent = c.p.date.slice(5);
          svg.appendChild(xlbl);
        }
      });

      chartBox.appendChild(svg);
      summaryEl.textContent =
        '宿舍 ' + trend.roomName +
        ' · 采集 ' + trend.sampleCount + ' 次' +
        ' · 日均消耗 ' + (trend.avgDailyEnergyKwh !== null ? (trend.avgDailyEnergyKwh + ' 度') : '待多日数据') +
        ' · 预计可用 ' + (trend.estimatedDaysRemaining !== null ? (trend.estimatedDaysRemaining + ' 天') : '待估算');
    }

    // Ecard detail
    const ecBox = document.getElementById('ecardDetailList');
    clear(ecBox);
    const ec = state.brief && state.brief.ecard;
    if (!ec) {
      ecBox.appendChild(el('div', { className: 'empty', text: '暂未获取到一卡通信息。' }));
    } else {
      const pairs = [
        ['当前余额', ec.balanceCny !== undefined ? ('¥ ' + ec.balanceCny.toFixed(2)) : '-'],
        ['卡状态', ec.statusText || '-'],
        ['卡号', ec.cardNo || '-'],
        ['有效期', ec.validUntil || '-'],
      ];
      for (const [k, v] of pairs) {
        ecBox.appendChild(el('div', { className: 'row' }, [
          el('span', { className: 'meta', text: k }),
          el('span', { className: 'row-title num', text: v }),
        ]));
      }
    }

    // Power history table
    const histBox = document.getElementById('powerHistoryTable');
    clear(histBox);
    const snaps = (state.powerHistory || []).slice(-8).reverse();
    if (snaps.length === 0) {
      histBox.appendChild(el('div', { className: 'empty', text: '暂无历史记录。' }));
    } else {
      const tbl = el('table', { className: 'data-table num' });
      tbl.appendChild(el('thead', null, [
        el('tr', null, [el('th', { text: '日期' }), el('th', { text: '剩余电量' }), el('th', { text: '余额' })]),
      ]));
      const tb = el('tbody');
      for (const s of snaps) {
        tb.appendChild(el('tr', null, [
          el('td', { text: s.date }),
          el('td', { text: s.remainingEnergy.toFixed(2) + ' 度' }),
          el('td', { text: '¥ ' + s.remainingMoney.toFixed(2) }),
        ]));
      }
      tbl.appendChild(tb);
      histBox.appendChild(tbl);
    }
  }

  function renderInboxView() {
    const b = state.brief;
    if (!b) return;
    const msgBox = document.getElementById('inboxMessagesList');
    clear(msgBox);
    const inbox = b.inbox;
    document.getElementById('inboxSummaryMeta').textContent = inbox
      ? ('未读邮件 ' + inbox.unreadEmails + ' · 大厅待办 ' + inbox.todoCount + ' · 群发 ' + inbox.messageTotal)
      : '';
    if (!inbox || inbox.messages.length === 0) {
      msgBox.appendChild(el('div', { className: 'empty', text: '暂无群发消息。' }));
    } else {
      for (const m of inbox.messages) {
        msgBox.appendChild(el('div', { className: 'row' }, [
          el('div', null, [
            el('div', { className: 'row-title', text: m.title }),
            el('div', { className: 'row-sub num', text: (m.sourceName || '校园通知') + ' · ' + m.time }),
          ]),
          el('span', { className: m.hasRead ? 'tag' : 'tag tag-accent', text: m.hasRead ? '已读' : '未读' }),
        ]));
      }
    }

    const nBox = document.getElementById('inboxNoticesList');
    clear(nBox);
    for (const n of (b.notices || [])) {
      nBox.appendChild(el('div', { className: 'row' }, [
        el('div', null, [
          el('div', { className: 'row-title', text: n.title }),
          el('div', { className: 'row-sub num', text: n.publishTime }),
        ]),
      ]));
    }
    if (!b.notices || b.notices.length === 0) {
      nBox.appendChild(el('div', { className: 'empty', text: '暂无校内公告。' }));
    }
  }

  function renderAll() {
    renderHeaderAndAlerts();
    renderKpis();
    renderTodayView();
    renderTimetable();
    renderPowerView();
    renderInboxView();
  }

  function computeMaxWeek() {
    let m = 20;
    if (typeof state.currentWeek === 'number' && state.currentWeek > m) m = state.currentWeek;
    for (const c of (state.courses || [])) {
      for (const w of (c.weeks || [])) {
        if (typeof w === 'number' && w > m) m = w;
      }
    }
    return m;
  }

  function applyStaticModeLocks() {
    const tip = '离线静态快照不支持实时网络操作，请启动本地控制台 uestc ui 使用';
    for (const id of ['btnRefresh', 'btnSync', 'btnQueryPower']) {
      const b = document.getElementById(id);
      if (b) { b.disabled = true; b.title = tip; }
    }
    for (const id of ['libQuery', 'teacherQuery']) {
      const inp = document.getElementById(id);
      if (inp) { inp.disabled = true; inp.placeholder = '离线快照不支持实时检索'; }
    }
    document.querySelectorAll('#libSearchForm button, #teacherSearchForm button').forEach((btn) => {
      btn.disabled = true;
      btn.title = tip;
    });
    document.querySelectorAll('[data-export]').forEach((button) => {
      button.disabled = true;
      button.title = tip;
    });
  }

  const dialog = document.getElementById('exportDialog');
  const status = document.getElementById('exportStatus');
  const choices = dialog.querySelectorAll('[data-format]');
  let pendingDownload;
  document.querySelectorAll('[data-export]').forEach((button) => {
    button.addEventListener('click', () => {
      dialog.dataset.kind = button.dataset.export;
      document.getElementById('exportTitle').textContent = button.textContent + ' · 选择格式';
      status.textContent = '';
      dialog.showModal();
    });
  });
  document.getElementById('cancelExport').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => pendingDownload?.abort());
  choices.forEach((button) => button.addEventListener('click', async () => {
    if (state.isStatic || pendingDownload) return;
    const kind = dialog.dataset.kind;
    const format = button.dataset.format;
    pendingDownload = new AbortController();
    choices.forEach((b) => b.disabled = true);
    status.textContent = '正在生成文件…';
    try {
      const response = await fetch('/api/' + format + '/' + kind, { signal: pendingDownload.signal });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.error?.message || 'HTTP ' + response.status);
      }
      const mime = format === 'ics' ? 'text/calendar' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      if (response.headers.get('content-type')?.split(';')[0] !== mime) throw new Error('文件格式异常，请重新打开控制台');
      const blob = await response.blob();
      if (!dialog.open) return;
      const link = el('a', { href: URL.createObjectURL(blob), download: 'uestc-' + kind + '.' + format });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      dialog.close();
      const skipped = Number(response.headers.get('X-Skipped-Events'));
      if (skipped) showToast('已跳过 ' + skipped + ' 条日期或时间不明的考试');
    } catch (err) {
      if (err.name !== 'AbortError') status.textContent = '导出失败：' + err.message;
    } finally {
      pendingDownload = null;
      choices.forEach((b) => b.disabled = false);
    }
  }));

  function lockActions(locked) {
    for (const id of ['btnRefresh', 'btnSync', 'btnQueryPower']) {
      document.getElementById(id).disabled = state.isStatic || locked;
    }
  }

  async function loadDashboard() {
    if (state.isStatic) {
      const s = window.__UESTC_STATIC__;
      state.brief = s.brief;
      state.courses = (s.cache && s.cache.schedule && s.cache.schedule.courses) || [];
      state.exams = (s.cache && s.cache.exams && s.cache.exams.exams) || [];
      state.powerTrend = s.powerTrend;
      state.powerHistory = s.powerHistory || [];
      state.currentWeek = (s.brief.term && s.brief.term.currentWeek) || null;
      state.maxWeek = computeMaxWeek();
      state.selectedWeek = state.currentWeek || 1;
      document.getElementById('btnThisWeek').disabled = state.currentWeek === null;
      applyStaticModeLocks();
      renderAll();
      return true;
    }
    try {
      const data = await apiGet('/api/dashboard');
      state.brief = data.brief;
      state.courses = data.courses || [];
      state.exams = data.exams || [];
      state.powerTrend = data.powerTrend || null;
      state.powerHistory = data.powerHistory || [];
      state.currentWeek = (data.brief.term && data.brief.term.currentWeek) || null;
      state.maxWeek = computeMaxWeek();
      state.selectedWeek = state.currentWeek || 1;
      const btnThisWeek = document.getElementById('btnThisWeek');
      if (btnThisWeek) btnThisWeek.disabled = state.currentWeek === null;
      renderAll();
      return true;
    } catch (err) {
      if (!state.brief) document.getElementById('hdrMeta').textContent = '加载失败，请刷新重试';
      showToast('加载失败：' + err.message);
      return false;
    }
  }

  document.querySelector('.days').addEventListener('click', (ev) => {
    const day = ev.target.closest('[data-day]')?.dataset.day;
    if (day) selectDay(day);
  });

  document.addEventListener('click', (ev) => {
    const jump = ev.target.closest('[data-go]');
    if (!jump) return;
    const tab = document.querySelector('[data-view="' + jump.dataset.go + '"]');
    tab.click();
    tab.focus({ preventScroll: true });
    const section = document.getElementById(jump.dataset.focus)?.closest('.card');
    (section || document.querySelector('.view.active')).scrollIntoView({ block: 'start' });
  });

  // Navigation
  document.getElementById('mainNav').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-view]');
    if (!btn) return;
    const target = btn.getAttribute('data-view');
    document.querySelectorAll('#mainNav button').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + target));
  });

  // Week switcher
  function switchWeek(nextWeek) {
    state.selectedWeek = nextWeek;
    document.getElementById('courseDrawer').classList.remove('show');
    renderTimetable();
  }
  document.getElementById('btnPrevWeek').addEventListener('click', () => {
    switchWeek(Math.max(1, state.selectedWeek - 1));
  });
  document.getElementById('btnNextWeek').addEventListener('click', () => {
    switchWeek(Math.min(state.maxWeek, state.selectedWeek + 1));
  });
  document.getElementById('btnThisWeek').addEventListener('click', () => {
    if (state.currentWeek !== null) switchWeek(state.currentWeek);
  });

  // Escape closes open drawers
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      document.getElementById('courseDrawer').classList.remove('show');
      document.getElementById('libDetailDrawer').classList.remove('show');
    }
  });

  // Theme toggle
  const btnTheme = document.getElementById('btnTheme');
  btnTheme.addEventListener('click', () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    btnTheme.setAttribute('aria-pressed', String(!dark));
  });

  // Refresh & Sync
  document.getElementById('btnRefresh').addEventListener('click', async () => {
    lockActions(true);
    showToast('正在刷新实时数据...');
    try {
      const ok = await loadDashboard();
      if (ok) showToast('数据已更新');
    } finally {
      lockActions(false);
    }
  });
  document.getElementById('btnSync').addEventListener('click', async () => {
    lockActions(true);
    showToast('正在经 WebVPN 同步学期、课表与考表...');
    try {
      const res = await apiPost('/api/eams/sync', {});
      if (!(await loadDashboard())) return;
      if (res.warnings && res.warnings.length > 0) {
        showToast('同步部分完成（课表 ' + res.coursesSynced + '，考表 ' + res.examsSynced + '）：' + res.warnings[0]);
      } else {
        showToast('同步完成：课表 ' + res.coursesSynced + ' 条，考表 ' + res.examsSynced + ' 场');
      }
    } catch (err) {
      showToast('同步失败：' + err.message);
    } finally {
      lockActions(false);
    }
  });
  document.getElementById('btnQueryPower').addEventListener('click', async () => {
    lockActions(true);
    showToast('正在查询最新电费...');
    try {
      const p = await apiPost('/api/power/query', {});
      if (!(await loadDashboard())) return;
      showToast('已更新：' + p.remainingEnergyKwh + ' 度 / ¥' + p.remainingMoneyCny);
    } catch (err) {
      showToast('查询失败：' + err.message);
    } finally {
      lockActions(false);
    }
  });

  // Library OPAC search
  document.getElementById('libSearchForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (state.isStatic) return showToast('离线快照不支持实时检索');
    const q = document.getElementById('libQuery').value.trim();
    if (!q) return;
    const box = document.getElementById('libResults');
    clear(box);
    box.appendChild(el('div', { className: 'empty', text: '正在检索成电图书馆 OPAC...' }));
    try {
      const res = await apiGet('/api/lib/search?q=' + encodeURIComponent(q) + '&limit=10');
      clear(box);
      if (!res.results || res.results.length === 0) {
        box.appendChild(el('div', { className: 'empty', text: '未找到相关馆藏书目。' }));
        return;
      }
      for (const book of res.results) {
        box.appendChild(el('div', { className: 'row' }, [
          el('div', null, [
            el('div', { className: 'row-title', text: book.title }),
            el('div', { className: 'row-sub num', text: [book.author, book.publisher, book.publishYear, book.callClassNo].filter(Boolean).join(' · ') }),
          ]),
          el('button', {
            className: 'btn',
            text: '馆藏(' + book.physicalCount + ')',
            onclick: () => loadBookDetail(book.recordId),
          }),
        ]));
      }
    } catch (err) {
      clear(box);
      box.appendChild(el('div', { className: 'empty', text: '检索失败：' + err.message }));
    }
  });

  async function loadBookDetail(recordId) {
    const drawer = document.getElementById('libDetailDrawer');
    clear(drawer);
    drawer.classList.add('show');
    drawer.appendChild(el('div', { className: 'meta', text: '正在查询清水河/沙河馆藏架位与在架状态...' }));
    drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    try {
      const d = await apiGet('/api/lib/detail?id=' + encodeURIComponent(recordId));
      clear(drawer);
      drawer.appendChild(el('div', { className: 'section-head' }, [
        el('strong', { text: d.title }),
        el('button', { className: 'btn', text: '关闭', onclick: () => drawer.classList.remove('show') }),
      ]));
      drawer.appendChild(el('div', { className: 'meta num', text: '总馆藏 ' + d.totalHoldings + ' 册 · 当前在架 ' + d.availableHoldings + ' 册' }));
      const list = el('div', { className: 'list mt-8' });
      for (const h of d.holdings) {
        list.appendChild(el('div', { className: 'row' }, [
          el('div', null, [
            el('div', { className: 'row-title num', text: h.callNo + ' · ' + h.location }),
            el('div', { className: 'row-sub num', text: h.campus + ' · 条码 ' + h.barcode }),
          ]),
          el('span', { className: h.available ? 'tag tag-ok' : 'tag', text: h.status }),
        ]));
      }
      if (d.holdings.length === 0) {
        list.appendChild(el('div', { className: 'empty', text: '暂无纸本单册记录。' }));
      }
      drawer.appendChild(list);
    } catch (err) {
      clear(drawer);
      drawer.appendChild(el('div', { className: 'empty', text: '获取详情失败：' + err.message }));
    }
  }

  // Teacher search
  document.getElementById('teacherSearchForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (state.isStatic) return showToast('离线快照不支持实时检索');
    const q = document.getElementById('teacherQuery').value.trim();
    if (!q) return;
    const box = document.getElementById('teacherResults');
    clear(box);
    box.appendChild(el('div', { className: 'empty', text: '正在检索成电教师主页...' }));
    try {
      const res = await apiGet('/api/teacher/search?q=' + encodeURIComponent(q) + '&limit=15');
      clear(box);
      if (!res.teachers || res.teachers.length === 0) {
        box.appendChild(el('div', { className: 'empty', text: '未找到已开通教师主页的匹配结果。' }));
        return;
      }
      for (const t of res.teachers) {
        const right = isSafeCampusUrl(t.homepageUrl)
          ? el('a', { className: 'btn', href: t.homepageUrl, target: '_blank', rel: 'noopener noreferrer', text: '访问主页' })
          : el('span', { className: 'meta', text: '无链接' });
        box.appendChild(el('div', { className: 'row' }, [
          el('div', null, [
            el('div', { className: 'row-title', text: t.name }),
            el('div', { className: 'row-sub num', text: '工号 ' + t.account }),
          ]),
          right,
        ]));
      }
    } catch (err) {
      clear(box);
      box.appendChild(el('div', { className: 'empty', text: '检索失败：' + err.message }));
    }
  });

  lockActions(true);
  loadDashboard().finally(() => lockActions(false));
})();
</script>
</body>
</html>
`;
}
