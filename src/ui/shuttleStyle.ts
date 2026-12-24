export const shuttleStyle = String.raw`
#view-bus #routes { container:shuttle / inline-size; max-width:100% }
.shuttle-heading,.shuttle-clock,.shuttle-toggle,.shuttle-route,.shuttle-time,.shuttle-stop,
.shuttle-table-head,.shuttle-hours { display:flex; align-items:center; gap:10px }
.shuttle-heading { margin-bottom:16px; gap:14px; flex-wrap:wrap }
.shuttle-heading h2 { font-size:18px }
.shuttle-clock { gap:11px; color:var(--sub); font-size:13px; font-variant-numeric:tabular-nums }
#routeDay { background:var(--mint); color:var(--ok); padding:3px 9px; border-radius:9px; font-size:12px; font-weight:650 }
.shuttle-toggle {
  min-height:40px; margin-left:auto; padding:0 13px; gap:7px; border-radius:12px;
  background:var(--accent-soft); color:var(--accent-text); font-size:14px; font-weight:650
}
.shuttle-toggle .ic { width:17px; height:17px }
.shuttle-toggle .i-chevron { width:14px }
.shuttle-toggle[aria-expanded=true] .i-chevron { transform:rotate(180deg) }
#view-bus #fullBusList { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(350px,100%),1fr)); gap:16px }
#view-bus #fullBusList .empty { grid-column:1/-1 }
.shuttle-ticket,.shuttle-table-row {
  --bus-ink:var(--accent-text); --bus-tint:var(--accent-soft); --bus-mid:#9994ff; --bus-paint:#7261df
}
.shuttle-ticket[data-route=sh-qsh],.shuttle-table-row[data-route=sh-qsh] {
  --bus-ink:var(--ok); --bus-tint:var(--mint); --bus-mid:#5fd9c4; --bus-paint:#099c93
}
#fullBusList .shuttle-ticket {
  container:ticket / inline-size; display:grid; grid-template-rows:1fr auto; min-width:0;
  padding:0; border-radius:19px; overflow:hidden; border:1px solid var(--bus-tint);
  background:linear-gradient(110deg,var(--bus-tint) 24%,var(--sky) 110%);
  border-color:color-mix(in srgb,var(--bus-ink) 11%,var(--bus-tint))
}
.shuttle-body { position:relative; padding:17px 20px 14px; isolation:isolate }
.shuttle-route { font-weight:680; font-size:18px; letter-spacing:.01em; gap:11px; line-height:1.5 }
.shuttle-route .ic { width:23px; height:23px; color:var(--bus-ink) }
.shuttle-time { margin:6px 0; flex-wrap:wrap; gap:10px; color:var(--bus-ink); min-height:47px }
.shuttle-time strong { font-size:40px; font-weight:730; line-height:1.15; letter-spacing:-.035em }
.shuttle-wait {
  background:var(--surface); color:var(--bus-ink); font-size:13px; padding:3px 10px;
  font-weight:650; border-radius:999px; white-space:nowrap
}
.shuttle-time b { font-size:24px }
.shuttle-ticket .later { margin:0; font-size:13px; gap:8px; color:var(--sub); align-items:center; min-height:23px }
.shuttle-ticket .later time { font-size:14px; font-weight:600 }
.shuttle-ticket .later time + time::before { content:"·"; color:var(--aux); margin-right:8px }
.shuttle-stop {
  padding:12px 20px; position:relative; font-size:13px; line-height:1.5; gap:7px; color:var(--sub);
  border-top:1px dashed color-mix(in srgb,var(--bus-ink) 27%,transparent);
  background:color-mix(in srgb,var(--surface) 55%,transparent);
}
.shuttle-stop::before,.shuttle-stop::after {
  content:''; position:absolute; top:-8px; width:7px; height:14px;
  background:var(--surface); box-shadow:0 0 0 1px color-mix(in srgb,var(--bus-ink) 8%,transparent)
}
.shuttle-stop::before { left:0; border-radius:0 7px 7px 0 }
.shuttle-stop::after { right:0; border-radius:7px 0 0 7px }
.shuttle-stop .ic { flex:none; color:var(--bus-ink); width:16px; height:16px }
.shuttle-art {
  width:clamp(100px,43%,235px); height:auto; position:absolute; bottom:9px; right:2%;
  z-index:-1; color:var(--bus-ink); pointer-events:none
}
[data-route=sh-qsh] .shuttle-art { transform:scaleX(-1) }
[data-theme=dark] .shuttle-art { filter:saturate(.92) brightness(.88) }
@container ticket (max-width:413px) {
  .shuttle-body { padding:13px 14px 12px }
  .shuttle-route { font-size:16px; gap:8px }
  .shuttle-time { min-height:38px; gap:8px; margin:4px 0 }
  .shuttle-time strong { font-size:32px }
  .shuttle-time b { font-size:20px }
  .shuttle-wait { padding:3px 7px; font-size:12px }
  .shuttle-stop { padding:10px 14px; font-size:12px }
  .shuttle-art { width:39%; right:1%; bottom:14px }
}
@container ticket (max-width:314px) {
  .shuttle-art { width:32%; bottom:25px }
  .shuttle-ticket .later { font-size:12px }
}
@container ticket (max-width:253px) { .shuttle-art { display:none } }
#shuttleTable { margin-top:15px; padding:15px 17px; border-radius:16px; background:var(--surface-alt); font-size:13px; color:var(--sub) }
.shuttle-table-head { justify-content:space-between; flex-wrap:wrap; margin-bottom:12px; gap:6px }
#shuttleDays { background:var(--border) }
#shuttleTimes { display:grid; gap:12px }
.shuttle-table-row { display:grid; align-items:baseline; gap:14px; grid-template-columns:auto 1fr }
.shuttle-table-row .shuttle-route { font-size:14px; line-height:1.6; gap:5px; color:var(--text) }
.shuttle-table-row .ic { width:19px; height:19px; align-self:center }
.shuttle-hours { flex-wrap:wrap; gap:6px }
.shuttle-hours time { background:var(--surface); padding:5px 9px; border-radius:9px; font-weight:600; color:var(--text) }
.shuttle-hours .past { font-weight:450; background:transparent; color:var(--muted) }
.shuttle-hours .next { background:var(--bus-tint); color:var(--bus-ink); box-shadow:inset 0 0 0 1px currentColor }
#shuttleTable p { border-top:1px solid var(--border); padding-top:10px; margin-top:13px; font-size:12px }
@container shuttle (max-width:650px) {
  #view-bus #fullBusList { gap:11px }
  .shuttle-table-row { grid-template-columns:1fr; gap:5px }
  .shuttle-heading { gap:9px }
  .shuttle-toggle { min-height:44px }
  #shuttleTable { padding:12px }
}
@container shuttle (max-width:488px) {
  .shuttle-heading { margin-bottom:12px; display:grid; grid-template-columns:1fr auto; gap:5px }
  .shuttle-toggle { grid-area:1/2/3/3; padding:0 10px; font-size:13px }
  .shuttle-clock { font-size:12px; gap:7px }
  #routeDay { padding:1px 6px }
  .shuttle-heading .tint { display:none }
  .shuttle-table-head { font-size:12px }
  #shuttleDays button { padding-inline:10px }
}
@media (prefers-reduced-motion:no-preference) {
  .shuttle-toggle .i-chevron { transition:transform .28s var(--ease-spring) }
  .shuttle-toggle { transition:transform .2s var(--ease-spring),box-shadow .22s }
  .shuttle-toggle:active { transform:scale(.96) }
  .shuttle-coach { transition:transform .44s var(--ease-spring) }
  #shuttleTable:not([hidden]) { animation:shuttle-unfold .25s var(--ease-out) }
  .shuttle-wait { animation:shuttle-unfold .24s var(--ease-out) }
  #view-bus.active .shuttle-art { animation:shuttle-enter .54s var(--ease-out) backwards }
  #view-bus.active [data-route=sh-qsh] .shuttle-art { animation-delay:.09s }
}
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  .shuttle-ticket:hover .shuttle-coach { transform:translateX(9px) }
  .shuttle-toggle:hover { box-shadow:var(--shadow); transform:translateY(-2px) }
}
@keyframes shuttle-enter { from { opacity:0; translate:0 9px } }
@keyframes shuttle-unfold { from { opacity:0; transform:translateY(-5px) } }
`;
