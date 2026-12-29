import { pulseStyle } from './pulseStyle.js';
import { utilityStyle } from './utilityStyle.js';

// The same nonce-protected stylesheet serves the live UI and single-file exports.
export const dashboardStyles = `
#loginBar:not([hidden]) { display:flex; align-items:center; justify-content:space-between; gap:12px; background:var(--sun); color:var(--warn); padding:12px 18px; border-radius:16px; margin:0 0 16px }
#loginBar button { flex-shrink:0 }
#loginDialog { width:min(380px,92vw); border:1px solid var(--border); border-radius:var(--round); background:var(--surface); color:var(--text); padding:22px; text-align:center; margin:auto }
#loginDialog::backdrop { background:#10172d66; backdrop-filter:blur(5px) }
#loginQr { width:min(252px,100%); height:auto; border-radius:16px; image-rendering:pixelated }
#loginStatus { margin:14px 0; font-weight:600 }
#loginDialog .meta { text-align:left; margin-top:14px }
:root {
  color-scheme: light;
  --bg: #f6f7fc;
  --surface: #ffffff;
  --surface-alt: #f2f4fb;
  --text: #19213b;
  --sub: #596580;
  --muted: #6e7994;
  --aux: #8792ab;
  --border: #e6e9f4;
  --accent: #6755df;
  --accent-deep: #5042c3;
  --accent-text: #5042c3;
  --action: #6755df;
  --action-hover: #5042c3;
  --accent-soft: #efecff;
  --sky: #e6f3ff;
  --sky-ink: #2966ba;
  --mint: #e0f8ef;
  --ok: #137d69;
  --sun: #fff4d6;
  --warn: #ad6800;
  --rose: #ffe9ef;
  --danger: #c83453;
  --danger-soft: #ffe9ef;
  --cyan: #ddf7fa;
  --cyan-ink: #0e7490;
  --shadow: 0 6px 24px rgba(38, 44, 92, 0.045), 0 1px 3px rgba(25, 33, 59, 0.035);
  --shadow-hover: 0 12px 28px rgba(80, 66, 195, 0.11), 0 2px 6px rgba(25, 33, 59, 0.05);
  --shadow-float: 0 20px 56px rgba(25, 33, 59, 0.14), 0 4px 14px rgba(25, 33, 59, 0.06);
  --round: 22px;
  --round-md: 16px;
  --round-sm: 12px;
  --gap: 24px;
  --bar: 72px;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --t-tap: 100ms;
  --t-hover: 180ms;
  --t-switch: 260ms;
  --t-modal: 300ms;
  --t-page: 360ms;
  --t-data: 560ms;
  font:
    15px/1.6 'Inter',
    'HarmonyOS Sans SC',
    'SF Pro Text',
    'PingFang SC',
    'Segoe UI Variable',
    'Segoe UI',
    'Microsoft YaHei UI',
    sans-serif;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
[data-theme='dark'] {
  color-scheme: dark;
  --bg: #171a2b;
  --surface: #202336;
  --surface-alt: #2b3046;
  --text: #f1f3ff;
  --sub: #b4bedb;
  --muted: #9aa5c4;
  --aux: #8a95b5;
  --border: #393f5a;
  --accent: #a99aff;
  --accent-deep: #8b7bf5;
  --accent-text: #bfb4ff;
  --action: #6755df;
  --action-hover: #7968eb;
  --accent-soft: #2e2b4e;
  --sky: #1e3454;
  --sky-ink: #99c8ff;
  --sun: #3e321f;
  --warn: #ffd37a;
  --mint: #183a38;
  --ok: #6ce0be;
  --rose: #442537;
  --danger: #ff94a8;
  --danger-soft: #442537;
  --cyan: #183b48;
  --cyan-ink: #84e0f0;
  --shadow: 0 8px 26px rgba(8, 10, 22, 0.28), 0 1px 2px rgba(8, 10, 22, 0.18);
  --shadow-hover: 0 14px 32px rgba(8, 10, 24, 0.42), 0 2px 8px rgba(103, 85, 223, 0.16);
  --shadow-float: 0 24px 64px rgba(6, 8, 20, 0.56), 0 4px 16px rgba(6, 8, 20, 0.34);
}
* { box-sizing: border-box; }
body,
h1,
h2,
p { margin: 0; }
body { background: var(--bg); color: var(--text); padding-bottom: 52px; }
[hidden],
.view:not(.active),
.drawer:not(.show),
.nav b,
#hot:empty,
.loading .view:not(#view-search),
.failed .view:not(#view-search) { display: none !important; }
button,
input,
a { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
button,
a {
  text-decoration: none;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
  transition:
    transform var(--t-hover) var(--ease-spring),
    background-color var(--t-hover) var(--ease-out),
    color var(--t-hover) var(--ease-out),
    border-color var(--t-hover) var(--ease-out),
    box-shadow var(--t-hover) var(--ease-out);
}
button:active:not(:disabled),
a:active {
  transform: scale(0.97);
  transition-duration: var(--t-tap);
  transition-timing-function: var(--ease-out);
}
button:disabled,
.disabled { cursor: not-allowed; opacity: 0.54; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
main:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; }
html { scroll-padding-top: calc(var(--bar) + 16px); }
.skip {
  position: fixed;
  top: -100px;
  left: 16px;
  z-index: 40;
  background: var(--surface);
  padding: 11px 18px;
  border-radius: 12px;
}
.skip:focus { top: 12px; }
svg { display: block; max-width: 100%; }
.ic { width: 19px; height: 19px; flex: none; }
.wrap { width: min(90%, 1280px); margin: auto; }
.topbar { position: sticky; top: 0; z-index: 10; background: var(--surface); border-bottom: 1px solid var(--border); }
.headbar,
.brand,
.tools,
.nav,
.nav button,
.actions,
.hero .meta,
.btn,
.link,
.section-head,
h2,
.footline,
.switch,
.weeks,
.row,
.meta-line,
.kpi-label,
.route-line,
.hint,
.klass,
.alert,
.tag,
.empty,
.search-bar > div,
.eyebrow,
.exam,
.help,
.toast,
.time-block,
.status-note { display: flex; align-items: center; }
.headbar { height: var(--bar); justify-content: space-between; gap: 16px; }
.brand { gap: 10px; letter-spacing: 1.2px; font-size: 20px; font-weight: 800; line-height: 1.3; white-space: nowrap; }
.brand img { flex: none; object-fit: contain; }
[data-theme='light'] #emblem-dark,
[data-theme='dark'] #emblem-light { display: none; }
.brand small {
  display: block;
  letter-spacing: 1.45px;
  font-size: 9px;
  line-height: 1.5;
  color: var(--muted);
  font-weight: 700;
}
.nav { height: 100%; gap: clamp(6px, 1.55vw, 27px); }
.nav button {
  position: relative;
  height: 100%;
  white-space: nowrap;
  padding: 0 9px;
  gap: 8px;
  justify-content: center;
  font-weight: 550;
  color: var(--sub);
}
.nav button.active { color: var(--accent-text); font-weight: 700; }
.nav button:after {
  position: absolute;
  content: '';
  border-radius: 8px 8px 0 0;
  inset: auto 9px -1px;
  height: 3px;
  background: var(--accent);
  transform: scaleX(0);
  transition: transform 0.25s;
}
.nav button.active:after { transform: scaleX(1); }
.nav .ic { transition: transform 0.2s; }
.tools { gap: 6px; position: relative; }
.icon-btn,
.avatar,
.weeks button,
.tint,
.empty-icon { display: grid; place-items: center; flex: none; }
.icon-btn,
.avatar { width: 40px; height: 40px; border-radius: 50%; color: var(--sub); position: relative; }
.icon-btn .ic { width: 21px; height: 21px; }
.avatar { background: linear-gradient(130deg, var(--accent-soft), var(--sky)); color: var(--accent-text); }
.avatar .ic { width: 25px; height: 25px; }
#alertDot {
  position: absolute;
  right: 9px;
  top: 8px;
  width: 9px;
  height: 9px;
  background: var(--danger);
  border-radius: 50%;
  border: 1.5px solid var(--surface);
}
.divide { height: 24px; width: 1px; background: var(--border); margin: 0 10px 0 6px; }
.popover {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  max-height: 66vh;
  overflow: auto;
  width: min(358px, calc(100vw - 30px));
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--shadow-float);
  transform-origin: 90% 0;
  animation: popIn var(--t-switch) var(--ease-spring) both;
  overflow-wrap: anywhere;
}
.popover > strong { display: block; font-size: 17px; margin-bottom: 8px; }
.popover .row { font-size: 14px; padding: 11px 0; }
.alert { gap: 10px; font-size: 14px; align-items: flex-start; line-height: 1.7; padding: 11px 0; }
.alert .ic { margin-top: 2px; }
.alert strong { display: block; }
.alert + .alert { border-top: 1px solid var(--border); }
.alert-warn { color: var(--warn); }
.alert-danger { color: var(--danger); }
#dayChanged,
#problem,
#hot:not(:empty) {
  margin-bottom: var(--gap);
  border-radius: 16px;
  background: var(--sun);
  padding: 10px 20px;
  overflow-wrap: anywhere;
}
#dayChanged { color: var(--warn); padding: 14px; }
#problem { background: var(--danger-soft); color: var(--danger); padding: 17px; }
#problem:has(.phone-academic-help) { background: var(--sun); color: var(--text); }
.phone-academic-help { display: grid; gap: 9px; font-size: 14px; }
.phone-academic-help strong { font-size: 16px; }
.phone-academic-help .btn { min-height: 44px; padding: 9px 13px; }
.phone-academic-help .school-actions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
.phone-academic-help .school-actions .btn-primary { grid-column: 1 / -1; }
.phone-academic-help details { overflow-wrap: anywhere; }
#hot .alert strong { display: inline; margin-right: 14px; }
#hot .alert { padding: 4px 0; }
.hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 24px;
  border: 1px solid color-mix(in srgb, var(--accent) 12%, var(--border));
  background: linear-gradient(112deg, #efecff 0%, #e6f3ff 48%, #ddf7fa 82%, #e0f8ef 100%);
  box-shadow: var(--shadow);
  margin: 24px 0 var(--gap);
  min-height: clamp(194px, 15vw, 216px);
  display: flex;
  align-items: center;
  padding: 24px clamp(26px, 3vw, 48px);
}
.hero:before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 20% 115%, #ffffff90, transparent 52%),
    radial-gradient(ellipse at 68% 54%, #fff4d680, transparent 48%);
  z-index: -2;
}
.campus {
  position: absolute;
  bottom: 0;
  right: 0;
  height: 100%;
  max-width: 72%;
  width: auto;
  pointer-events: none;
  z-index: -1;
}
.hero-copy { animation: rise var(--t-page) var(--ease-out) both; }
h1 {
  overflow-wrap: anywhere;
  font-size: clamp(28px, 2.4vw, 36px);
  letter-spacing: -0.01em;
  font-weight: 700;
  line-height: 1.32;
  color: #19213b;
}
#hdrMeta {
  width: fit-content;
  max-width: 100%;
  gap: 8px;
  min-height: 28px;
  margin-top: 9px;
  flex-wrap: wrap;
  font-size: 14px;
  color: #596580;
  font-weight: 500;
  background: #ffffffd6;
  border: 1px solid #e6e9f4b0;
  border-radius: 10px;
  padding: 3px 8px 3px 10px;
}
#hdrMeta .ic { width: 17px; height: 17px; color: var(--accent); }
#hdrMeta .week {
  font-size: 13px;
  color: #5042c3;
  font-weight: 600;
  background: #efecff;
  border-radius: 7px;
  padding: 1px 8px;
  margin-left: 1px;
}
.actions { margin-top: 22px; gap: 12px; flex-wrap: wrap; }
.btn,
.link {
  display: inline-flex;
  justify-content: center;
  gap: 7px;
  font-size: 14px;
  white-space: nowrap;
  font-weight: 600;
}
.btn {
  padding: 0 17px;
  min-height: 40px;
  border-radius: var(--round-sm);
  background: var(--surface-alt);
  color: var(--sub);
}
.btn .ic,
.link .ic { width: 17px; height: 17px; }
.glass {
  background: #ffffffeb;
  color: #19213b;
  box-shadow: inset 0 0 0 1px rgba(230, 233, 244, 0.9), 0 2px 8px rgba(25, 33, 59, 0.04);
}
.btn-primary {
  background: var(--action);
  color: #fff;
  box-shadow: 0 4px 14px rgba(103, 85, 223, 0.22);
}
.link { color: var(--accent-text); min-height: 36px; gap: 4px; }
.link .ic { transition: transform var(--t-hover) var(--ease-spring); }
#status { font-size: 13px; color: #596580; }
#main:not([data-page='today']) .hero { min-height: 124px; padding-block: 22px; }
#main:not([data-page='today']) .hero-copy {
  display: grid;
  grid-template-columns: auto auto;
  column-gap: 32px;
  align-items: center;
}
#main:not([data-page='today']) .hero h1 { font-size: 29px; }
#main:not([data-page='today']) .actions { grid-column: 2; grid-row: 1/3; margin: 0; }
#main:not([data-page='today']) .campus { max-width: 49%; }
[data-theme='dark'] .hero {
  background: linear-gradient(118deg, #272547 0%, #212e4e 55%, #1d3544 100%);
  border-color: var(--border);
}
[data-theme='dark'] .hero:before { display: none; }
[data-theme='dark'] #hdrMeta { background: #2b3046d6; border-color: #393f5a; color: #b4bedb; }
[data-theme='dark'] #hdrMeta .week { background: #3c3766; color: #d6ceff; }
[data-theme='dark'] :is(h1, #status) { color: #f1f3ff; }
[data-theme='dark'] .campus { filter: brightness(0.72) saturate(0.84); }
[data-theme='dark'] .glass { background: #2b3046cc; color: #f1f3ff; box-shadow: inset 0 0 0 1px #4c547866; }
#loading { display: flex; gap: 12px; justify-content: center; color: var(--muted); font-size: 15px; padding: 9vh 0; }
.loader {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 3px solid var(--border);
  border-top-color: var(--accent);
}
.loader,
[aria-busy='true'] .ic { animation: spin 0.9s linear infinite; }
.view.active { animation: rise 0.28s ease-out; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gap); margin-bottom: var(--gap); }
.purple,
.c1 { --soft: var(--accent-soft); --ink: var(--accent-text); }
.blue,
.c2 { --soft: var(--sky); --ink: var(--sky-ink); }
.yellow,
.c3 { --soft: var(--sun); --ink: var(--warn); }
.green,
.c4 { --soft: var(--mint); --ink: var(--ok); }
.c5 { --soft: var(--danger-soft); --ink: var(--danger); }
.c6 { --soft: var(--cyan); --ink: var(--cyan-ink); }
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: start;
  text-align: left;
  background: linear-gradient(145deg, var(--soft) 0%, color-mix(in srgb, var(--soft) 72%, var(--surface)) 100%);
  padding: 20px 22px;
  min-height: 146px;
  border-radius: var(--round);
  isolation: isolate;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--ink) 9%, var(--border));
  box-shadow: var(--shadow);
  transition:
    transform var(--t-hover) var(--ease-spring),
    box-shadow var(--t-hover) var(--ease-out),
    border-color var(--t-hover) var(--ease-out);
}
.kpi-label { font-size: 14px; color: var(--sub); font-weight: 600; gap: 6px; }
.kpi-val,
.large-num {
  font-size: clamp(28px, 2.35vw, 38px);
  line-height: 1.18;
  font-weight: 700;
  letter-spacing: -0.025em;
  margin: 8px 0 9px;
}
.kpi-val { max-width: 77%; overflow-wrap: anywhere; }
.kpi-val.small { font-size: 23px; line-height: 1.7; }
.kpi-val small,
.large-num small { font-size: 14px; font-weight: 550; color: var(--sub); letter-spacing: 0; margin-left: 6px; }
.kpi-sub {
  display: block;
  max-width: 100%;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  font-size: 13px;
  color: var(--sub);
  margin-top: auto;
}
.tile-art {
  position: absolute;
  z-index: -1;
  width: 30%;
  max-width: 90px;
  right: 6%;
  top: 14%;
  filter: drop-shadow(0 6px 6px color-mix(in srgb, var(--ink) 10%, transparent));
  transition: transform 0.35s cubic-bezier(0.22, 1.6, 0.46, 1);
}
.grid-2 { display: grid; grid-template-columns: minmax(0, 1.38fr) minmax(0, 1fr); gap: var(--gap); align-items: start; }
.grid-2.equal { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.stack { display: grid; gap: var(--gap); min-width: 0; grid-template-columns: 100%; }
.card {
  background: var(--surface);
  border-radius: var(--round);
  padding: 22px 24px;
  box-shadow: var(--shadow);
  border: 1px solid var(--border);
  min-width: 0;
  overflow-wrap: anywhere;
}
#academicImport,
#noticeDialog,
#exportDialog {
  width: min(450px, calc(100vw - 28px));
  max-width: none;
  max-height: calc(100dvh - 32px);
  border: 1px solid var(--border);
  border-radius: var(--round);
  padding: 0;
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 24px 84px #17163836;
  overscroll-behavior: contain;
}
#academicImport { width: min(650px, calc(100vw - 28px)); padding: clamp(16px, 4vw, 26px); }
#academicImport[open] { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
#academicImport textarea { color: var(--text); border: 1px dashed var(--accent-text); background: var(--accent-soft); border-radius: 12px; padding: 16px; font: inherit; resize: none; }
#academicImport textarea::placeholder { color: var(--accent-text); }
#academicImport input { min-width: 0; max-width: 100%; }
#academicImport input[type=password] { flex: 1 1 10em; }
#academicImport .export-actions {
  position: sticky;
  bottom: 0;
  padding-block: 10px max(10px, env(safe-area-inset-bottom));
  margin-block: -10px;
  background: var(--surface);
  z-index: 1;
}
@media (max-width: 600px) {
  #academicImport .desk-scroll { max-height: 20dvh; }
  #academicImport .export-actions .desk-btn { flex: 1; min-height: 44px; }
}
#academicImport details > * { width: 100%; margin-block: 5px; }
#academicImport summary { cursor: pointer; color: var(--accent-text); }
#academicImport .desk-scroll { max-height: 30vh; overflow: auto; }
#academicImport [role=status] { color: var(--accent-text); font-weight: 600; }
#academicImport [role=status]:empty, #academicImport .desk-sensitive:empty { display: none; }
#academicImport::backdrop,
#noticeDialog::backdrop,
#exportDialog::backdrop { background: #12172f58; backdrop-filter: blur(4px); }
#noticeDialog {
  width: min(700px, calc(100vw - 28px));
  max-height: min(84dvh, 880px);
  --notice-pad: clamp(18px, 4vw, 34px);
}
#noticeDialog[open] { display: flex; flex-direction: column; }
.notice-bar, .notice-bar span { display: flex; align-items: center; gap: 9px; }
.notice-bar {
  justify-content: space-between;
  padding: 12px calc(var(--notice-pad) - 8px) 12px var(--notice-pad);
  border-bottom: 1px solid var(--border);
  color: var(--ok);
  font-weight: 650;
}
#noticeArticle { padding: 24px var(--notice-pad) 32px; overflow: auto; overflow-wrap: anywhere; overscroll-behavior: contain; }
#noticeArticle:focus-visible { outline-offset: -4px; }
#noticeTitle { display: block; font-size: clamp(19px, 3vw, 24px); line-height: 1.45; }
#noticeDate { margin: 9px 0 20px; }
#noticeBody { color: var(--sub); font-size: 16px; line-height: 1.95; white-space: pre-line; }
#noticeBody a { color: var(--accent-text); text-decoration: underline; text-underline-offset: 3px; }
#noticeBody[aria-busy] { color: var(--muted); }
#retryNotice { margin-top: 16px; }
.message-reader .notice-bar { color: var(--accent-text); }
#messageOriginal { margin-top: 22px; color: var(--accent-text); background: var(--accent-soft); }
#messageOriginal .ic { transform: rotate(-45deg); }
#messageStatus:not(:empty) { margin-top: 16px; }
#exportForm { padding: clamp(16px, 4vw, 26px); }
.export-head, .export-actions { display: flex; gap: 10px; }
.export-head { align-items: start; justify-content: space-between; }
#exportTitle { font-size: 22px; letter-spacing: 0.3px; }
#exportScope { margin-top: 5px; }
#closeExport { margin: -5px -6px 0 0; flex: none; color: var(--muted); }
#exportChoices { border: none; padding: 0; margin: 22px 0 0; min-width: 0; }
#exportChoices legend { padding: 0; font-weight: 650; font-size: 14px; color: var(--sub); }
.export-option {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 15px;
  font-weight: 650;
  cursor: pointer;
  transition: background-color 0.16s, border-color 0.16s;
}
.export-option .tint { height: 40px; width: 40px; border-radius: 12px; }
.export-option .tint .ic { height: 22px; width: 22px; }
.export-option small { margin-left: 3px; color: var(--muted); font-size: 13px; font-weight: 500; }
.export-option .meta { display: block; margin-top: 2px; font-weight: 400; }
.export-option input { width: 18px; height: 18px; margin: 0; accent-color: var(--action); cursor: pointer; }
.export-option:hover { border-color: var(--accent); }
.export-option:has(:checked) {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent-soft) 65%, var(--surface));
  box-shadow: inset 0 0 0 0.5px var(--accent);
}
.export-option:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
#exportDate { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
#firstMonday { padding: 6px 10px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px; }
#exportStatus:not(:empty) { margin-top: 14px; overflow-wrap: anywhere; color: var(--danger); font-size: 14px; }
.export-actions { justify-content: flex-end; margin-top: 24px; }
#downloadExport { min-width: 136px; min-height: 42px; }
@media (max-width: 450px) {
  .export-option { padding: 12px 10px; gap: 9px; font-size: 14px; }
  .export-option .tint { width: 34px; height: 34px; }
  .export-option .meta { font-size: 12px; }
  .export-actions { margin-top: 18px; }
  #downloadExport { flex: 1; }
}
.view > .card + .card { margin-top: var(--gap); }
.campus-links { margin-top: var(--gap); container-type: inline-size; }
.campus-sites {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 14px;
}
.campus-sites a {
  display: flex;
  flex: 1 1 266px;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 15px;
  color: var(--ink);
  background: var(--soft);
}
.campus-sites .tint { width: 40px; height: 40px; background: var(--surface); }
@container (min-width: 740px) {
  .campus-sites a { flex-basis: 30%; }
  .campus-sites a:nth-child(n+4) { flex-basis: 45%; }
}
@container (min-width: 1030px) {
  .campus-sites a:nth-child(n) { flex-basis: 23%; }
}
.campus-sites a:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
.campus-sites small { display: block; font-size: 13px; margin-top: 2px; color: var(--sub); }
.campus-sites .i-arrow { margin-left: auto; transform: rotate(-45deg); transition: transform 0.18s; }
.campus-sites a:is(:hover, :focus-visible) { box-shadow: inset 0 0 0 1px currentColor; }
.campus-sites a:is(:hover, :focus-visible) .i-arrow { transform: translate(2px, -2px) rotate(-45deg); }
.section-head,
.row,
.route-line,
.footline { justify-content: space-between; gap: 12px; }
.section-head { flex-wrap: wrap; min-height: 38px; margin-bottom: 9px; }
h2 { gap: 10px; font-size: clamp(18px, 1.3vw, 20px); line-height: 1.4; font-weight: 650; letter-spacing: -0.01em; }
.tint { width: 34px; height: 34px; border-radius: 11px; background: var(--soft); color: var(--ink); }
.tint .ic { height: 20px; width: 20px; }
.switch,
.weeks { padding: 4px; border-radius: 12px; background: var(--surface-alt); gap: 3px; }
.switch button,
.weeks button { min-height: 32px; padding: 0 14px; border-radius: 9px; font-size: 14px; color: var(--sub); }
.switch [aria-pressed='true'],
.weeks button:not(:disabled):hover {
  background: var(--surface);
  color: var(--accent-text);
  font-weight: 650;
  box-shadow: 0 1px 4px #33356416;
}
.footline { border-top: 1px solid var(--border); margin: 0 0 -6px; padding-top: 9px; }
.meta,
.row-sub,
.meta-line { font-size: 13px; color: var(--muted); line-height: 1.6; }
.meta-line { gap: 6px; flex-wrap: wrap; }
.meta-line .ic,
.hint .ic { width: 15px; height: 15px; }
.meta-line .ic:not(:first-child) { margin-left: 9px; }
.row,
.klass,
.exam,
.route { padding: 15px 0; }
.row + .row,
.klass + .klass,
.exam + .exam,
.route + .route { border-top: 1px solid var(--border); }
.row-title,
.route-line,
.course-name { font-size: 16px; font-weight: 650; line-height: 1.55; }
.row-sub,
.meta-line { margin-top: 4px; }
.row > div,
.klass > div,
.exam > div { min-width: 0; }
.tag {
  display: inline-flex;
  font-size: 13px;
  min-height: 26px;
  flex-shrink: 0;
  border-radius: 8px;
  background: var(--surface-alt);
  color: var(--muted);
  padding: 2px 9px;
  font-weight: 550;
  max-width: 43%;
}
.tag-accent { background: var(--accent-soft); color: var(--accent-text); }
.tag-ok { background: var(--mint); color: var(--ok); }
.tag-warn { background: var(--sun); color: var(--warn); }
.klass,
.exam { gap: 18px; }
.klass .time-block,
.exam .time-block {
  flex-direction: column;
  justify-content: center;
  min-width: 72px;
  line-height: 1.5;
  font-size: 18px;
  font-weight: 660;
}
.klass .time-block { align-items: flex-start; min-width: 61px; }
.time-block small { font-weight: 500; font-size: 13px; color: var(--muted); }
.course-info { border-left: 4px solid var(--stripe, #a997f4); padding-left: 16px; }
.klass:nth-child(3n + 2) { --stripe: #78c9eb; }
.klass:nth-child(3n) { --stripe: #71d3b1; }
.klass .tag,
.exam .tag { margin-left: auto; }
.exam .time-block {
  border-radius: 13px;
  background: var(--sun);
  color: var(--warn);
  min-width: 62px;
  min-height: 58px;
  font-size: 16px;
}
.exam-filter {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0;
  min-width: 300px;
  user-select: none;
  touch-action: pan-y pinch-zoom;
}
.exam-filter::before {
  content: '';
  position: absolute;
  grid-area: 1 / 1 / 2 / 2;
  inset: 0;
  border-radius: 9px;
  background: var(--surface);
  box-shadow: 0 2px 8px rgba(38, 44, 92, 0.09);
  transition: transform var(--t-switch) var(--ease-spring);
}
.exam-filter:has([value='finished']:checked)::before { transform: translateX(100%); }
.exam-filter:has([value='pending']:checked)::before { transform: translateX(200%); }
.exam-filter label {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  font-size: 14px;
  color: var(--sub);
  border-radius: 9px;
  cursor: pointer;
}
.exam-filter input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
.exam-filter label:has(:checked) { color: var(--accent-text); font-weight: 650; }
.exam-filter label:has(:focus-visible) { outline: 3px solid var(--accent); }
.exam-filter span { font-size: 13px; }
.exam.finished .time-block { background: var(--mint); color: var(--ok); }
.exam .time-block small { color: inherit; font-size: 12px; }
#termExams { container-type: inline-size; }
.exam-heading { display: flex; align-items: center; gap: 14px; }
#btnExamView { background: var(--accent-soft); color: var(--accent-text); padding: 0 12px; min-height: 44px; }
#btnExamView:hover { box-shadow: inset 0 0 0 1px currentColor; }
.exam-month-nav {
  width: fit-content;
  max-width: 100%;
  margin: 8px auto 14px;
  text-align: center;
}
.exam-month-nav > div { min-width: 120px; }
.exam-month-nav button { min-width: 44px; min-height: 44px; }
.exam-month + .exam-undated { margin-top: 24px; }
.exam-month-nav h3, .exam-undated h3 { font-size: 17px; font-weight: 700; margin: 0; }
.exam-calendar {
  table-layout: fixed;
  background: var(--border);
  border-spacing: 1px;
  border-radius: 14px;
  overflow: hidden;
}
.exam-calendar th { text-align: center; padding: 10px 0; background: var(--surface-alt); color: var(--sub); }
.exam-calendar th:nth-last-child(-n+2) { color: var(--accent-text); }
.exam-calendar td { height: 64px; vertical-align: top; background: var(--surface); padding: 6px; }
.exam-calendar .outside { background: var(--surface-alt); }
.exam-calendar time {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: var(--sub);
  font-weight: 600;
  border-radius: 50%;
}
.exam-calendar [aria-current] time { background: var(--action); color: white; }
.exam-event {
  margin-top: 4px;
  padding: 8px 9px;
  border-radius: 9px;
  color: var(--ink);
  background: var(--soft);
  font-size: 12px;
  line-height: 1.5;
}
.exam-event strong { display: block; margin: 3px 0; font-size: 14px; color: var(--text); }
.exam-event-time, .exam-done { font-weight: 650; }
.exam-event-time { font-size: 13px; }
.exam-done { margin-top: 4px; }
.exam-jump, .exam-agenda { display: none; }
@container (max-width: 830px) {
  .exam-calendar td { vertical-align: middle; text-align: center; height: 56px; padding: 2px; }
  .exam-calendar time { margin: auto; }
  .exam-calendar td:has(.exam-jump) time, .exam-event { display: none; }
  .exam-jump {
    display: block;
    width: 100%;
    min-height: 50px;
    font-weight: 700;
    border-radius: 9px;
    color: var(--ink);
    background: var(--soft);
  }
  .exam-jump small { display: block; font-size: 11px; }
  .exam-jump:focus-visible { outline-offset: -3px; }
  .exam-calendar [aria-current] .exam-jump { box-shadow: inset 0 0 0 2px var(--accent); }
  .exam-agenda { display: block; }
  .exam-agenda > div + div { border-top: 1px solid var(--border); }
  .exam-agenda > div:focus { background: var(--accent-soft); border-radius: 12px; }
}
@container (max-width: 745px) {
  .exam-heading { width: 100%; justify-content: space-between; gap: 6px; }
  #termExams .exam-filter { flex: 1; min-width: 0; order: 0; }
}
@container (max-width: 400px) {
  #btnExamView { padding: 0 8px; gap: 4px; font-size: 13px; }
  .exam-calendar th { font-size: 12px; }
  .exam-filter label { font-size: 13px; gap: 3px; }
  .exam-filter span { font-size: 12px; }
}

.route-line { flex-wrap: wrap; }
.route-name { display: flex; align-items: center; gap: 9px; }
.route-name .ic { color: var(--accent); width: 23px; }
.route-time {
  display: flex;
  align-items: center;
  gap: 9px;
  white-space: nowrap;
  color: var(--text);
  font-size: 21px;
  line-height: 1.3;
}
.route-time .tag { max-width: none; }
.route .meta-line { margin-top: 6px; align-items: baseline; display: block; }
.route .meta-line .ic { display: inline-block; vertical-align: -2px; margin-right: 5px; }
.route:nth-child(2n) .route-name .ic { color: var(--ok); }
.later { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 13px; }
.later span {
  font-size: 14px;
  background: var(--surface-alt);
  color: var(--sub);
  border-radius: 8px;
  padding: 5px 10px;
}
.notice-head { column-gap: 8px; }
.notice-filters { container-type: inline-size; margin: 5px 0; }
.switch.notice-filters button { padding-inline: 3px; flex: 1 0 auto; white-space: nowrap; }
@container (max-width: 342px) {
  .switch.notice-filters button { font-size: 13px; }
  .notice-filters button span { display: none; }
}
.notice-warning { color: var(--warn); margin-top: 8px; }
.notice-actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.read-all { color: var(--ok); }
.link.read-all:disabled { color: var(--muted); cursor: default; text-decoration: none; opacity: 0.78; }
.notice-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 8px;
  vertical-align: 0.12em;
  border-radius: 50%;
  background: var(--ok);
}
button.notice { width: 100%; text-align: left; }
.notice .row-title { font-size: 15px; font-weight: 550; overflow-wrap: anywhere; text-wrap: pretty; }
.notice .meta { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }
.notice .i-right { width: 15px; height: 15px; }
button.notice:is(:hover, :focus-visible) .row-title,
button.notice:is(:hover, :focus-visible) .i-right { color: var(--accent-text); }
button.notice:active:not(:disabled) { transform: none; }
.notice .notice-read { color: var(--muted); font-weight: 450; }
.notice .tag { margin-right: 7px; max-width: none; padding: 1px 6px; min-height: 22px; font-size: 12px; }
.empty {
  justify-content: center;
  flex-direction: column;
  text-align: center;
  gap: 9px;
  padding: 26px 12px;
  min-height: 137px;
  color: var(--muted);
  font-size: 14px;
}
.empty strong { font-size: 16px; color: var(--sub); font-weight: 600; }
.empty-icon { background: var(--soft); width: 50px; height: 50px; color: var(--ink); border-radius: 50%; }
.empty-icon svg { width: 25px; height: 25px; }
.help { font-size: 13px; gap: 6px; }

.weeks button { padding-inline: 8px; }
#weekIndicator { min-width: 95px; text-align: center; font-weight: 650; font-size: 14px; }
#btnThisWeek,
#btnThisExamMonth { color: var(--accent-text); background: var(--surface); }
.tt-wrap {
  --tt-bottom: 24px;
  overflow-x: auto;
  border-radius: 15px;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}
table { border-spacing: 0; width: 100%; text-align: left; font-size: 14px; }
.tt-table { table-layout: fixed; min-width: 842px; background: var(--border); border-spacing: 1px; font-size: 13px; }
.tt-table th,
.tt-period { text-align: center; background: var(--surface-alt); font-weight: 650; padding: 12px 0; color: var(--sub); }
.tt-table th { position: sticky; top: 0; z-index: 2; font-size: 14px; }
.tt-period { width: 69px; position: sticky; left: 0; z-index: 1; }
th.tt-period { z-index: 3; }
.tt-period .meta { font-weight: 450; font-size: 12px; }
/* Keep the table tracks shared between the period labels and every course. */
.tt-cell { padding: 0; vertical-align: top; background: var(--surface); height: 1px; }
.today-col { background: var(--accent-soft) !important; color: var(--accent-text) !important; }
.tt-stack { display: grid; height: 100%; gap: 2px; }
.tt-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  gap: 4px;
  min-width: 0;
  padding: 8px 7px;
  text-align: center;
  overflow-wrap: anywhere;
  color: var(--ink);
  background: var(--soft);
  border-radius: 6px;
  border-left: 3px solid var(--ink);
}
.tt-block > * { max-width: 100%; }
.tt-block:hover { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ink) 32%, transparent); }
.tt-block:focus-visible { outline-offset: -3px; }
.tt-block:active:not(:disabled) { transform: none; }
.tt-name { font-weight: 700; font-size: 15px; line-height: 1.45; }
.tt-meta { font-size: 13px; line-height: 1.5; }
.tt-meta:empty { display: none; }
.tt-conflict-badge {
  font-weight: 600;
  font-size: 12px;
  color: var(--danger);
  background: var(--danger-soft);
  padding: 2px 5px;
  border-radius: 5px;
}
@supports (grid-template-rows: subgrid) {
  .tt-table {
    display: grid;
    grid-template-columns: 80px repeat(7, minmax(min-content, 1fr));
    grid-template-rows: clamp(26px, 4.2dvh, 40px) repeat(12, minmax(0, 1fr));
    height: clamp(266px, 100dvh - var(--tt-top, 220px) - var(--tt-bottom), 940px);
    gap: 1px;
    padding: 1px;
    container: timetable / size;
  }
  .tt-table :is(thead, tbody, tr),
  .tt-stack { display: contents; }
  .tt-table th, .tt-period { display: flex; align-items: center; justify-content: center; padding: 0; }
  .tt-period { width: auto; flex-direction: column; line-height: 1.18; }
  .tt-period .meta { line-height: 1.18; }
  .tt-cell { height: auto; min-width: 0; }
  /* Each overlapping class occupies its own lane, using the same row lines as the period labels. */
  .tt-cell[rowspan] {
    display: grid;
    grid-template-rows: subgrid;
    grid-auto-flow: column dense;
    grid-auto-columns: minmax(108px, 1fr);
    column-gap: 2px;
    min-width: min-content;
  }
  .tt-block {
    align-self: stretch;
    justify-self: stretch;
    min-height: 0;
    padding: 1px 4px;
    gap: 0;
    position: relative;
    container: lesson / size;
  }
  .tt-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    font-size: 14px;
    line-height: 1.2;
  }
  .tt-meta {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    line-height: 1.2;
  }
  .tt-block > * { flex: none; }
  .tt-conflict-badge { line-height: 1.2; padding: 1px 4px; }
  @container timetable (height < 440px) {
    .tt-table tbody .tt-period { flex-direction: row; gap: 3px; font-size: 12px; }
    .tt-period .meta { font-size: 11px; }
  }
  @container lesson (height >= 110px) {
    .tt-name { -webkit-line-clamp: 3; font-size: 15px; }
    .tt-meta { font-size: 13px; }
  }
  @container lesson (height < 90px) {
    .tt-conflict-badge {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 6px;
      height: 6px;
      padding: 0;
      font-size: 0;
      background: var(--danger);
    }
  }
  @container lesson (height < 68px) {
    .tt-name { -webkit-line-clamp: 1; }
  }
  @container lesson (height < 51px) {
    .tt-meta:last-child { display: none; }
  }
  @container lesson (height < 35px) {
    .tt-meta { display: none; }
    .tt-name { font-size: 13px; }
  }
}
.drawer {
  padding: 15px 18px;
  margin: 15px 0;
  background: var(--accent-soft);
  color: var(--sub);
  border-radius: 14px;
  animation: rise 0.22s ease-out;
}
.drawer .meta,
.drawer .row-sub { color: var(--sub); }
.drawer .btn { background: var(--surface); }
.data-table { font-size: 14px; }
.data-table th { background: var(--surface-alt); font-weight: 600; color: var(--sub); }
.data-table th:first-child { border-radius: 8px 0 0 8px; }
.data-table th:last-child { border-radius: 0 8px 8px 0; }
.data-table :is(th, td) { padding: 11px 9px; }
.data-table :is(th, td):not(:first-child) { text-align: right; }
.data-table tr + tr td { border-top: 1px solid var(--border); }
${utilityStyle}
${pulseStyle}
button.inbox-message { width: 100%; text-align: left; }
.inbox-message .message-info { min-width: 0; margin-right: auto; }
.inbox-message .row-title, .inbox-message .row-sub { display: block; overflow-wrap: anywhere; }
.inbox-message .tag { margin-left: 8px; }
.inbox-message .i-right { width: 16px; height: 16px; color: var(--muted); }
button.inbox-message:is(:hover, :focus-visible) :is(.row-title, .i-right) { color: var(--accent-text); }
button.inbox-message:active:not(:disabled) { transform: none; }
#btnReadInbox { margin-left: auto; }
#btnReadInbox[aria-busy] { cursor: progress; }
@media (max-width: 460px) {
  .inbox-head #msgFilter { width: 100%; }
  .inbox-head #msgFilter button { flex: 1; }
}
#inboxSummaryMeta:not(:empty) {
  padding: 10px 14px;
  border-radius: 10px;
  margin: 14px 0 4px;
  background: var(--surface-alt);
  color: var(--sub);
}
.search-bar { margin: 22px 0 14px; }
.search-bar label { display: block; color: var(--sub); font-size: 14px; margin-bottom: 8px; }
.search-bar > div { position: relative; gap: 10px; }
.search-bar .ic { position: absolute; left: 15px; color: var(--muted); pointer-events: none; }
.search-bar input {
  flex: 1;
  min-width: 0;
  height: 46px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-alt);
  padding: 0 10px 0 43px;
  font-size: 16px;
}
input::placeholder { color: var(--muted); font-size: 14px; }
.search-bar .btn { min-height: 46px; }
.finder .empty { padding-block: 38px; }
.toast {
  position: fixed;
  bottom: 36px;
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  transform: translate(-50%, 14px) scale(0.96);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  max-width: min(92vw, 530px);
  width: max-content;
  border: 1px solid var(--border);
  padding: 12px 20px;
  border-radius: 14px;
  box-shadow: var(--shadow-float);
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  z-index: 65;
  overflow-wrap: anywhere;
  transition:
    opacity var(--t-switch) var(--ease-out),
    transform var(--t-switch) var(--ease-spring),
    visibility var(--t-switch) var(--ease-out);
}
.toast.show {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate(-50%, 0) scale(1);
}
.toast .ic {
  width: 18px;
  height: 18px;
  padding: 2px;
  border-radius: 50%;
  flex: none;
}
.toast[data-tone='ok'] { border-color: color-mix(in srgb, var(--ok) 28%, var(--border)); }
.toast[data-tone='ok'] .ic { background: var(--mint); color: var(--ok); }
.toast[data-tone='err'] { border-color: color-mix(in srgb, var(--danger) 30%, var(--border)); }
.toast[data-tone='err'] .ic { background: var(--danger-soft); color: var(--danger); }
.toast[data-tone='info'] .ic { background: var(--accent-soft); color: var(--accent-text); }
@keyframes popIn {
  from { opacity: 0; transform: translateY(-6px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes rise {
  from { opacity: 0.25; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@keyframes float {
  0%,
  100% { transform: translate(0); }
  50% { transform: translate(6px, -6px); }
}
@keyframes drift {
  from { transform: translateX(-12px); }
  to { transform: translateX(0); }
}
.clouds { animation: drift 4s ease-out; }
.plane { animation: float 3.5s ease-in-out; }
@media (hover: hover) {
  .tile:hover { transform: translateY(-3px); box-shadow: 0 9px 18px color-mix(in srgb, var(--ink) 11%, transparent); }
  .tile:hover .tile-art { transform: translateY(-4px) rotate(5deg) scale(1.055); }
  .btn:not(:disabled):hover,
  .avatar:hover { transform: translateY(-2px); box-shadow: 0 5px 15px #4e52851d; }
  .btn-primary:not(:disabled):hover { background: var(--action-hover); }
  .icon-btn:hover,
  .switch button:hover,
  .weeks button:hover,
  .nav button:hover,
  .link:hover { color: var(--accent-text); }
  .icon-btn:hover { background: var(--surface-alt); }
  .link:hover .i-right { transform: translateX(3px); }
  .link:hover .i-download { transform: translateY(2px); }
  .nav button:hover .ic { transform: translateY(-2px); }
  .link:hover { text-decoration: underline; text-underline-offset: 4px; }
  .hero:hover .plane { transform: translate(4px, -4px); transition: transform 0.4s; }
}
@media (max-width: 1210px) {
  .wrap { width: 93%; }
  :root { --gap: 16px; }
  .headbar { gap: 12px; }
  .nav { gap: 6px; }
  .nav button { font-size: 14px; padding: 0 7px; gap: 6px; }
  .card { padding: 18px; }
  .tile { min-height: 132px; padding: 17px; }
  .tile-art { width: 29%; right: 4%; top: 21%; }
  .kpi-label { font-size: 14px; }
  .kpi-sub { font-size: 12px; }
  .grid-2 { grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr); }
  .route-line { font-size: 15px; }
  .route-time { font-size: 19px; }
  .route-name { gap: 6px; }
  #main:not([data-page='today']) .hero-copy { column-gap: 18px; }
}
@media (max-width: 1030px) {
  .wrap { width: 94%; }
  .nav button { padding: 0 6px; }
  .nav .ic { display: none; }
  .tools { gap: 1px; }
  .divide { margin: 0 5px; }
  .brand { font-size: 18px; gap: 7px; }
  .brand small { letter-spacing: 1px; }
  .hero { margin-top: 16px; }
  .hero-copy { max-width: 100%; }
  #main:not([data-page='today']) .hero-copy { display: block; }
  #main:not([data-page='today']) .actions { margin-top: 14px; }
  #main:not([data-page='today']) .campus { max-width: 63%; }
  .hero .campus { max-width: 68%; }
  .card { padding: 16px; }
  .kpi-val { font-size: 26px; }
  .tile { padding: 15px; }
  .tile-art { width: 27%; top: 26%; }
  .klass,
  .exam { gap: 10px; }
  .course-info { padding-left: 10px; }
  .tag { font-size: 12px; padding: 2px 7px; }
  .route-line { gap: 6px; }
  .route-time { gap: 6px; }
  .route-name { font-size: 14px; }
  .route-name .ic { width: 18px; }
  .data-table :is(th, td) { padding: 10px 4px; }
}
@media (max-width: 860px) {
  :root { --bar: 62px; --gap: 14px; --round: 17px; }
  .nav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: calc(66px + env(safe-area-inset-bottom));
    padding: 4px 5px env(safe-area-inset-bottom);
    justify-content: space-evenly;
    gap: 0;
    background: var(--surface);
    border-top: 1px solid var(--border);
    box-shadow: 0 -6px 22px #35347007;
  }
  .nav .ic { display: block; width: 21px; height: 21px; }
  .nav button { flex: 1; flex-direction: column; gap: 3px; font-size: 12px; padding: 0; }
  .nav button:after { inset: -5px auto auto; width: 42px; border-radius: 0 0 5px 5px; }
  .nav span { display: none; }
  .nav b { display: block !important; font-weight: inherit; }
  html { scroll-padding-bottom: calc(84px + env(safe-area-inset-bottom)); }
  body { padding-bottom: calc(88px + env(safe-area-inset-bottom)); }
  .toast { bottom: calc(84px + env(safe-area-inset-bottom)); }
  .headbar .tools { gap: 6px; }
  .divide { margin-inline: 6px 10px; }
  .grid-2,
  .grid-2.equal { grid-template-columns: minmax(0, 1fr); }
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hero { min-height: 180px; padding: 22px; }
  .hero .campus { max-width: 66%; }
  #hdrMeta { font-size: 14px; gap: 6px; }
  .tile { padding: 16px 19px; min-height: 125px; }
  .tile-art { max-width: 80px; top: 14%; right: 6%; }
  .card { padding: 18px 20px; }
  .kpi-val { font-size: 28px; }
  .kpi-sub { font-size: 13px; }
  .btn,
  .icon-btn,
  .avatar,
  .link,
  .switch button,
  .exam-filter label,
  .weeks button { min-height: 44px; }
  .icon-btn,
  .avatar { width: 44px; }
  .switch,
  .weeks { padding: 2px; }
  .route-name { font-size: 16px; }
  .route-line { gap: 11px; }
  .route-time { font-size: 20px; }
  .tt-wrap { --tt-bottom: calc(90px + env(safe-area-inset-bottom)); }
  .switch button { padding: 0 14px; }
  .weeks button { min-width: 44px; }
}
@media (max-width: 650px) {
  .wrap { width: calc(100% - 30px); }
  :root { --gap: 12px; }
  .hero { padding: 20px 19px 96px; min-height: 232px; border-radius: 19px; margin-top: 14px; }
  .hero .campus { height: auto; width: 100%; max-width: none; bottom: 0; }
  h1 { font-size: 28px; }
  .actions { margin-top: 15px; gap: 9px; }
  #hdrMeta { font-size: 13px; margin-top: 6px; }
  .hero .btn { padding: 0 14px; font-size: 14px; }
  #main:not([data-page='today']) .hero { padding: 18px; min-height: 150px; }
  #main:not([data-page='today']) .hero h1 { font-size: 25px; }
  #main:not([data-page='today']) .campus { display: none; }
  #main:not([data-page='today']) .actions #status { position: static; }
  .card { padding: 15px 16px; }
  .tile { padding: 14px; min-height: 118px; }
  .kpi-label { font-size: 13px; }
  .kpi-val { font-size: 25px; margin: 7px 0; }
  .kpi-val small { font-size: 12px; margin-left: 3px; }
  .kpi-val.small { font-size: 18px; }
  .tile-art { right: 4%; width: 29%; top: 20%; }
  .kpi-sub { font-size: 12px; }
  .section-head { gap: 7px; margin-bottom: 6px; }
  .exam-filter { order: 1; width: 100%; min-width: 0; }
  h2 { font-size: 17px; gap: 8px; }
  .tint { width: 30px; height: 30px; border-radius: 10px; }
  .tint .ic { width: 18px; }
  .weekbar .weeks { order: 3; width: 100%; justify-content: space-between; }
  .weekbar { gap: 8px; }
  .meta-line,
  .meta,
  .row-sub,
  .link { font-size: 13px; }
  .tag { font-size: 12px; }
  .row,
  .klass,
  .exam,
  .route { padding: 13px 0; }
  .klass .time-block { min-width: 46px; font-size: 15px; }
  .course-info { border-left-width: 3px; }
  .course-name,
  .row-title { font-size: 15px; }
  .klass .meta-line { display: block; font-size: 12px; }
  .klass .meta-line .ic { display: none; }
  .klass .tag,
  .exam .tag { max-width: 74px; align-self: flex-start; }
  .route-line { gap: 7px; }
  .route-name { font-size: 15px; }
  .route-time { font-size: 18px; }
  .switch button { padding: 0 11px; }
  .footline { margin: 0 0 -8px; padding-top: 4px; }
  .data-table { font-size: 13px; }
  .search-bar input { padding-left: 35px; }
  .search-bar .ic { left: 10px; }
  .search-bar .btn { padding-inline: 14px; }
  .exam .time-block { min-width: 47px; font-size: 15px; }
  .brand img { width: 36px; height: 36px; }
  #main[data-page='today'] .hero { padding-bottom: calc(27vw + 14px); }
  #main[data-page='today'] .campus { max-width: 100%; width: 100%; right: 0; }
  .klass .meta-line > span ~ span:before { content: ' · '; }
  .hero .actions #status:not(:empty) {
    position: static;
    background: var(--surface);
    color: var(--text);
    padding: 3px 6px;
    border-radius: 6px;
  }
}
@media (max-width: 440px) {
  .headbar .tools { gap: 0; }
  .divide { margin: 0 7px 0 2px; }
  .kpi-val { font-size: 23px; }
  .kpi-val.small { font-size: 17px; }
  .kpi-sub { font-size: 11.5px; }
  .tile { padding: 13px 12px; min-height: 112px; }
  .tile-art { width: 27%; top: 23%; }

  .route-name { font-size: 14px; gap: 5px; }
  .route-time { gap: 5px; }
}
@media (max-width: 370px) {
  .wrap { width: calc(100% - 22px); }
  :root { --gap: 10px; }
  .hero { padding: 16px 12px 80px; }
  .hero .btn { font-size: 13px; padding: 0 11px; }
  #hdrMeta { gap: 4px; font-size: 12px; }
  #hdrMeta .week { padding: 2px 6px; }
  .card { padding: 13px 11px; }
  .notice-actions { gap: 8px; }
  .notice-actions .i-readAll { display: none; }
  .tile { padding: 12px 10px; min-height: 108px; }
  .tile-art { width: 23%; top: 13%; }
  .kpi-val { font-size: 21px; max-width: 100%; }
  .kpi-label { font-size: 12px; }
  .switch button { padding: 0 8px; }
  .klass,
  .exam { gap: 7px; }
  .klass .tag,
  .exam .tag { padding: 2px 4px; }
  .route-time .tag { padding-inline: 4px; }
}
/* Keep the timetable toolbar compact without changing other views. */
#main[data-page='schedule'] .hero {
  min-height: 0;
  margin-block: 10px;
  padding: 8px 18px;
  border-radius: 16px;
}
#main[data-page='schedule'] .hero-copy {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
#main[data-page='schedule'] .hero h1 { font-size: 21px; }
#main[data-page='schedule'] :is(#hdrMeta, .actions) { margin: 0; }
#main[data-page='schedule'] .actions { gap: 8px; }
#main[data-page='schedule'] #status:empty { display: none; }
.week-card { padding-block: 12px; }
.weekbar { margin-bottom: 8px; }
.term-toolbar, .term-jump {
  display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; min-width: 0;
  margin: 12px 0; padding: 12px 14px; border-radius: 16px;
  background: linear-gradient(110deg, var(--accent-soft), var(--surface));
  border: 1px solid var(--border);
}
.term-select { display: flex; align-items: center; gap: 9px; min-width: 0; max-width: 100%; }
.term-select > .ic { color: var(--accent-text); width: 19px; height: 19px; flex-shrink: 0; }
.term-select .cselect, .term-jump .cselect { max-width: 100%; min-width: 0; }
.term-toolbar > .desk-flex { margin: 0; gap: 8px; order: 2; margin-inline-start: auto; }
.term-toolbar .desk-btn, .term-jump .desk-btn { margin: 0; min-height: 38px; padding: 6px 13px; font-size: 14px; }
.term-toolbar .desk-btn:first-child { background: var(--accent); color: white; }
.term-toolbar .desk-btn:disabled { opacity: .55; }
.term-status, .term-jump > span:first-child {
  color: var(--sub); font-size: 13px; line-height: 1.55; font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.term-status { flex: 1 1 190px; }
.term-help { margin: 0 0 12px; padding: 14px; background: var(--sun); border-radius: 14px; overflow-wrap: anywhere; }
.term-jump { margin: 0 0 16px; }
.term-jump > span:first-child { font-weight: 650; color: var(--accent-text); }
@media (max-width: 700px) {
  .term-toolbar { padding: 10px 12px; gap: 7px; }
  .term-select, .term-toolbar > .desk-flex, .term-status { flex-basis: 100%; }
  .term-select .cselect, .term-toolbar .desk-btn { flex: 1; }
  .term-toolbar .desk-btn { min-height: 44px; }
  .term-jump { padding: 8px 10px; gap: 6px 10px; }
  .term-jump .cselect { flex: 1 1 132px; }
}
#view-schedule #hot:not(:empty) { margin-block: var(--gap) 0; }
#view-schedule #termExams { margin-top: var(--gap); }
#openSelection .ic { display: none; }
@media (max-width: 860px) {
  #main[data-page='schedule'] .hero { margin-block: 8px; padding: 5px 10px; }
  #main[data-page='schedule'] .hero-copy { gap: 8px; }
  #main[data-page='schedule'] .hero h1 { font-size: 18px; }
  #main[data-page='schedule'] .hero .campus { display: none; }
  .week-card { padding-block: 9px; }
}
@media (max-width: 650px) {
  .week-card { padding-block: 7px; }
  .weekbar { gap: 4px; margin-bottom: 5px; }
  #main[data-page='schedule'] .hero-copy { width: 100%; justify-content: space-between; flex-wrap: nowrap; }
  #main[data-page='schedule'] .hero h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; }
  #main[data-page='schedule'] .hero .btn { font-size: 0; width: 44px; gap: 0; padding: 0; }
  #main[data-page='schedule'] .hero .ic { width: 19px; height: 19px; }
  #main[data-page='schedule'] #openSelection .ic { display: block; }
  #main[data-page='schedule'] #hdrMeta { gap: 4px; font-size: 12px; padding-inline: 5px; }
  #main[data-page='schedule'] .actions { flex: none; }
  #main[data-page='schedule'] #hdrMeta .current-week { display: none; }
}
@media (max-width: 410px) {
  #main[data-page='schedule'] #hdrMeta .ic { display: none; }
}
@media (max-width: 650px) and (max-height: 640px) {
  .weekbar h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; }
  .weekbar { flex-wrap: nowrap; }
  .weekbar .weeks { flex: 1; order: 0; width: auto; min-width: 0; }
  .weekbar .link { width: 44px; font-size: 0; gap: 0; }
  #weekIndicator { min-width: 0; white-space: nowrap; }
  #btnThisWeek:disabled { display: none; }
}

/* UI Moments-inspired Leaf Tabs, Dialogs, Download Ring, Pull-to-Refresh, Custom Selects & Feedback */
.nav button { isolation: isolate; }
.nav.has-ink button::after { display: none; }
.nav .nav-ink {
  position: absolute;
  z-index: -1;
  inset: 15px -3px;
  height: auto;
  background: var(--accent-soft);
  border-radius: 12px;
  box-shadow: inset 0 -2.5px 0 var(--accent);
  pointer-events: none;
  transform-origin: center;
}
.nav button.active { background: transparent; }

/* Leaf sliding thumb for segmented switches and desk modal tabs */
.switch.has-leaf,
.desk-head.has-leaf { position: relative; isolation: isolate; }
.switch.has-leaf > button,
.desk-head.has-leaf > button { position: relative; z-index: 1; }
.switch.has-leaf > button[aria-pressed='true'] {
  background: transparent;
  box-shadow: none;
}
.desk-head.has-leaf > button.desk-selected {
  background: transparent;
}
.leaf-thumb {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 2px 8px rgba(38, 44, 92, 0.09);
  pointer-events: none;
  transition:
    transform var(--t-switch) var(--ease-spring),
    width var(--t-switch) var(--ease-spring),
    height var(--t-switch) var(--ease-spring),
    opacity var(--t-hover) var(--ease-out);
}
.desk-head.has-leaf > .leaf-thumb {
  background: var(--accent-soft);
  border-radius: 12px;
  box-shadow: none;
}

/* Smooth modal open & reverse collapse animations (sync dialog.open via allow-discrete) */
dialog {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
  transition:
    opacity var(--t-modal) var(--ease-out),
    transform var(--t-modal) var(--ease-spring),
    overlay var(--t-modal) allow-discrete,
    display var(--t-modal) allow-discrete;
}
dialog[open] {
  opacity: 1;
  /* Do not create a containing block for fixed menus after entering. */
  transform: none;
}
@starting-style {
  dialog[open] {
    opacity: 0;
    transform: translateY(10px) scale(0.95);
  }
}
dialog::backdrop {
  background: rgba(25, 33, 59, 0.34);
  backdrop-filter: blur(6px);
  opacity: 0;
  transition:
    opacity var(--t-modal) var(--ease-out),
    overlay var(--t-modal) allow-discrete,
    display var(--t-modal) allow-discrete;
}
[data-theme='dark'] dialog::backdrop {
  background: rgba(9, 11, 22, 0.62);
}
dialog[open]::backdrop { opacity: 1; }
@starting-style {
  dialog[open]::backdrop { opacity: 0; }
}

/* Styled destructive confirmation dialog */
#confirmDialog {
  width: min(410px, calc(100vw - 28px));
  border: 1px solid var(--border);
  border-radius: var(--round);
  background: var(--surface);
  color: var(--text);
  padding: 24px;
  margin: auto;
  box-shadow: var(--shadow-float);
}
.confirm-body { display: grid; gap: 12px; text-align: center; justify-items: center; }
.confirm-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: var(--accent-soft);
  color: var(--accent-text);
}
#confirmDialog.is-danger .confirm-icon {
  background: var(--danger-soft);
  color: var(--danger);
}
.confirm-icon .ic { width: 24px; height: 24px; }
#confirmTitle { font-size: 19px; font-weight: 700; }
#confirmDetail { font-size: 14px; line-height: 1.7; color: var(--sub); max-width: 34ch; }
.confirm-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: 100%; margin-top: 8px; }
.btn-danger {
  background: #be2f4c;
  color: #fff;
  box-shadow: 0 4px 12px rgba(200, 52, 83, 0.24);
}
.btn-danger:not(:disabled):hover { filter: brightness(1.06); }

/* Download Ring / Progress Ring feedback */
.ring-cue {
  display: none;
  width: 18px;
  height: 18px;
  flex: none;
  overflow: visible;
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[aria-busy='true'] .ring-cue,
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[data-result='ok'] .ring-cue {
  display: block;
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[aria-busy='true'] > .ic,
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[data-result='ok'] > .ic {
  display: none;
}
.ring-track {
  fill: none;
  stroke: currentColor;
  stroke-opacity: 0.22;
  stroke-width: 2.2;
}
.ring-arc {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-dasharray: 53.4;
  stroke-dashoffset: 38;
  transform-origin: 11px 11px;
  transform: rotate(-90deg);
  transition: stroke-dashoffset var(--t-switch) var(--ease-out);
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[aria-busy='true']:not(.has-progress) .ring-arc {
  animation: ringSpin 0.9s linear infinite;
}
.ring-tick {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 18;
  stroke-dashoffset: 18;
  opacity: 0;
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[data-result='ok'] .ring-arc {
  stroke-dashoffset: 0;
  stroke: var(--ok);
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport)[data-result='ok'] .ring-tick {
  opacity: 1;
  stroke: var(--ok);
  animation: tickDraw 320ms var(--ease-out) forwards;
}
:is(#btnRefresh, #btnSync, #btnQueryPower, #downloadExport).btn-primary[data-result='ok'] :is(.ring-arc, .ring-tick) {
  stroke: #ffffff;
}
@keyframes ringSpin { to { transform: rotate(270deg); } }
@keyframes tickDraw { to { stroke-dashoffset: 0; } }

/* Pull-to-Refresh header (0px height when idle; never affects desktop layout) */
.ptr {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  transition: height var(--t-switch) var(--ease-spring), opacity var(--t-hover) var(--ease-out);
}
.ptr.active { transition: none; }
.ptr-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  color: var(--sub);
  font-size: 13px;
  font-weight: 550;
}
.ptr.ready .ptr-pill { color: var(--accent-text); border-color: color-mix(in srgb, var(--accent) 35%, var(--border)); }
.ptr.done .ptr-pill { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 35%, var(--border)); }
.ptr-ring { width: 20px; height: 20px; flex: none; }
.ptr-track { fill: none; stroke: var(--border); stroke-width: 2.2; }
.ptr-arc {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-dasharray: 50.27;
  stroke-dashoffset: 50.27;
  transform-origin: 11px 11px;
  transform: rotate(-90deg);
}
.ptr.spinning .ptr-arc {
  stroke-dashoffset: 32;
  animation: ringSpin 0.85s linear infinite;
}
.ptr-check {
  fill: none;
  stroke: var(--ok);
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 18;
  stroke-dashoffset: 18;
  opacity: 0;
}
.ptr.done .ptr-arc { stroke: var(--ok); stroke-dashoffset: 0; }
.ptr.done .ptr-check { opacity: 1; animation: tickDraw 280ms var(--ease-out) forwards; }
.ptr.incomplete .ptr-pill { color: var(--warn); }
.ptr.incomplete .ptr-ring { display: none; }

/* Custom animated dropdown (.cselect) synced 2-way with native <select> */
.cselect {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  min-width: 0;
  max-width: 100%;
}
.cselect[hidden] { display: none !important; }
.cselect-native {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  pointer-events: none;
}
.cselect-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 38px;
  width: 100%;
  max-width: 100%;
  padding: 6px 11px 6px 13px;
  border-radius: var(--round-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  user-select: none;
  transition:
    border-color var(--t-hover) var(--ease-out),
    background-color var(--t-hover) var(--ease-out),
    box-shadow var(--t-hover) var(--ease-out),
    transform var(--t-tap) var(--ease-out);
}
.cselect-trigger.is-disabled { opacity: 0.54; cursor: not-allowed; }
.cselect-trigger:hover:not(.is-disabled) {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
  background: var(--surface);
}
.cselect.is-open .cselect-trigger,
.cselect-trigger:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.cselect-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cselect-trigger .ic {
  width: 15px;
  height: 15px;
  color: var(--muted);
  transition: transform var(--t-switch) var(--ease-spring), color var(--t-hover) var(--ease-out);
}
.cselect.is-open .cselect-trigger .ic {
  transform: rotate(180deg);
  color: var(--accent-text);
}
.cselect-menu {
  position: fixed;
  inset: auto;
  margin: 0;
  width: max-content;
  min-width: 168px;
  max-width: min(320px, 88vw);
  max-height: 260px;
  overflow: auto;
  overscroll-behavior: contain;
  z-index: 80;
  display: grid;
  gap: 2px;
  padding: 6px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-float);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform-origin: top center;
  transform: translateY(-6px) scale(0.96);
  transition:
    opacity var(--t-hover) var(--ease-out),
    transform var(--t-switch) var(--ease-spring),
    visibility var(--t-hover) var(--ease-out);
}
.cselect.drop-up .cselect-menu {
  transform-origin: bottom center;
}
.cselect.drop-up .cselect-menu:not(.show) {
  transform: translateY(6px) scale(0.96);
}
.cselect-menu.show {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateY(0) scale(1);
}
.cselect-opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 450;
  color: var(--sub);
  text-align: left;
  cursor: pointer;
  user-select: none;
  transition: background-color var(--t-tap) var(--ease-out), color var(--t-tap) var(--ease-out);
}
.cselect-opt.is-disabled { opacity: 0.45; cursor: not-allowed; }
.cselect-opt:hover:not(.is-disabled),
.cselect-trigger:focus-visible + .cselect-menu .highlighted {
  background: var(--surface-alt);
  color: var(--text);
}
.cselect-trigger:focus-visible + .cselect-menu .highlighted {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.cselect-opt.selected {
  background: var(--accent-soft);
  color: var(--accent-text);
  font-weight: 600;
}
.cselect-opt .ic {
  width: 15px;
  height: 15px;
  opacity: 0;
  color: var(--accent-text);
  transform: scale(0.6);
  transition: opacity var(--t-hover) var(--ease-out), transform var(--t-switch) var(--ease-spring);
}
.cselect-opt.selected .ic {
  opacity: 1;
  transform: scale(1);
}
.election-bar .cselect { width: 100%; }
.plan-actions .cselect-trigger { min-height: 34px; padding: 4px 9px 4px 11px; font-size: 13px; }
.campus-pager .cselect-trigger { min-height: 34px; padding: 4px 8px 4px 10px; font-size: 13px; }

/* Restrained error shake & SVG curve draw */
@keyframes uiShake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-4px); }
  45% { transform: translateX(4px); }
  70% { transform: translateX(-2px); }
  88% { transform: translateX(2px); }
}
.ui-shake { animation: uiShake 280ms var(--ease-out); }

.search-bar input:focus {
  background: var(--surface);
  border-color: var(--accent);
  box-shadow: 0 0 0 4px var(--accent-soft);
}
.search-bar > div:focus-within .ic { color: var(--accent-text); }
:is(#btnRefresh, #btnSync, #btnQueryPower)[aria-busy='true'] { cursor: progress; opacity: 0.9; }
#deskContent .task-check::before {
  content: '';
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-right: 6px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  vertical-align: -2px;
}
#deskContent .task-check.was-done::before { background: currentColor; box-shadow: inset 0 0 0 2px var(--surface); }
#deskContent .task-receipt { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--accent-text); }
.task-receipt::before {
  content: '✓';
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--surface);
}
.task-receipt.undone::before { content: '↶'; }
@media (max-width: 860px) {
  .nav .nav-ink {
    inset: 4px 6px auto;
    height: calc(100% - 8px);
    border-radius: 12px;
    box-shadow: inset 0 2.5px 0 var(--accent);
  }
}
@keyframes cuePop {
  0% { transform: scale(0.58); opacity: 0.25; }
  64% { transform: scale(1.12); }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes searchCue {
  0% { transform: translateX(0); }
  42% { transform: translateX(3px) rotate(-12deg) scale(1.12); }
  76% { transform: translateX(-1px) rotate(4deg); }
}
@keyframes viewForward {
  from { opacity: 0; transform: translateX(12px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes viewBack {
  from { opacity: 0; transform: translateX(-12px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes curveDraw {
  from { stroke-dasharray: 1200; stroke-dashoffset: 1200; }
  to { stroke-dasharray: 1200; stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: no-preference) {
  .view.active { animation: rise var(--t-page) var(--ease-out); }
  .view.active[data-dir='forward'] { animation: viewForward var(--t-page) var(--ease-out); }
  .view.active[data-dir='back'] { animation: viewBack var(--t-page) var(--ease-out); }
  .power-curve { animation: curveDraw 680ms var(--ease-out) both; }
  .search-bar input {
    transition:
      box-shadow var(--t-hover) var(--ease-out),
      background-color var(--t-hover) var(--ease-out),
      border-color var(--t-hover) var(--ease-out);
  }
  .search-bar > div:focus-within .ic { animation: searchCue 360ms var(--ease-spring); }
  .nav button.active .ic,
  .task-receipt::before { animation: cuePop 280ms var(--ease-spring); }
  .switch button,
  .weeks button,
  .desk-btn,
  .btn {
    transition:
      transform var(--t-hover) var(--ease-spring),
      background-color var(--t-hover) var(--ease-out),
      color var(--t-hover) var(--ease-out),
      box-shadow var(--t-hover) var(--ease-out);
  }
  :is(.btn, .weeks button, .switch button, .desk-btn):enabled:active {
    transform: scale(0.97);
    transition-duration: var(--t-tap);
  }
}
/* Shared workspace and academic library. Keep native focus visible in compact layouts. */
.term-library { margin: 0 0 14px; border: 1px solid var(--border); background:var(--surface); border-radius:18px; }
.term-library summary,.rf-floor-summary summary,.helper-policy summary {
  cursor:pointer; font-weight:650; padding:12px 16px; color:var(--accent-text);
}
.term-shelf { padding:0 14px 14px; }
.term-shelf input[type=number] { font:inherit; border:1px solid var(--border); background:var(--surface); color:var(--text); padding:8px; border-radius:10px; width:6em; }
.term-shelf label,.helper-policy label,.preview-step,.workspace-profiles label {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px;
}
.term-cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr)); gap:12px; margin:12px 0; }
.term-card,.workspace-profiles,.rf-floor-summary,.today-coach {
  padding:14px; border-radius:16px; background:var(--surface-alt); border:1px solid transparent;
  overflow-wrap:anywhere; min-width:0; transition:background .2s, border-color .2s;
}
.term-card,.workspace-profiles { display:grid; align-content:start; gap:5px; }
.term-card.selected { border-color:var(--accent); background:var(--accent-soft); }
.term-card small,.workspace-profiles small,.today-coach small { display:block; color:var(--sub); font-size:13px; }
.term-card .desk-flex,.workspace-profiles .desk-flex { margin:4px 0 0; }
.workspace-profiles { background:linear-gradient(118deg,var(--accent-soft),var(--sky)); margin-bottom:14px; }
.today-coach { display:flex; align-items:center; flex-wrap:wrap; gap:12px; margin:10px 0;
  background:linear-gradient(112deg,var(--mint),var(--sky)); }
.today-coach > svg { width:22px; height:22px; color:var(--accent-text); }
.today-coach > div:first-of-type { flex:1 1 200px; }
.today-coach .desk-flex { margin:0; }
.preview-step { flex-wrap:nowrap; align-items:flex-start; padding:9px; cursor:pointer; border-radius:12px; }
.preview-step input,.helper-policy input[type=checkbox],.workspace-profiles input[type=checkbox] { width:18px; min-width:18px; height:18px; accent-color:var(--accent); }
.preview-step:has(:checked),.room-floors button[aria-pressed=true] { background:var(--accent-soft); color:var(--accent-text); }
.helper-policy label { justify-content:space-between; margin:10px 0; }
.helper-policy input[type=number] { max-width:110px; }
.rf-floor-summary { padding:0 10px; margin:4px 0 10px; }
.room-floors { display:flex; flex-wrap:wrap; gap:6px; }
.pattern-view .desk-stats { grid-template-columns:repeat(auto-fit,minmax(min(156px,100%),1fr)); }
@keyframes campusArrive { from { transform:translateY(4px); opacity:.7 } to { transform:none; opacity:1 } }
html:not([data-motion=off]):not([data-motion=reduced]) :is(.term-library[open] .term-shelf,.rf-floor-summary[open] .room-floors,.workspace-profiles,.helper-policy[open] label) {
  animation:campusArrive .24s cubic-bezier(.2,.8,.25,1);
}
@media (hover:hover){ .term-card:hover,.preview-step:hover { border-color:var(--accent); } }
@media (max-width:520px) {
  .term-shelf .desk-flex,.term-shelf label,.today-coach .desk-flex { width:100%; justify-content:space-between; }
  .term-shelf .desk-btn,.today-coach .desk-btn { flex:1; }
  .workspace-profiles label,.preview-step { font-size:14px; }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::after,
  *::before { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
  .toast.show { transform: translate(-50%, 0); }
}
`;
