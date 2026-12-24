import { chargerMapStyle } from './chargerMapStyle.js';
import { chargerStationStyle } from './chargerStationStyle.js';

// Theme-adaptive Charger UI harmonized with the CVPR Pastel light & dark design language.
export const chargerStyle = `
/* This view owns its own refresh controls. Leave login and service alerts visible. */
.campus-app #main[data-page=charger] .welcome-grid { display:none }
.campus-app #main[data-page=charger] { padding-top:var(--gap) }
.charger-shell {
  --chg-shell-bg: var(--surface, #ffffff);
  --chg-shell-border: var(--border, #e6e9f4);
  --chg-shell-shadow: var(--shadow, 0 6px 24px rgba(38, 44, 92, 0.045));
  --chg-card: #f8f9fd;
  --chg-card-hi: #ffffff;
  --chg-panel: var(--surface-alt, #f2f4fb);
  --chg-input-bg: #ffffff;
  --chg-border: var(--border, #e6e9f4);
  --chg-border-hi: #cfd5ea;
  --chg-sep: #eaedf6;
  --chg-text: var(--text, #19213b);
  --chg-sub: var(--sub, #596580);
  --chg-muted: var(--muted, #6e7994);
  --chg-green: var(--ok, #137d69);
  --chg-green-solid: #18a586;
  --chg-green-soft: var(--mint, #e0f8ef);
  --chg-green-border: rgba(19, 125, 105, 0.22);
  --chg-red: var(--danger, #c83453);
  --chg-red-solid: #d94161;
  --chg-red-soft: var(--danger-soft, #ffe9ef);
  --chg-red-border: rgba(200, 52, 83, 0.22);
  --chg-yellow: var(--warn, #ad6800);
  --chg-yellow-soft: var(--sun, #fff4d6);
  --chg-yellow-border: rgba(173, 104, 0, 0.22);
  --chg-blue: var(--accent-text, #5042c3);
  --chg-blue-solid: var(--accent, #6755df);
  --chg-blue-soft: var(--accent-soft, #efecff);
  --chg-blue-border: rgba(103, 85, 223, 0.28);
  --chg-sky-ink: var(--sky-ink, #2966ba);
  --chg-sky-soft: var(--sky, #e6f3ff);
  --chg-purple: #6755df;
  --chg-purple-soft: #efecff;
  --chg-ctrl-bg: rgba(255, 255, 255, 0.94);
  --chg-ctrl-text: var(--text, #19213b);
  --chg-ctrl-border: rgba(25, 33, 59, 0.12);
  --chg-meter-bg: #e6e9f4;
  --chg-radius: var(--round-md, 16px);
  background: var(--chg-shell-bg);
  color: var(--chg-text);
  border: 1px solid var(--chg-shell-border);
  border-radius: var(--round, 22px);
  padding: 20px;
  box-shadow: var(--chg-shell-shadow);
  font-variant-numeric: tabular-nums;
}

/* Dark mode: unified CVPR Pastel dark palette (#171A2B / #202336 / #2B3046 / #A99AFF) */
[data-theme='dark'] .charger-shell {
  --chg-shell-bg: var(--surface, #202336);
  --chg-shell-border: var(--border, #393f5a);
  --chg-shell-shadow: var(--shadow);
  --chg-card: #25293e;
  --chg-card-hi: #2b3046;
  --chg-panel: #2b3046;
  --chg-input-bg: #1c2032;
  --chg-border: #393f5a;
  --chg-border-hi: #4f577a;
  --chg-sep: #323750;
  --chg-text: #f1f3ff;
  --chg-sub: #b4bedb;
  --chg-muted: #9aa5c4;
  --chg-green: #6ce0be;
  --chg-green-solid: #3cc89f;
  --chg-green-soft: #183a38;
  --chg-green-border: rgba(108, 224, 190, 0.28);
  --chg-red: #ff94a8;
  --chg-red-solid: #e35370;
  --chg-red-soft: #442537;
  --chg-red-border: rgba(255, 148, 168, 0.28);
  --chg-yellow: #ffd37a;
  --chg-yellow-soft: #3e321f;
  --chg-yellow-border: rgba(255, 211, 122, 0.28);
  --chg-blue: #bfb4ff;
  --chg-blue-solid: #6755df;
  --chg-blue-soft: #2e2b4e;
  --chg-blue-border: rgba(169, 154, 255, 0.34);
  --chg-sky-ink: #99c8ff;
  --chg-sky-soft: #1e3454;
  --chg-purple: #a99aff;
  --chg-purple-soft: #2e2b4e;
  --chg-ctrl-bg: rgba(32, 35, 54, 0.92);
  --chg-ctrl-text: #f1f3ff;
  --chg-ctrl-border: rgba(180, 190, 219, 0.22);
  --chg-meter-bg: #323750;
}

.charger-shell * {
  box-sizing: border-box;
}


/* Campus and view controls share a moving selection surface. */
.chg-top,.chg-title-wrap,.chg-title-line,.chg-actions,.chg-btn,.chg-figure,.chg-part {
  display:flex;
  align-items:center;
}
.chg-top {gap:12px; margin-bottom:16px}
.chg-title-wrap {gap:12px; margin-right:auto; min-width:0}
.chg-brand-badge {
  display:grid; place-items:center; flex:none;
  width:43px; height:43px; border-radius:15px; color:#fff;
  background:linear-gradient(140deg,#9085f7,#604bda 75%);
  box-shadow:inset 0 1px 2px #ffffff69,0 5px 12px #6953dc2a;
}
.chg-brand-badge .ic {width:25px; height:25px; fill:currentColor; stroke-width:1.25}
.chg-title-line {gap:10px}
.chg-title {margin:0; font-size:19px; line-height:1.35; font-weight:750; color:var(--chg-text)}
.chg-dot {width:7px; height:7px; border-radius:50%; background:var(--chg-muted)}
.chg-dot.ok {background:var(--chg-green-solid); box-shadow:0 0 0 4px var(--chg-green-soft)}
.chg-dot.err {background:var(--chg-red-solid); box-shadow:0 0 0 4px var(--chg-red-soft)}
.chg-sub {font-size:12px; line-height:1.55; color:var(--chg-sub); margin-top:2px}
.chg-actions {gap:10px}
.chg-seg,.chg-filters {
  display:grid; grid-auto-flow:column; grid-auto-columns:1fr;
  padding:4px; border-radius:14px; background:var(--chg-panel);
  position:relative; isolation:isolate;
}
.chg-seg button,.chg-fbtn,.chg-btn {
  padding:0 12px; min-height:33px; border-radius:10px; white-space:nowrap;
  background:transparent; border:0; color:var(--chg-sub); font:inherit; font-size:13px;
  font-weight:560; cursor:pointer;
}
.chg-campus {background:var(--chg-blue-soft)}
.chg-campus-btn[aria-pressed=true],.chg-fbtn[aria-pressed=true],.chg-seg-btn.on {
  color:var(--chg-blue); background:var(--chg-card-hi);
  box-shadow:0 2px 7px #25215a14; font-weight:700;
}
.chg-fbtn.free[aria-pressed=true] {color:var(--chg-green)}
.chg-fbtn.full[aria-pressed=true] {color:var(--chg-red)}
.chg-seg-btn {display:inline-flex; align-items:center; justify-content:center; gap:6px}
.chg-seg-btn .ic,.chg-actions .ic {width:16px; height:16px}
.chg-seg-btn.on {background:var(--chg-blue-solid); color:white}
@supports selector(:has(*)) {
  .chg-seg::before,.chg-filters::before {
    content:''; position:absolute; z-index:-1; inset:4px auto 4px 4px;
    width:calc((100% - 8px) / 2); border-radius:10px;
    background:var(--chg-card-hi); box-shadow:0 2px 7px #25215a14;
  }
  .chg-view::before {background:var(--chg-blue-solid); box-shadow:0 2px 7px #6250d837}
  .chg-filters::before {width:calc((100% - 8px) / 3)}
  .chg-seg:has(:nth-child(2)[aria-pressed=true])::before,
  .chg-filters:has(.free[aria-pressed=true])::before {transform:translateX(100%)}
  .chg-filters:has(.full[aria-pressed=true])::before {transform:translateX(200%)}
  .chg-seg button[aria-pressed=true],.chg-filters .chg-fbtn[aria-pressed=true] {background:transparent; box-shadow:none}
}
.chg-btn {
  display:inline-flex; justify-content:center; gap:7px; padding:7px 13px;
  background:var(--chg-card-hi); border:1px solid var(--chg-border); border-radius:12px;
}
.chg-btn:hover:not(:disabled) {border-color:var(--chg-border-hi); color:var(--chg-text)}
.chg-btn.primary,.chg-btn.primary:hover:not(:disabled) {
  background:var(--chg-blue-solid); border-color:transparent; color:white;
  font-weight:650; box-shadow:0 3px 9px #6856da30;
}
.chg-btn:disabled {opacity:.62; cursor:progress}
.chg-actions .chg-btn {min-height:40px}
.chg-actions .chg-auto {padding-inline:4px; background:none; border:0}
.chg-track {
  display:block; height:19px; width:33px; padding:3px;
  background:var(--chg-muted); opacity:.78; border-radius:20px;
}
.chg-track::before {
  content:''; display:block; width:13px; height:13px; border-radius:50%;
  background:#fff; box-shadow:0 1px 3px #19213b29;
}
.chg-auto.on .chg-track {background:var(--chg-green-solid); opacity:1}
.chg-auto.on .chg-track::before {transform:translateX(14px)}

/* One dial for outlets, one split bar for stations. */
.chg-overview {
  display:grid; grid-template-columns:minmax(0, .9fr) minmax(0,1.1fr);
  gap:12px; margin-bottom:16px;
}
.chg-overview:empty,.charger-shell:has(.chg-detail-head) .chg-overview {display:none}
.chg-sockets,.chg-split {
  min-width:0; border-radius:var(--chg-radius); padding:14px clamp(16px,2vw,27px);
  align-items:center; gap:14px; position:relative;
}
.chg-sockets {
  display:flex; color:var(--chg-green); overflow:hidden;
  background:radial-gradient(circle at calc(100% - 41px) 1px,transparent 104px,color-mix(in srgb,currentColor 7%,transparent) 105px 146px,transparent 147px),
    linear-gradient(112deg,var(--chg-green-soft) 15%,var(--chg-sky-soft));
}
.chg-dial {display:grid; place-items:center; flex:none; width:54px; height:54px}
.chg-dial svg {grid-area:1/1}
.chg-dial svg:first-child {width:100%; height:100%; transform:rotate(-90deg); stroke:var(--chg-green-solid)}
.chg-dial .ic {width:23px; height:23px}
.chg-stat-l {font-size:13px; font-weight:600; line-height:1.4}
.chg-stat-n {font-weight:760; font-size:27px; letter-spacing:-.025em; line-height:1.2}
.chg-figure {gap:7px; align-items:baseline; margin-top:1px}
.chg-figure span {font-size:14px; color:var(--chg-sub); white-space:nowrap}
.chg-ratio {margin-left:auto; position:relative; font-size:12px; font-weight:550; text-align:right}
.chg-ratio b {display:block; line-height:1.45; font-size:20px}
.chg-split {
  display:grid; grid-template-columns:1fr auto 1fr; gap:10px 4px;
  background:linear-gradient(120deg,var(--chg-blue-soft),var(--chg-sky-soft));
}
.chg-part {gap:9px; color:var(--chg-blue)}
.chg-part.full {justify-content:flex-end; color:var(--chg-sub)}
.chg-total {font-size:12px; color:var(--chg-sub)}
.chg-gauge {grid-column:1/-1; height:7px; border-radius:6px; background:#8896b35c; overflow:hidden}
.chg-gauge span {
  display:block; height:100%; border-radius:inherit; transform-origin:left;
  background:linear-gradient(90deg,#735ee0,#9e8cf6);
}
/* Find, filter and switch views in one row. */
.chg-toolbar {
  display:grid; align-items:center; gap:10px;
  grid-template-columns:minmax(140px,1fr) auto auto auto; margin-bottom:14px;
}
.chg-search-wrap {position:relative; display:flex; align-items:center; min-width:0}
.chg-search-wrap .ic {position:absolute; left:13px; width:17px; height:17px; color:var(--chg-sub); pointer-events:none}
.chg-search,.chg-select:not(.cselect-native),.charger-shell .cselect-trigger {
  min-width:0; min-height:41px; padding:6px 12px;
  border:1px solid var(--chg-border); border-radius:13px; background:var(--chg-input-bg);
  font:inherit; font-size:13px; color:var(--chg-sub);
}
.chg-select {cursor:pointer}
.chg-search {padding-inline:38px 12px; width:100%; color:var(--chg-text)}
.chg-search::placeholder {color:var(--chg-sub)}
.chg-search:focus {outline:none; border-color:var(--chg-blue-solid); box-shadow:0 0 0 3px var(--chg-blue-soft)}
.chg-search-wrap:focus-within .ic {color:var(--chg-blue)}
.chg-btn:focus-visible,.chg-seg button:focus-visible,.chg-fbtn:focus-visible {
  outline:2px solid var(--chg-blue); outline-offset:2px;
}
.chg-empty {text-align:center; padding:40px 14px; color:var(--chg-sub); font-size:14px}
.chg-error {
  padding:11px 14px; border-radius:12px; background:var(--chg-red-soft); border:1px solid var(--chg-red-border);
  color:var(--chg-red); font-size:13px; margin-bottom:12px; overflow-wrap:anywhere;
}

@media (prefers-reduced-motion:no-preference) {
  .chg-seg::before,.chg-filters::before,.chg-track::before {
    transition:transform .3s cubic-bezier(.24,1.2,.36,1);
  }
  .chg-track {transition:background .2s}
  .chg-spin {animation:chg-rot .95s linear infinite}
  .chg-search {transition:border-color .16s,box-shadow .16s}
  .chg-dial circle:last-child {animation:chg-charge .72s var(--ease-out)}
  .chg-gauge span {animation:chg-fill .64s var(--ease-out)}
  .chg-stat-n {animation:chg-count .32s var(--ease-out)}
  .chg-brand-badge .ic {transition:transform .3s var(--ease-spring)}
  .chg-title-wrap:hover .ic {transform:rotate(9deg) scale(1.13)}
  .chg-btn.primary:hover:not(:disabled) {transform:translateY(-1px); box-shadow:0 5px 14px #6856da42}
}
@keyframes chg-rot {to {transform:rotate(360deg)}}
@keyframes chg-charge {from {stroke-dashoffset:100}}
@keyframes chg-fill {from {transform:scaleX(0)}}
@keyframes chg-count {from {opacity:0; transform:translateY(4px)}}
@media (max-width:960px) {
  .charger-shell {padding:16px}
  .chg-seg button,.chg-fbtn {padding-inline:8px}
  .chg-top,.chg-toolbar {gap:8px}
  .chg-part {gap:6px}
  .chg-sockets,.chg-split {padding:12px 14px}
}
@media (max-width:800px) {
  .chg-top {display:grid; grid-template-columns:1fr auto; gap:10px}
  .chg-actions {display:contents}
  .chg-actions .primary {grid-area:1/2; justify-self:end}
  .chg-actions .chg-auto {grid-area:2/2}
  .chg-toolbar {grid-template-columns:minmax(0,1fr) minmax(105px,auto)}
  .chg-filters {grid-row:2}
  .chg-toolbar .cselect-trigger {padding-inline:9px}
  .chg-overview {grid-template-columns:1fr 1fr; gap:8px}
  .chg-split {grid-template-columns:1fr 1fr}
  .chg-total {display:none}
  .chg-stat-n {font-size:23px}
}
@media (max-width:610px) {
  .charger-shell {padding:14px; border-radius:18px}
  .chg-title-wrap {gap:9px}
  .chg-title {font-size:17px}
  .chg-brand-badge {width:37px; height:37px; border-radius:13px}
  .chg-brand-badge .ic {width:22px; height:22px}
  .chg-sub {font-size:11px}
  .chg-top,.chg-overview,.chg-toolbar {margin-bottom:12px}
  .chg-overview {grid-template-columns:1fr 1.14fr}
  .chg-sockets,.chg-split {padding:10px 12px; gap:6px; border-radius:13px}
  .chg-figure {gap:3px}
  .chg-figure span {font-size:11px}
  .chg-dial {display:none}
  .chg-ratio {font-size:11px}
  .chg-ratio b {font-size:15px}
  .chg-part {flex-direction:column; gap:2px; align-items:start}
  .chg-part.full {align-items:end}
  .chg-stat-l {font-size:12px}
  .chg-stat-n {font-size:21px}
  .chg-gauge {height:5px}
  .chg-search {font-size:16px}
  .chg-search::placeholder {font-size:13px}
  .chg-seg button,.chg-fbtn {padding-inline:4px}
  .chg-view .ic {display:none}
}
@media (max-width:425px) {
  .chg-actions .primary {padding:0; width:40px}
  .chg-actions .primary span,.chg-brand-badge {display:none}
  .chg-sockets,.chg-split {padding-inline:8px; gap:4px}
  .chg-toolbar {grid-template-columns:minmax(0,1fr) 100px; gap:6px}
  .chg-toolbar .cselect-trigger,.chg-select:not(.cselect-native) {padding-inline:8px; font-size:12px}
  .chg-seg button,.chg-fbtn,.chg-auto {font-size:12px}
  .chg-stat-l {font-size:11px}
}
@media (max-width:370px) {
  .charger-shell {padding:11px}
  .chg-top {gap:6px}
  .chg-seg button,.chg-fbtn,.chg-auto {padding-inline:1px}
  .chg-sockets {flex-wrap:wrap}
  .chg-ratio {display:flex; gap:4px; align-items:baseline; margin-left:0}
  .chg-ratio b {font-size:12px}
  .chg-part {justify-content:center; height:100%}
  .chg-toolbar {grid-template-columns:minmax(0,1fr) 92px}
  .chg-toolbar .cselect-trigger {gap:4px; padding-inline:6px}
}

${chargerMapStyle}
${chargerStationStyle}
`;
