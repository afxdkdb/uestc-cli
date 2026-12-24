export const tripStyle = String.raw`
.trip-area {
  container:trip / inline-size; margin-top:22px; padding-top:20px; border-top:1px solid var(--border);
  font-size:14px; line-height:1.5; font-variant-numeric:tabular-nums
}
.trip-header,.trip-title,.trip-hint,.trip-day summary,.trip-private,.trip-run,.trip-time,.trip-empty {
  display:flex; align-items:center; gap:8px
}
.trip-area .ic { flex:none; width:17px; height:17px }
.trip-header { flex-wrap:wrap; justify-content:space-between; margin-bottom:15px }
.trip-title { margin:0; font-size:17px }
.trip-title .ic { color:var(--accent-text); height:20px; width:20px }
.trip-title small { font-size:12px; font-weight:600; padding:3px 9px; border-radius:9px; color:var(--accent-text); background:var(--accent-soft) }
.trip-status,.trip-hint,.trip-name small,.trip-advice small,.trip-day summary small { font-size:12px; color:var(--sub) }
.trip-status:empty,.trip-private,html.private .trip-planner { display:none }
html.private .trip-private,.trip-empty {
  display:flex; justify-content:center; padding:17px 10px; border-radius:13px; background:var(--surface-alt); color:var(--sub)
}
.trip-fields { display:grid; grid-template-columns:1.1fr .9fr 1.1fr auto; align-items:end; gap:16px }
.trip-fields label,.trip-origin { display:grid; min-width:0; gap:7px; color:var(--sub); font-size:13px; font-weight:550 }
.trip-campus.switch { display:grid; grid-template-columns:1fr 1fr; background:var(--accent-soft); height:42px }
.trip-campus.switch button { padding-inline:4px; font-size:14px; white-space:nowrap }
.trip-fields input,.trip-time {
  appearance:none; height:42px; width:100%; min-width:0; padding:0 12px; border:1px solid var(--border); border-radius:12px;
  color:var(--text); background:var(--surface); font:inherit; font-size:14px; transition:border-color .18s,box-shadow .18s
}
.trip-time input { height:38px; padding:0; border:none; outline:none; box-shadow:none; background:none }
.trip-time span { flex:none; color:var(--sub); font-size:13px }
.trip-time:focus-within,.trip-fields input[type=date]:focus {
  outline:none; border-color:var(--accent); box-shadow:0 0 0 3px var(--accent-soft)
}
.trip-run.desk-btn { padding:0 20px; height:42px; justify-content:center; font-size:14px; box-shadow:0 4px 10px #6658d424 }
.trip-hint { align-items:flex-start; margin-top:13px; line-height:1.55; gap:6px }
.trip-hint .ic { width:15px; height:15px; margin-top:2px }
.trip-results:not(:empty) { display:grid; gap:9px; margin-top:16px }
.trip-day { min-width:0; border:1px solid var(--border); border-radius:14px; background:var(--surface) }
.trip-day summary {
  list-style:none; cursor:pointer; padding:11px 15px; color:var(--sub); font-size:13px; background:var(--surface-alt);
  border-radius:inherit
}
.trip-day summary::-webkit-details-marker { display:none }
.trip-day[open] summary { border-radius:13px 13px 0 0 }
.trip-day summary b { color:var(--accent-text); font-size:14px }
.trip-day summary small { margin-left:auto }
.trip-day[open] summary .ic { transform:rotate(180deg) }
.trip-course {
  display:grid; grid-template-columns:50px minmax(0,1fr) auto minmax(116px,auto); align-items:center;
  gap:12px; padding:12px 0; margin-inline:15px; overflow-wrap:anywhere
}
.trip-course + .trip-course { border-top:1px solid var(--border) }
.trip-course time { font-weight:700; color:var(--accent-text) }
.trip-name,.trip-advice { display:grid; gap:3px }
.trip-advice { grid-column:4; justify-items:end; text-align:right }
.trip-advice b { font-size:12px; font-weight:600; padding:4px 9px; border-radius:9px; color:var(--sub); background:var(--surface-alt) }
.trip-advice[data-tone=ok] b { color:var(--ok); background:var(--mint) }
.trip-advice[data-tone=warn] b { color:var(--warn); background:var(--sun) }
.trip-course .cselect-trigger { min-height:34px; font-size:13px; border:1px solid var(--border) }
@media (prefers-reduced-motion:no-preference) {
  .trip-run .ic,.trip-day summary .ic { transition:transform .28s var(--ease-spring) }
  .trip-run:hover .ic { transform:rotate(90deg) scale(1.18) }
  .trip-day[open] .trip-course { animation:trip-show .2s var(--ease-out) }
}
@keyframes trip-show { from { opacity:0; transform:translateY(-4px) } }
@container trip (max-width:710px) {
  .trip-fields { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
  .trip-course { grid-template-columns:46px minmax(0,1fr) auto; gap:8px }
  .trip-advice { grid-column:2/-1; display:flex; flex-wrap:wrap; align-items:center; gap:6px; text-align:left }
}
@container trip (max-width:455px) {
  .trip-origin,.trip-run { grid-column:1/-1 }
  .trip-fields label { font-size:12px }
  .trip-fields input[type=date],.trip-time { padding-inline:7px; font-size:13px }
  .trip-course { grid-template-columns:43px minmax(0,1fr); margin-inline:11px }
  .trip-course .cselect,.trip-course > select { grid-column:2; justify-self:start }
  .trip-course time { align-self:start; font-size:13px }
}
@container trip (max-width:325px) {
  .trip-fields { grid-template-columns:minmax(0,1fr) }
}
`;
