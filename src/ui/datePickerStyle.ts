export const datePickerStyle = String.raw`
.campus-dates input[type=date] { cursor:pointer }
.campus-dates input[type=date]::-webkit-calendar-picker-indicator { pointer-events:none }
.trip-date { display:flex; position:relative; align-items:center; min-width:0 }
.trip-date .ic,.trip-placeholder { position:absolute; pointer-events:none; display:none }
.campus-dates .trip-date .ic:first-child { display:block; left:12px; color:var(--accent-text) }
.campus-dates .trip-date .ic:last-child { display:block; right:11px; color:var(--sub); transition:transform .2s var(--ease-out) }
.campus-dates .trip-date input[type=date] { padding-inline:38px 31px }
.campus-dates .trip-date input::-webkit-calendar-picker-indicator { display:none }
.campus-dates .trip-date.is-empty input:not(:focus) { color:transparent; -webkit-text-fill-color:transparent }
.campus-dates .trip-date.is-empty input:not(:focus) + .trip-placeholder { display:block; left:38px; color:var(--sub); font-size:14px }
.campus-dates .trip-date input:is(:hover,[aria-expanded=true]) { border-color:var(--accent); box-shadow:0 0 0 3px var(--accent-soft) }
.campus-dates .trip-date input[aria-expanded=true] ~ .ic { color:var(--accent-text); transform:rotate(180deg) }
@container trip (max-width:455px) {
  .campus-dates .trip-date .ic:last-child { display:none }
  .campus-dates .trip-date input[type=date] { padding-inline:33px 3px }
  .campus-dates .trip-date.is-empty input:not(:focus) + .trip-placeholder { left:33px; font-size:13px }
  .campus-dates .trip-date .ic:first-child { left:9px }
}

dialog.campus-cal {
  position:fixed; inset:auto; width:min(354px,calc(100vw - 20px)); max-width:none; max-height:calc(100vh - 20px);
  padding:0; margin:0; overflow:auto; overscroll-behavior:contain; box-sizing:border-box; color:var(--text);
  border:1px solid var(--border); border-radius:23px; box-shadow:var(--shadow-float);
  font:inherit; font-variant-numeric:tabular-nums; line-height:1.25;
  background:linear-gradient(112deg,var(--accent-soft),var(--sky) 68%,var(--mint)) no-repeat top / 100% 65px,var(--surface);
  transform-origin:50% top; transition:none
}
dialog.campus-cal.cal-above { transform-origin:50% bottom }
html dialog.campus-cal::backdrop { background:transparent; backdrop-filter:none; transition:none }
.campus-cal button { display:flex; align-items:center; justify-content:center; gap:6px; border-radius:12px; min-width:0; min-height:34px }
.campus-cal button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
.cal-head,.cal-foot { display:flex; align-items:center; gap:6px }
.cal-head { padding:0 15px; height:65px }
.cal-title { white-space:nowrap; padding:0 7px; font-size:18px; letter-spacing:.02em }
.cal-title .ic { width:16px; height:16px; color:var(--accent-text); transition:transform .22s var(--ease-out) }
.cal-months .cal-title .ic { transform:rotate(180deg) }
/* A paper plane echoes the flight path on the campus banner. */
.cal-flight { flex:1; position:relative; height:29px; overflow:hidden; pointer-events:none }
.cal-flight::before {
  content:""; position:absolute; width:46px; height:18px; right:39%; top:12px;
  border-bottom:1.5px dashed var(--accent); border-radius:50%; transform:rotate(-17deg); opacity:.58
}
.cal-flight i {
  position:absolute; top:2px; left:53%; width:25px; height:19px; transform:rotate(-8deg);
  background:linear-gradient(158deg,var(--surface) 38%,var(--accent) 39% 54%,var(--surface) 55%);
  clip-path:polygon(0 28%,100% 0,46% 100%,35% 63%,24% 84%,26% 50%)
}
.cal-nav { width:34px; flex:none; color:var(--accent-text); background:var(--surface); box-shadow:0 2px 6px #2423520a }
.cal-nav .ic,.cal-today .ic { width:17px; height:17px }
.cal-grid {
  display:grid; padding:9px 13px 12px; grid-template-rows:28px repeat(6,1fr); height:282px; gap:2px;
}
.cal-grid [role=row] { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); align-items:center; justify-items:center }
.cal-grid [role=columnheader] { font-size:12px; color:var(--sub); font-weight:600 }
.cal-grid [role=columnheader]:nth-last-child(-n+2) { color:var(--ok) }
.cal-grid .cal-cell { position:relative; width:min(38px,100%); height:100%; font-size:14px; font-weight:550 }
.campus-cal:not(.cal-months) .cal-cell:nth-last-child(-n+2) { color:var(--ok) }
.cal-grid .cal-cell.cal-adjacent { opacity:.48; font-weight:400 }
.cal-grid .cal-cell[aria-current] { background:var(--mint); color:var(--ok); font-weight:750 }
.cal-cell[aria-current]::after { content:""; width:4px; height:4px; border-radius:50%; position:absolute; bottom:4px; background:currentColor }
.cal-grid .cal-cell[aria-selected=true]:not(:disabled) {
  opacity:1; color:white; background:linear-gradient(140deg,#8171f7,#5745d2);
  box-shadow:0 4px 10px #6553dd42; font-weight:700
}
.cal-grid .cal-cell:disabled { opacity:.23 }
.cal-months .cal-grid { grid-template-rows:repeat(3,1fr); padding:24px 13px }
.cal-months .cal-grid [role=row] { grid-template-columns:repeat(4,minmax(0,1fr)) }
.cal-months .cal-cell { width:90%; height:46px }
.cal-foot { padding:10px 0 12px; margin:0 16px; justify-content:space-between; border-top:1px solid var(--border); font-size:13px; font-weight:650 }
.cal-clear { padding:0 10px; color:var(--sub) }
.cal-today { padding:0 14px; color:var(--accent-text); background:var(--accent-soft) }
@media (hover:hover) {
  .campus-cal button:not(:disabled):hover { color:var(--accent-text); background-color:var(--accent-soft) }
  .campus-cal .cal-title:hover { background:var(--surface) }
  .campus-cal .cal-cell[aria-selected=true]:hover { color:white }
}
@media (max-width:339px) {
  .cal-flight { visibility:hidden }
  .cal-title { font-size:16px }
}
@media (max-width:479px) {
  html dialog.campus-cal::backdrop { background:#15173b29 }
  .cal-grid { padding-inline:9px; height:306px }
}
@media (max-height:440px) {
  .campus-cal .cal-head { height:48px }
  .campus-cal .cal-grid { height:241px; padding-block:4px; grid-template-rows:20px repeat(6,1fr) }
  .campus-cal.cal-months .cal-grid { grid-template-rows:repeat(3,1fr) }
  .campus-cal .cal-cell { min-height:28px }
  .campus-cal .cal-foot { padding-block:5px }
}
@media (prefers-reduced-motion:no-preference) {
  dialog.campus-cal[open] { animation:campus-cal-in .23s var(--ease-out) }
  .campus-cal[open] .cal-flight i { animation:campus-fly .55s var(--ease-out) }
  .cal-head:has(.cal-nav:hover) .cal-flight i { transform:translate(2px,-1px) rotate(-13deg); transition:transform .28s var(--ease-spring) }
  .campus-cal button:not(:disabled):active { transform:scale(.93) }
  @media (hover:hover) {
    .campus-cal button:not(:disabled):hover:not(:active) { transform:translateY(-1px) }
  }
}
@keyframes campus-fly { from { opacity:0; transform:translate(-18px,9px) rotate(8deg) } }
@keyframes campus-cal-in { from { opacity:0; transform:scale(.955) } }
`;
