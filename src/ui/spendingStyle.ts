import { dormPowerStyle } from './dormPowerStyle.js';

export const spendingStyle = String.raw`
.bill {
  container:bill / inline-size; min-width:0; font-size:14px; font-variant-numeric:tabular-nums;
  --bil-line:1px solid var(--border);
}
.bill [hidden],.bill :is(.bill-private,.bill-status:empty,.bill-note:empty,.bill-totals:empty,.bill-grid:empty,.bill-scope:empty),
html.private .bill .desk-sensitive { display:none!important }
html.private .bill .bill-private { display:flex!important; padding:28px; background:var(--accent-soft); color:var(--accent-text); border-radius:18px }
.bill :where(.bill-tabs button,.bill-presets,.bill-month,.bill-month button,.desk-btn,.bill-pages,.bill-zero,.bill-private,.bill-empty) {
  display:flex; align-items:center; justify-content:center; gap:7px
}
.bill .ic { width:17px; height:17px; flex:none }
.bill-grid,.bill-energy { display:grid; grid-template-columns:minmax(0,1fr); gap:16px }
.bill .desk-btn { font-size:13px; min-height:36px; padding:7px 13px; white-space:nowrap }
.bill .desk-help { margin:0; font-size:12px; line-height:1.7; color:var(--muted) }
.bill .desk-flex { gap:10px; margin:0 }
.bill :is(.desk-flex label,.cselect) { min-width:0; max-width:100%; font-size:13px }
#deskContent .bill :is(input,select,.cselect-trigger) { height:38px; font-size:14px }
#deskContent .bill input:focus-visible { border-color:var(--accent); outline:0; box-shadow:0 0 0 3px var(--accent-soft) }
.bill-tabs {
  scroll-margin-top:calc(var(--bar) + 14px);  position:relative; display:grid; grid-template-columns:repeat(4,1fr); max-width:550px; border-bottom:var(--bil-line)
}
.bill-tabs button { font-size:15px; font-weight:650; height:47px; color:var(--sub); border-radius:12px 12px 0 0 }
.bill-tabs button:is(:hover,[aria-pressed=true]) { color:var(--accent-text) }
.bill-tabs button[aria-pressed=true] { background:linear-gradient(transparent,var(--accent-soft)) }
.bill-tabs i { position:absolute; bottom:-1px; width:25%; padding:0 12px; pointer-events:none }
.bill-tabs i::after { content:""; display:block; height:3px; background:var(--accent); border-radius:3px }
.bill-query,.bill-picker,.bill-note,.bill-caption,.bill-heading,#deskContent .bill-heading h3,.bill-legend {
  display:flex; align-items:center; gap:10px; min-width:0
}
.bill-query { gap:12px; flex-wrap:wrap; padding:10px; background:var(--surface-alt); border-radius:16px }
.bill-picker { color:var(--muted); gap:8px }
.bill-presets { padding:3px; border-radius:12px; background:var(--surface); gap:2px; margin-right:auto }
.bill-presets .desk-btn { color:var(--sub); min-height:33px; padding:5px 16px; border-radius:10px; background:none }
.bill-presets .desk-btn:is([aria-pressed=true],:hover) { box-shadow:none; background:var(--accent-soft); color:var(--accent-text) }
.bill-query>.primary { height:39px; padding-inline:20px }
.bill-query[aria-busy=true] .primary .ic { opacity:.5 }
.bill-note,.bill-status { margin: -4px 0 0; font-size:12px; gap:5px; flex-wrap:wrap; color:var(--sub); overflow-wrap:anywhere }
.bill-note span { flex:1 1 auto; min-width:0 }
.bill-note .ic { color:var(--ok) }
.bill-note.bill-partial { margin:0; background:var(--sun); padding:9px 13px; border-radius:12px; color:var(--warn) }
.bill-partial .ic { color:inherit }
.bill-partial .link { margin-left:auto; color:var(--accent-text) }
.bill-status.desk-error { color:var(--danger) }
.bill-empty,.bill-zero { min-height:160px; border-radius:18px; padding:24px; color:var(--sub); gap:14px }
.bill-empty { background:linear-gradient(112deg,var(--sky),var(--mint)); min-height:184px }
.bill-empty strong { display:block; font-size:19px; color:var(--text); margin-bottom:5px }
.bill-empty .desk-help { color:var(--sub); font-size:14px }
.bill-empty .tile-art { z-index:auto; position:static; width:100px; flex:none; max-width:35% }
.bill-zero { font-size:13px }
.bill .desk-stats { margin:0; gap:14px }
.bill .desk-stats>div { padding:16px; border-radius:17px; overflow:hidden; position:relative }
.bill .desk-stats .meta { display:block; font-size:13px; color:var(--sub); font-weight:550 }
.bill .desk-stats b { font-size:clamp(20px,2cqw,25px); letter-spacing:-.02em; margin-top:6px; line-height:1.3 }
.bill-totals .desk-stats { grid-template-columns:repeat(4,minmax(0,1fr)) }
.bill-totals .desk-stats>div {
  padding:18px 30% 18px 17px; background-image:linear-gradient(110deg,transparent,var(--surface) 195%);
  border:1px solid color-mix(in srgb,var(--text) 5%,transparent)
}
.bill-totals .desk-stats b { font-size:clamp(22px,2.55cqw,30px) }
.bill-totals small { font-size:.63em; margin-right:4px }
.bill-totals .desk-stats .bill-long { padding-right:10px }
.bill-long>.tile-art { display:none }
.bill-totals .tile-art { z-index:auto; position:absolute; top:50%; translate:0 -50%; right:4%; width:31%; max-width:83px }
.bill-pair { display:grid; grid-template-columns:1.17fr 1fr; gap:16px }
.bill-panel,.bill details.desk-box {
  min-width:0; border:var(--bil-line); border-radius:18px; padding:18px; margin:0;
  background:var(--surface); overflow-wrap:anywhere; box-shadow:0 3px 12px #3b427805
}
.bill-panel { display:flex; flex-direction:column; gap:14px }
.bill-heading,.bill-caption { justify-content:space-between; flex-wrap:wrap }
#deskContent .bill-heading h3 { margin:0; font-size:16px; line-height:1.4; gap:8px }
.bill-heading h3 .ic { width:31px; height:31px; border-radius:10px; padding:6px; color:var(--accent-text); background:var(--accent-soft) }
.bill-heading h3 .i-layers,.bill-heading h3 .i-people { color:var(--ok); background:var(--mint) }
.bill-heading h3 .i-pin,.bill-heading h3 .i-bolt { background:var(--sun); color:var(--warn) }
.bill-heading h3 .i-list,.bill-heading h3 .i-calendar { background:var(--sky); color:var(--sky-ink) }
.bill-heading>small,.bill-caption,.bill-caption small { color:var(--sub); font-size:12px }
.bill-caption strong { font-size:14px; color:var(--text) }
.bill :is(.desk-scroll,.desk-line,.desk-line>div) { min-width:0 }
.bill .desk-table { min-width:0; width:100%; font-size:13px }
.bill .desk-table :is(th,td) { padding:10px 6px; white-space:normal; overflow-wrap:anywhere }
.bill .desk-table :is(th,td):last-child { text-align:right }
.bill .desk-table th { background:var(--surface-alt) }
.bill .desk-line { margin:0; padding:10px 0 }
.bill details.desk-box { background:var(--surface-alt); border-color:transparent }
.bill details.desk-box summary { display:flex; align-items:center; gap:9px; cursor:pointer; color:var(--text); font-weight:650; font-size:15px }
.bill details.desk-box[open]>:not(summary) { margin-top:14px }
.bill details.desk-box summary::-webkit-details-marker { display:none }
.bill details.desk-box summary .i-chevron { margin-left:auto }
.bill details.desk-box[open] > summary .i-chevron { transform:rotate(180deg) }
.bill details.desk-box>.desk-flex>.desk-btn { color:var(--accent-text); background:var(--surface); box-shadow:var(--shadow) }
#deskContent .bill details.desk-box h3 { font-size:14px; border-top:var(--bil-line); padding-top:16px }
.bill details.desk-box[open] summary { color:var(--accent-text) }
.bill .bill-share,.bill .bill-budget { background:linear-gradient(122deg,var(--accent-soft),var(--surface) 86%) }
.bill-share .desk-help { color:var(--accent-text); font-size:16px; font-weight:650 }
.bill-budget { display:grid; align-items:center; grid-template-columns:auto 1fr; column-gap:8% }
.bill-budget .bill-heading { grid-column:1/-1 }
.bill-budget-state { font-size:13px; color:var(--sub) }
.bill-meter { margin:8px 0; height:7px; border-radius:10px; background:var(--border); overflow:hidden }
.bill-meter i { display:block; background:var(--accent); height:100%; border-radius:inherit }
.bill-budget-state:has(.desk-error) .bill-meter i { background:var(--danger) }
.bill-energy .bill-trend { --bar-color:#259f8a; --bar-tip:#78d8b5 }
.bill .bill-energy .desk-stats>div:first-child { background:var(--mint) }
.bill .bill-energy .desk-stats>div:last-child { background:var(--accent-soft) }
.bill-plot { flex:1; display:flex; flex-direction:column; gap:9px; min-width:0 }
.bill-plot .bill-caption span { color:var(--text); font-weight:600; font-size:14px }
.bill-columns {
  flex:1; display:flex; min-height:168px; overflow-x:auto; padding:0 2px 5px; scrollbar-width:thin;
  scrollbar-color:var(--border) transparent; background:repeating-linear-gradient(to bottom,var(--border) 0 1px,transparent 1px 25%) 0 26px / 100% calc(100% - 53px) no-repeat
}
.bill-columns .bill-bar {
  display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:5px; flex:1 0 41px;
  color:var(--sub); font:inherit; font-size:11px; padding:26px 0 0; border-radius:9px
}
.bill-bar:focus-visible { outline-offset:-2px }
.bill-bar:is(:hover,:focus-visible) { background:color-mix(in srgb,var(--accent-soft) 55%,transparent); color:var(--accent-text) }
.bill-track { width:min(41%,29px); flex:1; position:relative }
.bill-track i {
  position:absolute; bottom:0; left:0; width:100%; min-height:2px; height:var(--ratio); border-radius:7px 7px 3px 3px;
  background:linear-gradient(var(--bar-tip,#9988ff),var(--bar-color,var(--accent))); font-style:normal; transform-origin:bottom
}
.bill-track small { white-space:nowrap; position:absolute; bottom:100%; margin-bottom:2px; left:50%; transform:translateX(-50%); font-size:11px; font-weight:650; color:var(--sub) }
.bill-bar:is(:hover,:focus-visible) small { color:var(--accent-text) }
.bill-breakdown { display:flex; flex:1; align-items:center; justify-content:space-evenly; gap:clamp(10px,2cqw,28px) }
.bill-ring {
  position:relative; display:grid; place-items:center; aspect-ratio:1; width:38%; max-width:170px; flex:none; border-radius:50%;
}
.bill-ring svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible }
.bill-ring circle { cursor:pointer; fill:none; stroke-width:12 }
.bill-ring circle.active { stroke-width:15 }
@media (prefers-reduced-motion:no-preference) {
  .bill-ring circle { transition:stroke-width .24s var(--ease-spring) }
}
.bill-ring>div { width:74%; height:74%; border-radius:50%; background:var(--surface); display:grid; align-content:center; justify-items:center; padding:8% }
.bill-ring small { font-size:12px; color:var(--sub); line-height:1.3; text-align:center; overflow:hidden; max-height:2.6em }
.bill-ring strong { font-size:clamp(14px,1.65cqw,19px); line-height:1.3; margin-top:4px; text-align:center }
.bill-key,.bill-shops { display:grid; align-content:start; max-height:248px; scrollbar-width:thin; overflow-y:auto; scrollbar-color:var(--border) transparent }
.bill-key { min-width:0; flex:1 }
.bill .bill-key-row,.bill .bill-shop {
  display:grid; width:100%; min-width:0; grid-template-columns:auto minmax(0,1fr) auto auto auto; gap:8px; padding:9px 5px;
  text-align:left; background:transparent; font-size:13px; font-weight:500; color:var(--text); border-radius:9px
}
.bill .bill-key-row::before { content:""; width:9px; height:9px; background:var(--slice); border-radius:50% }
.bill :is(.bill-key-row,.bill-shop) span { white-space:normal; overflow-wrap:anywhere }
.bill :is(.bill-key-row,.bill-shop):is(:hover,:focus-visible) { background:var(--surface-alt); color:var(--accent-text); transform:none; box-shadow:none }
.bill :is(.bill-key-row,.bill-shop):focus-visible { outline-offset:-2px }
.bill :is(.bill-key-row,.bill-shop) small { color:var(--muted); font-size:12px }
.bill :is(.bill-key-row,.bill-shop) .ic { color:var(--aux); width:14px }
.bill-shops { max-height:294px }
.bill .bill-shop { gap:11px; padding:11px 6px; font-size:14px }
.bill-shop i { font-style:normal; font-size:11px; font-weight:700; display:grid; place-items:center; width:26px; height:26px; border-radius:8px; background:var(--surface-alt); color:var(--sub) }
.bill-shop:first-child i { background:var(--sun); color:var(--warn) }
.bill-shop:nth-child(2) i { background:var(--sky); color:var(--sky-ink) }
.bill-shop:nth-child(3) i { background:var(--mint); color:var(--ok) }
.bill-month strong { font-size:13px; font-weight:600 }
.bill-month button { width:30px; height:30px; background:var(--surface-alt); border-radius:10px; color:var(--sub) }
.bill-month button:disabled { opacity:.4; cursor:default }
.bill-month button:enabled:hover { background:var(--accent-soft); color:var(--accent-text) }
.bill-calendar .heat { gap:5px }
.bill-calendar .heat small { color:var(--muted); font-weight:550; padding-bottom:3px }
.bill-calendar .heat button { padding:4px 0; min-height:33px; font-weight:550; border-radius:9px; background-image:none }
.bill-calendar .heat-0 { background-color:var(--surface-alt) }
.bill-calendar .heat button[aria-current=date] { box-shadow:inset 0 0 0 2px var(--accent) }
.bill-calendar .heat button:is(:hover,:focus-visible) { background:var(--action); color:white; box-shadow:0 3px 10px #5c4df431 }
.bill-calendar .bill-caption { margin-top:auto }
.bill-legend { gap:4px }
.bill-legend i { width:12px; height:12px; border-radius:4px; background:var(--accent-soft) }
.bill-legend i:nth-child(2) { background:#c9c3ff }
.bill-legend i:nth-child(3) { background:#978de4 }
.bill-legend i:last-of-type { background:#6553c9 }
.bill-search { display:flex; align-items:center; gap:10px }
.bill-text { flex:1; position:relative; min-width:0 }
.bill-text>.ic { position:absolute; left:12px; top:50%; transform:translateY(-50%); color:var(--muted) }
#deskContent .bill .bill-text input { padding-left:37px; width:100% }
.bill-scope { background:var(--accent-soft); color:var(--accent-text); border-radius:10px; padding:5px 10px; font-weight:650 }
.bill-ledger .bill-caption { justify-content:flex-start }
.bill-caption>.desk-btn { margin-left:auto; background:none; font-size:12px; color:var(--accent-text); min-height:30px; padding:4px }
.bill-table { width:100%; font-size:14px; border-spacing:0 }
.bill-table :is(th,td) { padding:12px 10px; text-align:left; color:var(--sub) }
.bill-table th { background:var(--surface-alt); font-size:13px }
.bill-table th:first-child { border-radius:12px 0 0 12px; width:16% }
.bill-table th:last-child { border-radius:0 12px 12px 0; width:16% }
.bill-table th:is(:nth-child(3),:nth-child(4)) { width:18% }
.bill-table td { border-bottom:var(--bil-line); overflow-wrap:anywhere }
.bill-table td:nth-child(2),.bill-table td:last-child { color:var(--text); font-weight:600 }
.bill-table :is(td,th):last-child { text-align:right }
.bill-table .bill-in td:last-child { color:var(--ok) }
.bill-table td span { background:var(--accent-soft); color:var(--accent-text); font-size:12px; font-weight:600; padding:4px 9px; border-radius:9px; display:inline-block }
.bill-in td span { background:var(--mint); color:var(--ok) }
.bill-unknown td span { background:var(--sun); color:var(--warn) }
.bill-table tbody tr:hover { background:var(--surface-alt) }
.bill-pages { margin-top:16px; gap:16px; color:var(--sub); font-size:13px }
@container bill (max-width:930px) {
  .bill-pair { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .bill-panel,.bill details.desk-box { padding:14px }
  .bill-grid,.bill-pair,.bill-energy,.bill .desk-stats { gap:12px }
  .bill-query { gap:8px }
  .bill-presets .desk-btn { padding-inline:12px }
  .bill-totals .desk-stats b { font-size:21px }
  .bill-totals .desk-stats>div { padding-left:13px }
  .bill .bill-key-row { gap:5px; padding-inline:2px; font-size:12px }
  .bill-breakdown { flex-direction:column; gap:12px }
  .bill-key { width:100%; max-height:134px }
  .bill-ring { width:128px }
  .bill-ring strong { font-size:16px }
}
@container bill (max-width:735px) {
  .bill-presets { width:100% }
  .bill-presets .desk-btn { flex:1 }
  .bill-picker { flex:1 }
  #deskContent .bill-picker input { flex:1; min-width:0; width:0 }
  .bill-totals .desk-stats { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .bill-pair { grid-template-columns:minmax(0,1fr) }
  .bill-grid { gap:12px }
  .bill-breakdown { flex-direction:row }
  .bill-key { max-height:224px }
  .bill-budget { display:flex; align-items:stretch; gap:10px }
  .bill .bill-key-row { font-size:13px; gap:8px }
  .bill-columns { min-height:148px }
  .bill-columns .bill-bar { flex-basis:38px; font-size:10px }
  .bill-table,.bill-table tbody { display:block }
  .bill-table thead { position:absolute; height:1px; width:1px; overflow:hidden; clip-path:inset(50%) }
  .bill-table tr { display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:center; border-top:var(--bil-line); padding:11px 0; gap:4px 8px }
  .bill-table td { border:0; padding:0; font-size:12px }
  .bill-table td:nth-child(2) { grid-column:1/3; grid-row:1; font-size:14px }
  .bill-table td:last-child { grid-column:3; grid-row:1; font-size:14px }
  .bill-table td:nth-child(4) { justify-self:end }
  .bill-table td span { padding:2px 7px }
}
@container bill (max-width:510px) {
  .bill-tabs button { font-size:13px; flex-direction:column; height:62px; gap:4px }
  .bill-tabs i { padding-inline:4px }
  .bill-query { padding:8px }
  .bill-picker { flex-basis:100%; gap:4px }
  .bill-query>.primary { width:100% }
  #deskContent .bill :is(input,select,.cselect-trigger) { font-size:16px; height:41px }
  #deskContent .bill-picker input { font-size:13px; padding-inline:7px }
  .bill .desk-stats { gap:8px }
  .bill .desk-stats>div { border-radius:14px; padding:13px }
  .bill-totals .desk-stats>div { padding:13px 27% 13px 11px }
  .bill .desk-stats .meta { font-size:12px }
  .bill .desk-stats b { font-size:19px }
  .bill-totals .tile-art { width:27%; top:41% }
  .bill :is(.bill-energy,.bill-forecast,.bill-compare) .desk-stats { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .bill :is(.bill-energy,.bill-forecast) .desk-stats>div:first-child { grid-column:1/-1 }
  .bill .bill-shop { font-size:13px; padding-inline:2px; gap:6px }
  .bill-breakdown { flex-direction:column }
  .bill-ring { width:146px }
  .bill-ring strong { font-size:17px }
  .bill-empty { flex-direction:column; gap:5px; text-align:center; padding:19px }
  .bill-empty .desk-help { font-size:13px }
  .bill-search { flex-wrap:wrap }
  .bill-text { flex:1 0 100% }
  .bill-search>.cselect { width:100% }
  .bill .desk-flex label { flex:1 0 auto }
  .bill .desk-flex label input { flex:1 }
  .bill .desk-flex>* { max-width:100% }
  .bill details.desk-box>.desk-flex>:is(.desk-btn,.cselect,input),
  #deskContent .bill details.desk-box>.desk-flex>input,.bill .bill-budget button { width:100% }
  .bill details.desk-box>.desk-flex>label { flex-basis:100% }
  #deskContent .bill details.desk-box>.desk-flex>label>input { width:90px }
  .bill-panel,.bill details.desk-box { padding:12px; gap:12px; border-radius:15px }
  .bill-heading { gap:6px }
  #deskContent .bill-heading h3 { font-size:15px; gap:6px }
  .bill-heading h3 .ic { width:26px; height:26px; padding:5px }
  .bill-note { line-height:1.6; align-items:start; display:grid; grid-template-columns:auto 1fr; gap:4px }
  .bill-note .ic { margin-top:1px }
  .bill-note span,.bill-partial .link { grid-column:2 }
  .bill-calendar .heat { gap:4px }
  .bill-caption { gap:6px }
  .bill .bill-calendar .heat button { font-size:12px; padding:4px 0 }
}
@container bill (max-width:345px) {
  .bill-tabs button { font-size:12px }
  .bill-totals .tile-art { width:23%; right:5%; top:29% }
  .bill-totals .desk-stats>div { padding:10px }
  .bill .desk-stats b { font-size:17px }
  .bill .bill-key-row { gap:5px }
  .bill-picker .ic { display:none }
  #deskContent .bill-picker input { font-size:12px; padding-inline:4px; text-align:center }
  .campus-dates .bill-picker input::-webkit-calendar-picker-indicator { display:none }
  .bill-columns .bill-bar { flex-basis:31px }
  .bill-track small { font-size:10px }
  .bill-table tr { grid-template-columns:minmax(0,1fr) minmax(0,.6fr) minmax(0,.9fr) }
  .bill-month { margin-left:auto }
}
@media (prefers-reduced-motion:no-preference) {
  .bill details.desk-box > summary .i-chevron { transition:transform var(--t-switch) var(--ease-out) }
  .bill-tabs i { transition:transform .32s cubic-bezier(.22,1,.36,1) }
  .bill-tabs button,.bill .tile-art,.bill :is(.bill-key-row,.bill-shop) .ic,.bill-calendar .heat button { transition:transform .24s var(--ease-spring),background .2s,color .2s }
  .bill-totals .desk-stats>div,.bill-empty .tile-art { animation:campus-enter .38s var(--ease-out) backwards }
  .bill-totals .desk-stats>div:nth-child(2) { animation-delay:40ms }
  .bill-totals .desk-stats>div:nth-child(3) { animation-delay:80ms }
  .bill-totals .desk-stats>div:nth-child(4) { animation-delay:120ms }
  .bill-totals .desk-stats>div:hover .tile-art { transform:translateY(-3px) rotate(5deg) scale(1.06) }
  .bill :is(.bill-key-row,.bill-shop):hover .ic { transform:translateX(2px) }
  .bill-calendar .heat button:hover { transform:translateY(-2px) }
  .bill-meter i { transform-origin:left }
  .bill-meter i { transition:width .3s var(--ease-out) }
  .bill-track i { animation:bill-fill .48s var(--ease-out) var(--delay,0s) backwards }
  .bill-ring { animation:bill-orbit .45s var(--ease-out) }
  @keyframes bill-fill { from {opacity:.3;scale:1 .1} }
  @keyframes bill-orbit { from {opacity:0;transform:scale(.88) rotate(-12deg)} }
}
${dormPowerStyle}
`;
