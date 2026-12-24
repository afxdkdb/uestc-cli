// Theme-adaptive Charger UI:
// - Light mode harmonizes seamlessly with 成电校园 (--surface, --bg, --accent, --mint, --sky)
// - Dark mode ([data-theme='dark']) renders the signature UESTC_Charger_Monitor Apple dark UI.
export const chargerStyle = `
.charger-shell {
  --chg-shell-bg: var(--surface, #ffffff);
  --chg-shell-border: var(--border, #e7eaf4);
  --chg-shell-shadow: var(--shadow, 0 5px 20px #35347005, 0 1px 3px #25224b04);
  --chg-card: #f8f9fd;
  --chg-card-hi: #ffffff;
  --chg-panel: #f3f5fa;
  --chg-input-bg: #ffffff;
  --chg-border: #e5e8f3;
  --chg-border-hi: #cdd3e8;
  --chg-sep: #eaedf6;
  --chg-text: #20263f;
  --chg-sub: #48526a;
  --chg-muted: #66708a;
  --chg-green: #10795f;
  --chg-green-solid: #18a96b;
  --chg-green-soft: #e2f8ef;
  --chg-green-border: rgba(16, 121, 95, 0.22);
  --chg-red: #c93b3b;
  --chg-red-solid: #e5484d;
  --chg-red-soft: #fff0ec;
  --chg-red-border: rgba(201, 59, 59, 0.22);
  --chg-yellow: #995907;
  --chg-yellow-soft: #fff5d9;
  --chg-yellow-border: rgba(153, 89, 7, 0.22);
  --chg-blue: #5845c6;
  --chg-blue-solid: #6856da;
  --chg-blue-soft: #f0edff;
  --chg-blue-border: rgba(104, 86, 218, 0.28);
  --chg-sky-ink: #235caa;
  --chg-sky-soft: #e8f4ff;
  --chg-purple: #7b42c4;
  --chg-purple-soft: #f3ecff;
  --chg-ctrl-bg: rgba(255, 255, 255, 0.92);
  --chg-ctrl-text: #20263f;
  --chg-ctrl-border: rgba(32, 38, 63, 0.12);
  --chg-meter-bg: #e5e8f3;
  --chg-radius: 16px;
  background: var(--chg-shell-bg);
  color: var(--chg-text);
  border: 1px solid var(--chg-shell-border);
  border-radius: var(--round, 21px);
  padding: 20px 22px 22px;
  box-shadow: var(--chg-shell-shadow);
  font-variant-numeric: tabular-nums;
}

/* Dark mode: authentic UESTC_Charger_Monitor Apple / Dynamic-Island aesthetic */
[data-theme='dark'] .charger-shell {
  --chg-shell-bg:
    radial-gradient(680px 260px at 12% -10%, rgba(48, 209, 88, 0.11), transparent 65%),
    radial-gradient(640px 260px at 88% -8%, rgba(10, 132, 255, 0.12), transparent 65%),
    linear-gradient(180deg, #0b0d12 0%, #11151e 100%);
  --chg-shell-border: rgba(255, 255, 255, 0.08);
  --chg-shell-shadow: 0 18px 46px rgba(9, 12, 22, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  --chg-card: rgba(26, 29, 38, 0.88);
  --chg-card-hi: rgba(36, 40, 52, 0.94);
  --chg-panel: rgba(255, 255, 255, 0.04);
  --chg-input-bg: rgba(255, 255, 255, 0.055);
  --chg-border: rgba(255, 255, 255, 0.09);
  --chg-border-hi: rgba(255, 255, 255, 0.18);
  --chg-sep: rgba(255, 255, 255, 0.07);
  --chg-text: #f5f7fb;
  --chg-sub: #c6cedd;
  --chg-muted: #8490a6;
  --chg-green: #30d158;
  --chg-green-solid: #30d158;
  --chg-green-soft: rgba(48, 209, 88, 0.14);
  --chg-green-border: rgba(48, 209, 88, 0.28);
  --chg-red: #ff5b52;
  --chg-red-solid: #ff453a;
  --chg-red-soft: rgba(255, 69, 58, 0.14);
  --chg-red-border: rgba(255, 69, 58, 0.28);
  --chg-yellow: #ffd60a;
  --chg-yellow-soft: rgba(255, 214, 10, 0.14);
  --chg-yellow-border: rgba(255, 214, 10, 0.28);
  --chg-blue: #3d9eff;
  --chg-blue-solid: #0a84ff;
  --chg-blue-soft: rgba(10, 132, 255, 0.15);
  --chg-blue-border: rgba(10, 132, 255, 0.35);
  --chg-sky-ink: #5caeff;
  --chg-sky-soft: rgba(10, 132, 255, 0.14);
  --chg-purple: #d896ff;
  --chg-purple-soft: rgba(191, 90, 242, 0.18);
  --chg-ctrl-bg: rgba(16, 19, 26, 0.86);
  --chg-ctrl-text: #f3f6fb;
  --chg-ctrl-border: rgba(255, 255, 255, 0.16);
  --chg-meter-bg: rgba(255, 255, 255, 0.08);
}

.charger-shell * {
  box-sizing: border-box;
}

/* Header */
.chg-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.chg-title-wrap {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-right: auto;
  min-width: 0;
}
.chg-brand-badge {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--chg-green-soft);
  border: 1px solid var(--chg-green-border);
  color: var(--chg-green);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex: none;
}
[data-theme='dark'] .chg-brand-badge {
  background: linear-gradient(145deg, rgba(48, 209, 88, 0.24), rgba(10, 132, 255, 0.2));
  box-shadow: 0 4px 14px rgba(48, 209, 88, 0.15);
}
.chg-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.chg-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--chg-muted);
  flex: none;
}
.chg-dot.ok {
  background: var(--chg-green-solid);
  box-shadow: 0 0 0 3px var(--chg-green-soft);
}
.chg-dot.err {
  background: var(--chg-red-solid);
  box-shadow: 0 0 0 3px var(--chg-red-soft);
}
.chg-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--chg-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.chg-sub {
  font-size: 12px;
  color: var(--chg-muted);
  margin-top: 1px;
}
.chg-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.chg-seg {
  display: inline-flex;
  gap: 2px;
  background: var(--chg-panel);
  border: 1px solid var(--chg-border);
  border-radius: 11px;
  padding: 3px;
}
.chg-seg-btn,
.chg-campus-btn {
  border: 0;
  background: transparent;
  color: var(--chg-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 5px 14px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.16s, color 0.16s, box-shadow 0.16s;
}
.chg-seg-btn:hover:not(.on),
.chg-campus-btn:hover {
  color: var(--chg-text);
}
.chg-seg-btn.on {
  background: var(--chg-blue-solid);
  color: #fff;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(104, 86, 218, 0.25);
}
.chg-campus {
  background: var(--accent-soft);
  border-color: transparent;
}
.chg-campus-btn {
  flex: 1;
  white-space: nowrap;
  min-height: 32px;
}
.chg-campus-btn[aria-pressed=true] {
  background: var(--chg-card-hi);
  color: var(--accent-text);
  box-shadow: 0 2px 6px #25215a18;
  font-weight: 650;
}
[data-theme='dark'] .chg-seg-btn.on {
  box-shadow: 0 2px 10px rgba(10, 132, 255, 0.35);
}
.chg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 7px 13px;
  border-radius: 10px;
  border: 1px solid var(--chg-border);
  background: var(--chg-card-hi);
  color: var(--chg-sub);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s, color 0.15s, transform 0.1s;
}
.chg-btn:hover {
  background: var(--chg-panel);
  border-color: var(--chg-border-hi);
  color: var(--chg-text);
}
.chg-btn:active {
  transform: scale(0.97);
}
.chg-btn.primary {
  background: var(--chg-blue-solid);
  border-color: transparent;
  color: #fff;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(104, 86, 218, 0.24);
}
.chg-btn.primary:hover {
  filter: brightness(1.06);
  color: #fff;
}
[data-theme='dark'] .chg-btn.primary {
  background: linear-gradient(180deg, #1b8fff, #0074e8);
  box-shadow: 0 2px 10px rgba(10, 132, 255, 0.3);
}
.chg-btn.on {
  background: var(--chg-green-soft);
  border-color: var(--chg-green-border);
  color: var(--chg-green);
  font-weight: 700;
}
.chg-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.chg-spin {
  display: inline-block;
  animation: chg-rot 0.85s linear infinite;
}
@keyframes chg-rot {
  to {
    transform: rotate(360deg);
  }
}

/* KPI Summary Strip */
.chg-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}
.chg-stat {
  background: var(--chg-card);
  border: 1px solid var(--chg-border);
  border-radius: var(--chg-radius);
  padding: 13px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  position: relative;
  overflow: hidden;
  transition: border-color 0.16s, background 0.16s;
}
.chg-stat.free { background: linear-gradient(135deg, #f3fcf8, #ffffff); border-color: #d6f1e4; }
.chg-stat.blue { background: linear-gradient(135deg, #f3f1ff, #ffffff); border-color: #e2dcfb; }
.chg-stat.busy { background: linear-gradient(135deg, #fffaf0, #ffffff); border-color: #f6e7c3; }
.chg-stat.broken { background: linear-gradient(135deg, #fff6f4, #ffffff); border-color: #f8ddd7; }
[data-theme='dark'] .chg-stat.free,
[data-theme='dark'] .chg-stat.blue,
[data-theme='dark'] .chg-stat.busy,
[data-theme='dark'] .chg-stat.broken {
  background: var(--chg-card);
  border-color: var(--chg-border);
}
[data-theme='dark'] .chg-stat::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.55;
}
[data-theme='dark'] .chg-stat.free::after {
  background: radial-gradient(180px 80px at 100% 0%, rgba(48, 209, 88, 0.14), transparent 70%);
}
[data-theme='dark'] .chg-stat.blue::after {
  background: radial-gradient(180px 80px at 100% 0%, rgba(10, 132, 255, 0.14), transparent 70%);
}
[data-theme='dark'] .chg-stat.busy::after {
  background: radial-gradient(180px 80px at 100% 0%, rgba(255, 214, 10, 0.14), transparent 70%);
}
[data-theme='dark'] .chg-stat.broken::after {
  background: radial-gradient(180px 80px at 100% 0%, rgba(255, 69, 58, 0.14), transparent 70%);
}
.chg-stat-body {
  position: relative;
  z-index: 1;
}
.chg-stat-l {
  font-size: 12px;
  color: var(--chg-muted);
  font-weight: 500;
}
.chg-stat-n {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
  margin-top: 2px;
}
.chg-stat-hint {
  font-size: 11px;
  color: var(--chg-muted);
  margin-top: 2px;
}
.chg-stat.free .chg-stat-n { color: var(--chg-green); }
.chg-stat.busy .chg-stat-n { color: var(--chg-yellow); }
.chg-stat.broken .chg-stat-n { color: var(--chg-red); }
.chg-stat.blue .chg-stat-n { color: var(--chg-blue); }
.chg-stat-ico {
  position: relative;
  z-index: 1;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex: none;
}
.chg-stat.free .chg-stat-ico { background: var(--chg-green-soft); color: var(--chg-green); }
.chg-stat.blue .chg-stat-ico { background: var(--chg-blue-soft); color: var(--chg-blue); }
.chg-stat.busy .chg-stat-ico { background: var(--chg-yellow-soft); color: var(--chg-yellow); }
.chg-stat.broken .chg-stat-ico { background: var(--chg-red-soft); color: var(--chg-red); }

/* Unified Compact Toolbar */
.chg-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--chg-panel);
  border: 1px solid var(--chg-border);
  border-radius: 14px;
  margin-bottom: 14px;
}
.chg-search-wrap {
  position: relative;
  flex: 1 1 220px;
  min-width: 180px;
}
.chg-search-ico {
  position: absolute;
  left: 11px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--chg-muted);
  font-size: 13px;
  pointer-events: none;
}
.chg-search {
  width: 100%;
  padding: 7px 12px 7px 32px;
  border-radius: 10px;
  border: 1px solid var(--chg-border);
  background: var(--chg-input-bg);
  color: var(--chg-text);
  font: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.15s, background 0.15s;
}
.chg-search:focus {
  border-color: var(--chg-blue-solid);
}
.chg-search::placeholder {
  color: var(--chg-muted);
}
.chg-filters {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--chg-input-bg);
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--chg-border);
}
[data-theme='dark'] .chg-filters {
  background: rgba(0, 0, 0, 0.25);
  border-color: var(--chg-sep);
}
.chg-fbtn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--chg-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.14s;
}
.chg-fbtn:hover:not(.on) {
  color: var(--chg-text);
}
.chg-fbtn b {
  font-size: 11px;
  font-weight: 700;
  opacity: 0.8;
}
.chg-fbtn.on {
  background: var(--chg-blue-solid);
  color: #fff;
  font-weight: 600;
}
.chg-fbtn.free.on {
  background: var(--chg-green-solid);
  color: #fff;
}
[data-theme='dark'] .chg-fbtn.free.on {
  color: #042913;
}
.chg-fbtn.full.on {
  background: var(--chg-red-solid);
  color: #fff;
}
.chg-select {
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid var(--chg-border);
  background: var(--chg-input-bg);
  color: var(--chg-sub);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  outline: none;
}
[data-theme='dark'] .chg-select {
  background: #1b1f2a;
}
.chg-select:hover {
  border-color: var(--chg-border-hi);
  color: var(--chg-text);
}

/* My Outlet live tracker card */
.chg-tracker {
  background: linear-gradient(135deg, #f2fbf7, #f7faff);
  border: 1px solid var(--chg-green-border);
  border-radius: 16px;
  padding: 14px 16px;
  margin-bottom: 14px;
}
.chg-tracker.abnormal {
  background: linear-gradient(135deg, #fff5f3, #fff9f8);
  border-color: var(--chg-red-border);
}
[data-theme='dark'] .chg-tracker {
  background: linear-gradient(135deg, rgba(16, 22, 19, 0.96), rgba(18, 22, 30, 0.96));
  border-color: rgba(48, 209, 88, 0.38);
  box-shadow: 0 0 0 1px rgba(48, 209, 88, 0.1), 0 10px 26px rgba(0, 0, 0, 0.32);
}
[data-theme='dark'] .chg-tracker.abnormal {
  background: linear-gradient(135deg, rgba(28, 16, 18, 0.96), rgba(18, 20, 28, 0.96));
  border-color: rgba(255, 69, 58, 0.6);
}
.chg-tracker-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.chg-tracker-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--chg-text);
  margin-right: auto;
}
.chg-tracker-chart {
  background: var(--chg-input-bg);
  border: 1px solid var(--chg-border);
  border-radius: 12px;
  padding: 10px 12px;
  margin-top: 10px;
}
[data-theme='dark'] .chg-tracker-chart {
  background: rgba(0, 0, 0, 0.28);
  border-color: var(--chg-sep);
}
.chg-tracker-chart svg {
  display: block;
  width: 100%;
  height: 116px;
}

/* Split Map + Sidebar Layout */
.chg-map-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(290px, 1fr);
  gap: 12px;
  align-items: stretch;
}
.chg-map-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.chg-map-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  font-size: 12px;
  color: var(--chg-muted);
  padding: 0 2px;
}
.chg-lg-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.chg-lg-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.chg-lg-dot.green { background: var(--chg-green-solid); }
.chg-lg-dot.red { background: var(--chg-red-solid); }
.chg-map-stage {
  position: relative;
  height: clamp(430px, 60vh, 580px);
  border-radius: var(--chg-radius);
  border: 1px solid var(--chg-border);
  overflow: hidden;
  background: #edf1f7;
  user-select: none;
  touch-action: none;
  cursor: grab;
}
[data-theme='dark'] .chg-map-stage {
  background: #101620;
}
.chg-map-stage.dragging {
  cursor: grabbing;
}
.chg-map-tiles,
.chg-map-markers {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.chg-map-stage.dark-tiles .chg-map-tiles {
  filter: invert(91%) hue-rotate(180deg) brightness(94%) contrast(92%) saturate(85%);
}
#view-charger[data-demo] .chg-map-tiles {
  background-color: #edf5f9;
  background-image: linear-gradient(#d4e3ec 1px, transparent 1px), linear-gradient(90deg, #d4e3ec 1px, transparent 1px);
  background-size: 32px 32px;
}
.chg-map-tile {
  position: absolute;
  width: 256px;
  height: 256px;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}
.chg-marker {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 30px;
  height: 30px;
  padding: 0 6px;
  border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, 0.96);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.34);
  transition: transform 0.14s, box-shadow 0.14s;
}
.chg-marker:hover,
.chg-marker.selected {
  transform: translate(-50%, -50%) scale(1.2);
  z-index: 8;
  box-shadow: 0 0 0 4px rgba(104, 86, 218, 0.42), 0 6px 16px rgba(0, 0, 0, 0.45);
}
[data-theme='dark'] .chg-marker:hover,
[data-theme='dark'] .chg-marker.selected {
  box-shadow: 0 0 0 4px rgba(10, 132, 255, 0.48), 0 6px 16px rgba(0, 0, 0, 0.55);
}
.chg-marker.free {
  background: linear-gradient(180deg, #34d363, #1ea84a);
  color: #fff;
}
[data-theme='dark'] .chg-marker.free {
  background: linear-gradient(180deg, #3ae064, #24b84b);
  color: #032610;
}
.chg-marker.full {
  background: linear-gradient(180deg, #ff5b52, #e0342b);
  color: #fff;
}
.chg-map-ctrls {
  position: absolute;
  right: 12px;
  top: 12px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.chg-map-ctrl {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--chg-ctrl-border);
  background: var(--chg-ctrl-bg);
  color: var(--chg-ctrl-text);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(10px);
  box-shadow: 0 3px 10px rgba(16, 23, 45, 0.14);
  transition: background 0.14s, color 0.14s, transform 0.1s;
}
.chg-map-ctrl:hover {
  background: var(--chg-blue-solid);
  border-color: transparent;
  color: #fff;
}
.chg-map-ctrl.on {
  background: var(--chg-green-solid);
  border-color: transparent;
  color: #fff;
}
[data-theme='dark'] .chg-map-ctrl.on {
  color: #042913;
}
.chg-map-attr {
  position: absolute;
  right: 10px;
  bottom: 8px;
  z-index: 10;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--chg-ctrl-bg);
  color: var(--chg-sub);
  backdrop-filter: blur(6px);
  pointer-events: none;
}

/* Map Right Side Panel */
.chg-side-panel {
  background: var(--chg-card);
  border: 1px solid var(--chg-border);
  border-radius: var(--chg-radius);
  display: flex;
  flex-direction: column;
  height: clamp(430px, 60vh, 580px);
  margin-top: 26px;
  overflow: hidden;
}
.chg-side-head {
  padding: 13px 15px 11px;
  border-bottom: 1px solid var(--chg-sep);
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background: var(--chg-card-hi);
}
[data-theme='dark'] .chg-side-head {
  background: rgba(255, 255, 255, 0.02);
}
.chg-side-title-col {
  flex: 1 1 auto;
  min-width: 0;
}
.chg-side-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--chg-text);
}
.chg-side-sub {
  font-size: 11px;
  color: var(--chg-muted);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chg-side-list {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.chg-side-item {
  background: var(--chg-card-hi);
  border: 1px solid var(--chg-border);
  border-radius: 12px;
  padding: 10px 12px;
  cursor: pointer;
  transition: background 0.14s, border-color 0.14s, box-shadow 0.14s;
}
[data-theme='dark'] .chg-side-item {
  background: rgba(255, 255, 255, 0.035);
  border-color: var(--chg-sep);
}
.chg-side-item:hover {
  border-color: var(--chg-border-hi);
  box-shadow: 0 4px 12px rgba(32, 38, 63, 0.06);
}
[data-theme='dark'] .chg-side-item:hover {
  background: rgba(255, 255, 255, 0.07);
  box-shadow: none;
}
.chg-side-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.chg-side-item-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--chg-text);
  line-height: 1.35;
}
.chg-side-item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 7px;
}

/* Station Cards Grid (List mode) */
.chg-station-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 12px;
}
.chg-card {
  position: relative;
  background: var(--chg-card);
  border: 1px solid var(--chg-border);
  border-radius: 15px;
  padding: 14px 15px 13px 18px;
  cursor: pointer;
  overflow: hidden;
  transition: border-color 0.16s, background 0.16s, transform 0.14s, box-shadow 0.16s;
}
.chg-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 12px;
  bottom: 12px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--chg-red-solid);
  opacity: 0.85;
}
.chg-card.has-free::before {
  background: var(--chg-green-solid);
}
.chg-card:hover {
  background: var(--chg-card-hi);
  border-color: var(--chg-border-hi);
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(32, 38, 63, 0.08);
}
[data-theme='dark'] .chg-card:hover {
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
}
.chg-card:active {
  transform: translateY(0);
}
.chg-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.chg-card-name {
  flex: 1 1 auto;
  font-size: 14px;
  font-weight: 700;
  color: var(--chg-text);
  line-height: 1.35;
  min-width: 0;
}
.chg-badge {
  flex: none;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  white-space: nowrap;
}
.chg-badge.free {
  background: var(--chg-green-soft);
  color: var(--chg-green);
  border: 1px solid var(--chg-green-border);
}
.chg-badge.full {
  background: var(--chg-red-soft);
  color: var(--chg-red);
  border: 1px solid var(--chg-red-border);
}
.chg-badge.busy {
  background: var(--chg-yellow-soft);
  color: var(--chg-yellow);
  border: 1px solid var(--chg-yellow-border);
}
.chg-card-addr {
  font-size: 12px;
  color: var(--chg-muted);
  margin-top: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chg-meter {
  height: 4px;
  border-radius: 999px;
  background: var(--chg-meter-bg);
  margin-top: 10px;
  overflow: hidden;
}
.chg-meter-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #1ea84a, #30d158);
  transition: width 0.25s ease;
}
.chg-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}
.chg-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.chg-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--chg-panel);
  color: var(--chg-muted);
  white-space: nowrap;
}
.chg-pill.d {
  color: var(--chg-sky-ink);
  background: var(--chg-sky-soft);
}
.chg-mini-btn {
  flex: none;
  border: 1px solid var(--chg-border);
  background: var(--chg-card-hi);
  color: var(--chg-sub);
  border-radius: 8px;
  padding: 4px 10px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, border-color 0.14s, color 0.14s;
}
[data-theme='dark'] .chg-mini-btn {
  background: rgba(255, 255, 255, 0.06);
}
.chg-mini-btn:hover {
  background: var(--chg-blue-soft);
  border-color: var(--chg-blue-border);
  color: var(--chg-blue);
}
.chg-mini-btn.accent {
  background: var(--chg-blue-soft);
  border-color: var(--chg-blue-border);
  color: var(--chg-blue);
  font-weight: 600;
}
.chg-mini-btn.accent:hover {
  background: var(--chg-blue-solid);
  border-color: var(--chg-blue-solid);
  color: #fff;
}

/* Outlet Detail View */
.chg-detail-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--chg-sep);
}
.chg-detail-title {
  flex: 1 1 200px;
  min-width: 0;
}
.chg-detail-title h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--chg-text);
}
.chg-detail-title p {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--chg-muted);
}
.chg-sort-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.chg-sort-label {
  font-size: 12px;
  color: var(--chg-muted);
  margin-right: 4px;
}
.chg-sort-btn {
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid var(--chg-border);
  background: var(--chg-card-hi);
  color: var(--chg-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s;
}
[data-theme='dark'] .chg-sort-btn {
  background: rgba(255, 255, 255, 0.04);
}
.chg-sort-btn:hover:not(.on) {
  color: var(--chg-text);
  background: var(--chg-panel);
}
.chg-sort-btn.on {
  background: var(--chg-blue-soft);
  border-color: var(--chg-blue-solid);
  color: var(--chg-blue);
  font-weight: 700;
}
[data-theme='dark'] .chg-sort-btn.on {
  color: #fff;
}
.chg-outlet-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 8px;
}
.chg-outlet-row {
  position: relative;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 48px;
  padding: 9px 13px 9px 16px;
  border-radius: 11px;
  border: 1px solid transparent;
  overflow: hidden;
  transition: border-color 0.14s, background 0.14s;
}
.chg-outlet-row::before {
  content: '';
  position: absolute;
  left: 0;
  top: 7px;
  bottom: 7px;
  width: 3px;
  border-radius: 0 3px 3px 0;
}
.chg-outlet-row.free {
  background: #f1fbf6;
  border-color: #d6f1e4;
}
.chg-outlet-row.free::before {
  background: var(--chg-green-solid);
}
.chg-outlet-row.busy {
  background: #fff6f4;
  border-color: #f8ddd7;
}
.chg-outlet-row.busy::before {
  background: var(--chg-red-solid);
}
.chg-outlet-row.broken {
  background: var(--chg-panel);
  border-color: var(--chg-border);
}
.chg-outlet-row.broken::before {
  background: var(--chg-muted);
}
[data-theme='dark'] .chg-outlet-row.free {
  background: rgba(48, 209, 88, 0.08);
  border-color: rgba(48, 209, 88, 0.14);
}
[data-theme='dark'] .chg-outlet-row.busy {
  background: rgba(255, 69, 58, 0.085);
  border-color: rgba(255, 69, 58, 0.15);
}
[data-theme='dark'] .chg-outlet-row.broken {
  background: rgba(130, 130, 135, 0.09);
  border-color: rgba(255, 255, 255, 0.07);
}
.chg-outlet-serial {
  font-size: 13px;
  font-weight: 700;
  color: var(--chg-text);
  min-width: 54px;
}
.chg-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
}
.chg-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}
.chg-chip.power {
  background: var(--chg-sky-soft);
  color: var(--chg-sky-ink);
}
.chg-chip.fee {
  background: var(--chg-green-soft);
  color: var(--chg-green);
}
.chg-chip.dur {
  background: var(--chg-purple-soft);
  color: var(--chg-purple);
}
.chg-outlet-status {
  font-size: 12px;
  font-weight: 700;
  margin-left: auto;
}
.chg-outlet-status.free { color: var(--chg-green); }
.chg-outlet-status.busy { color: var(--chg-red); }
.chg-outlet-status.broken { color: var(--chg-muted); }
.chg-my-btn {
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--chg-card-hi);
  color: var(--chg-green);
  border: 1.5px solid var(--chg-green-solid);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, color 0.14s;
}
[data-theme='dark'] .chg-my-btn {
  background: rgba(10, 10, 12, 0.9);
  border-color: rgba(48, 209, 88, 0.8);
}
.chg-my-btn:hover {
  background: var(--chg-green-soft);
}
.chg-my-btn.active {
  background: var(--chg-green-solid);
  color: #fff;
}
[data-theme='dark'] .chg-my-btn.active {
  color: #042913;
}
.chg-empty {
  text-align: center;
  padding: 40px 16px;
  color: var(--chg-muted);
  font-size: 13px;
}
.chg-error {
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--chg-red-soft);
  border: 1px solid var(--chg-red-border);
  color: var(--chg-red);
  font-size: 13px;
  margin-bottom: 12px;
}

/* Custom subtle scrollbar inside side list */
.chg-side-list::-webkit-scrollbar {
  width: 5px;
}
.chg-side-list::-webkit-scrollbar-track {
  background: transparent;
}
.chg-side-list::-webkit-scrollbar-thumb {
  background: rgba(120, 130, 155, 0.28);
  border-radius: 999px;
}

@media (max-width: 960px) {
  .chg-map-layout {
    grid-template-columns: 1fr;
  }
  .chg-side-panel {
    margin-top: 0;
    height: auto;
    max-height: 360px;
  }
}
@media (max-width: 720px) {
  .chg-campus { width: 100%; }
  .chg-campus-btn { min-height: 38px; }
  .chg-actions { width: 100%; justify-content: space-between; gap: 5px; }
  .chg-actions .chg-seg-btn, .chg-actions .chg-btn { padding-inline: clamp(5px, 2vw, 12px); }
  .charger-shell {
    padding: 14px;
    border-radius: 16px;
  }
  .chg-stats {
    gap: 8px;
  }
  .chg-stat {
    padding: 11px 12px;
  }
  .chg-stat-ico {
    display: none;
  }
  .chg-station-grid,
  .chg-outlet-list {
    grid-template-columns: 1fr;
  }
  .chg-map-stage {
    height: 52vh;
    min-height: 320px;
  }
}
`;
