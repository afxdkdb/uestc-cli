export const gradeStyle = String.raw`
.marks { container:marks / inline-size; min-width:0; font-size:14px; font-variant-numeric:tabular-nums }
.marks [hidden],#view-grade .marks-services [hidden] { display:none !important }
.marks-head,.marks-head h2,.marks-head .desk-btn,.marks-tabs,.marks-tabs button,.marks-meta,.marks-actions,
.marks-actions .desk-btn,.marks-calc-title,.marks-private,.marks-no-results { display:flex;align-items:center;gap:8px }
.marks-head { flex-wrap:wrap; margin-bottom:18px }
#deskContent .marks-head h2 { margin:0 auto 0 0; font-size:20px; gap:10px }
.marks .ic { width:17px; height:17px; flex:none }
.marks-head h2 .ic { padding:8px; width:36px; height:36px; border-radius:12px; background:var(--accent-soft); color:var(--accent-text) }
.marks-head .desk-btn { min-height:36px; padding:6px 12px; font-size:13px; gap:6px }
.marks-head .desk-btn:last-child { background:none; padding-right:2px }
.marks-head .desk-btn:hover { color:var(--accent-text) }
.marks-totals { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; margin-bottom:12px }
.marks-totals:empty { display:none }
.marks-stat {
  --base:var(--accent-soft); --ink:var(--accent-text); position:relative; isolation:isolate; min-width:0;
  display:grid; gap:6px; padding:18px; overflow:hidden; border-radius:18px; background:var(--base);
  background:linear-gradient(112deg,var(--base),color-mix(in srgb,var(--base) 76%,var(--surface)));
  border:1px solid color-mix(in srgb,var(--ink) 11%,var(--base)); color:var(--sub); font-weight:600
}
.marks-stat:nth-child(2) { --base:var(--sky); --ink:var(--sky-ink) }
.marks-stat:nth-child(3) { --base:var(--mint); --ink:var(--ok) }
.marks-stat:nth-child(4) { --base:var(--sun); --ink:var(--warn) }
.marks-stat > div { display:grid; gap:6px }
.marks-work[data-section=analytics] .marks-base,.marks-work:not([data-section=analytics]) .marks-insight,
.marks-work:not([data-section=scores]) .marks-all { display:none }
.marks-stat strong { font-size:clamp(23px,3.1cqw,31px); color:var(--text); line-height:1.2; letter-spacing:-.02em }
.marks-stat .tile-art { width:34%; right:5%; top:50%; translate:0 -50%; max-width:82px }
.marks-tabs {
  position:relative; gap:0; width:min(100%,512px); margin:0 0 14px;
  --count:4; border-bottom:1px solid var(--border)
}
#campusDesk .marks-tabs { --count:3; max-width:390px }
.marks-tabs button {
  flex:1; justify-content:center; min-width:0; height:48px; font-size:15px; font-weight:600;
  color:var(--sub); border-radius:12px 12px 0 0
}
.marks-tabs button:is([aria-pressed=true],:hover) { color:var(--accent-text) }
.marks-tabs button[aria-pressed=true] { background:linear-gradient(0deg,var(--accent-soft),transparent 90%) }
.marks-tabs i { position:absolute; bottom:-1px; left:0; width:calc(100% / var(--count)); pointer-events:none }
.marks-tabs i::before { content:''; display:block; height:3px; margin-inline:12%; border-radius:3px; background:var(--accent) }
.marks .grade-controls {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(170px,22%) minmax(116px,14%) auto auto;
  position:static; padding:10px; gap:9px; background:var(--surface-alt); border-radius:16px
}
.marks .grade-controls :is(.desk-btn,.cselect-trigger) { min-height:40px; border-radius:11px; font-size:14px }
.marks .grade-controls .desk-btn:not(.primary) { background:var(--surface); border:1px solid var(--border) }
.marks .grade-controls .desk-btn:not(.primary):hover,.marks-actions button:hover { color:var(--accent-text); background:var(--accent-soft) }
.marks .grade-search { min-width:0 }
#deskContent .marks .grade-search input { width:100%; height:40px; border-radius:11px }
.marks .grade-search .ic { color:var(--muted) }
.marks-meta { justify-content:space-between; gap:6px 16px; flex-wrap:wrap; margin:10px 0 13px; min-height:32px }
.marks-meta .desk-help { margin:0; color:var(--sub); font-size:12px }
.marks-actions { gap:4px; flex-wrap:wrap }
.marks-actions .desk-btn { color:var(--accent-text); font-size:13px; padding:6px 8px; min-height:32px; gap:4px; background:transparent }
.marks-actions .ic { width:15px;height:15px }
.marks .marks-all { color:var(--sub); background:var(--surface-alt); margin-left:5px; border-radius:9px }
.marks-all[aria-expanded=true] .ic { transform:rotate(180deg) }
.marks .grade-term { margin:0 0 12px; background:var(--surface) }
.marks .grade-heading {
  display:flex; gap:10px; padding:12px 16px; min-height:58px; list-style:none; background:var(--surface);
  cursor:pointer; border-radius:14px; outline-offset:-3px
}
.marks summary::-webkit-details-marker { display:none }
.marks .grade-heading > .ic:first-child { color:var(--accent-text);width:19px;height:19px }
.marks .grade-heading strong { font-size:15px }
.marks .grade-heading span { color:var(--sub); font-size:13px; margin-right:auto }
.marks .grade-heading button { margin-left:0; min-height:30px; padding:4px 9px; border-radius:9px }
.marks .grade-heading button .ic { width:13px;height:13px }
.marks .grade-heading > .ic:last-child { color:var(--sub) }
.marks .grade-term details[open] .grade-heading > .ic:last-child { transform:rotate(180deg) }
.marks .grade-term .grade-scroll { max-height:none; scrollbar-width:thin; scrollbar-color:var(--border) transparent }
.marks .grade-table { width:100%; border-spacing:0 }
.marks .grade-table thead th { color:var(--sub); padding-block:6px }
.marks .grade-table tbody tr:hover { background:color-mix(in srgb,var(--accent-soft) 55%,transparent) }
.marks .grade-table tbody th { font-size:14px }
.marks .grade-score { font-size:14px; padding:3px 9px; border-radius:9px; color:var(--accent-text); background:var(--accent-soft) }
.marks .grade-score.high { color:var(--ok); background:var(--mint) }
.marks .grade-score.good { color:var(--sky-ink); background:var(--sky) }
.marks .grade-score.low { color:var(--danger); background:var(--danger-soft) }
.marks .grade-empty,.marks-no-results,.marks-private { color:var(--sub); background:var(--surface-alt); border-radius:16px;
  justify-content:center; padding:clamp(20px,5cqw,48px) 14px }
.marks-private,html.private .marks-work,html.private #view-grade .marks-services { display:none }
html.private .marks-private { display:flex }
.marks .marks-analysis > details,.marks .marks-models > details,.marks-calc {
  margin:0 0 12px; border-radius:17px; border:1px solid var(--border); padding:16px;
  background:var(--surface); min-width:0
}
.marks .marks-analysis > details[open],.marks .marks-models > details[open] { background:var(--surface-alt) }
#deskContent .marks :is(.marks-analysis,.marks-models) > details > summary,.marks-calc-title {
  list-style:none; padding:0; display:flex; font-size:15px; color:var(--text); align-items:center; gap:10px; font-weight:650
}
.marks :is(.marks-analysis,.marks-models) > details > summary::before {
  content:""; flex:none; width:5px; height:18px; background:var(--accent); border-radius:5px
}
.marks :is(.marks-analysis,.marks-models) > details:nth-of-type(2) > summary::before { background:var(--sky-ink) }
.marks .marks-analysis > details:nth-of-type(3) > summary::before { background:var(--ok) }
.marks :is(.marks-analysis,.marks-models) > details > summary::after {
  content:""; flex:none; width:8px; height:8px; border:solid var(--muted); border-width:0 2px 2px 0;
  margin:0 6px 3px auto; transform:rotate(45deg)
}
.marks :is(.marks-analysis,.marks-models) > details[open] > summary::after { transform:rotate(225deg); margin-block:4px 0 }
.marks-calc { background:linear-gradient(118deg,var(--accent-soft),var(--sky)) }
.marks-calc-title .ic { color:var(--accent-text); width:21px; height:21px }
.marks-calc .desk-flex { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-block:13px }
.marks-calc label { display:grid; font-size:13px; font-weight:600; min-width:0 }
#deskContent .marks-calc input[type=number] { width:100%; font-size:15px }
.marks-calc .desk-help { margin:0; color:var(--sub) }

#view-grade:not(.marks-show-services) .marks-services { display:none }
#view-grade.marks-show-services .marks-services { container:grade-services / inline-size; margin-top:0 }
.marks-options { display:flex; flex-wrap:wrap; margin:2px 0 14px; gap:7px }
.marks-options button { font-size:13px; font-weight:600; padding:9px 13px; background:var(--surface-alt); border-radius:11px; color:var(--sub) }
.marks-options [aria-pressed=true] { background:var(--accent-soft); color:var(--accent-text) }
.marks-services .desk-card { margin:0; box-shadow:none; padding:18px; border-radius:16px }
.marks-services .card-head { align-items:center; gap:12px }
.marks-services .card-title { font-size:16px }
.marks-services .card-sub { font-size:13px; margin:4px 0 0; color:var(--sub) }
.marks-services .card-head button { color:var(--accent-text); background:var(--accent-soft); flex:none }
.marks-services .desk-list { display:grid; gap:9px; grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr)) }
.marks-services .desk-item { min-width:0; overflow-wrap:anywhere; padding:13px }
@container grade-services (max-width:500px) {
  .marks-services .desk-card { padding:12px }
  .marks-services .card-head { flex-wrap:wrap }
  .marks-options button { font-size:12px; padding:8px }
}
@container marks (max-width:850px) {
  .marks .grade-controls { grid-template-columns:minmax(0,1fr) minmax(0,.72fr) auto auto }
  .marks .grade-search { grid-column:1/-1 }
  .marks-stat { padding:14px }
  .marks-totals { gap:10px }
  .marks-head { margin-bottom:13px }
  .marks-meta { gap:6px }
  .marks-actions .desk-btn { padding-inline:6px }
}
@container marks (max-width:640px) {
  .marks-totals { grid-template-columns:repeat(2,minmax(0,1fr)); margin-bottom:7px }
  .marks-stat { border-radius:15px; padding:13px; gap:4px; font-size:13px }
  .marks-stat .tile-art { width:32%; max-width:66px }
  .marks-tabs { width:100% }
  .marks-tabs button { font-size:14px; height:44px; gap:5px }
  .marks .grade-heading { padding:12px; gap:6px; flex-wrap:wrap }
  .marks .grade-heading > span { flex-basis:100%; order:1; font-size:12px }
  .marks .grade-heading > strong { margin-right:auto; font-size:14px }
  .marks .grade-heading button { flex:none; font-size:12px; padding-inline:7px }
  .marks .grade-heading > .ic:first-child,.marks .grade-heading button .ic { display:none }
  .marks-calc .desk-flex { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .marks .marks-analysis > details,.marks .marks-models > details,.marks-calc { padding:12px }
}
@container marks (max-width:530px) {
  .marks-head { gap:6px }
  #deskContent .marks-head h2 { font-size:17px; gap:6px }
  .marks-head h2 .ic,.marks-tabs .ic,.marks-head .desk-btn .ic { display:none }
  .marks-head .desk-btn { font-size:12px; padding:6px 8px }
  .marks .grade-controls { grid-template-columns:minmax(0,1fr) minmax(0,1fr); padding:8px; gap:7px }
  .marks .grade-controls .cselect-trigger { padding:6px 9px; font-size:13px }
  .marks .grade-controls .desk-btn { min-height:36px; font-size:13px }
  .marks-actions .desk-btn { font-size:12px; min-height:30px; padding-inline:4px }
  .marks .marks-all { margin-left:0 }
  .marks .grade-score { display:inline-block; padding:1px 7px }
  .marks .grade-table tbody tr { gap:6px; padding:13px 11px }
  .marks .grade-table tbody tr:has(> :nth-child(6):last-child) { grid-template-columns:repeat(4,minmax(0,1fr)) }
  .marks .grade-table tbody tr > :first-child { grid-column:1/-2; align-self:center }
  .marks .grade-table tbody tr > :nth-child(2) { grid-column:-2/-1; margin:0; text-align:right }
  .marks .grade-table tbody tr > td:nth-child(n+3) { background:var(--surface-alt); padding:6px 0; border-radius:9px; text-align:center }
  .marks .grade-table tbody tr > td:nth-child(n+3):before { font-size:11px; margin-bottom:3px }
  .marks .grade-table tbody td { font-size:13px }
  .marks .grade-table small { font-size:11px }
}
@container marks (max-width:345px) {
  .marks-tabs button { font-size:12px }
  .marks-stat { font-size:12px; padding:11px }
  .marks-stat strong { font-size:20px }
  .marks-stat .tile-art { top:62%; width:30% }
  .marks .grade-heading { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px; padding:9px }
  .marks .grade-heading > span { grid-column:1; grid-row:2; margin:0; line-height:1.4 }
  .marks .grade-heading button { grid-row:2; grid-column:2; min-height:28px }
  .marks .grade-heading > .ic:last-child { grid-row:1; grid-column:2; justify-self:end }
  .marks .grade-heading strong { font-size:13px; grid-column:1/-1; grid-row:1; padding-right:18px }
  .marks-head .desk-btn { padding-inline:4px }
  #deskContent .marks-head h2 { font-size:15px }
}
@media (prefers-reduced-motion:no-preference) {
  .marks-tabs i { transition:transform .32s var(--ease-out) }
  .marks .grade-heading > .ic:last-child,.marks-actions .ic,.marks :is(.marks-analysis,.marks-models) > details > summary::after { transition:transform .25s var(--ease-out) }
  .marks-work[aria-busy=true] .grade-controls .primary .ic { animation:marks-refresh 1s linear infinite }
  .marks-services .desk-card:not([hidden]) { animation:rise .24s var(--ease-out) }
  .marks-stat { transition:transform .3s var(--ease-spring) }
  @media (hover:hover) {
    .marks-stat:hover { transform:translateY(-2px) }
    .marks-stat:hover .tile-art { transform:rotate(5deg) scale(1.08) }
    .marks .grade-heading:hover,.marks .grade-table thead th button:hover { background:var(--surface-alt) }
  }
}
@keyframes marks-refresh { to { transform:rotate(360deg) } }
`;
