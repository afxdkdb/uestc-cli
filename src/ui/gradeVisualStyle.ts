export const gradeVisualStyle = String.raw`
.gv-body {
  container:grade-visual / inline-size; display:grid; grid-template-columns:minmax(0,1fr); gap:14px; min-width:0; margin:14px 0 0;
  line-height:1.5; font-size:14px; font-variant-numeric:tabular-nums
}
html[data-theme=dark] .grade-focus.gv-body { border:0 }
.gv-body .desk-help { font-size:12px; color:var(--sub); margin:0; line-height:1.6 }
.gv-columns { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }
.gv-columns > div:not(.linked-readout) {
  display:grid; gap:12px; align-content:start; min-width:0; padding:16px; border-radius:16px;
  background:var(--surface); border:1px solid var(--border)
}
.gv-columns > div > strong { font-size:15px }
.gv-body .desk-stats { grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin:0 }
.gv-body .desk-stats > div { display:grid; align-content:space-between; padding:12px 14px; gap:3px; border-radius:14px }
.gv-body .desk-stats .meta { font-size:12px; color:var(--sub) }
.gv-body .desk-stats b { font-size:21px; line-height:1.25; font-weight:700 }
.gv-body .desk-stats > div:first-child b { color:var(--accent-text) }
.gv-body .desk-stats > div:nth-child(3) b { color:var(--ok) }
.gv-plot .desk-plot { max-height:174px; align-self:center }
.gv-histogram .distribution { padding:8px 0; margin:0; background:none; align-items:end }
.gv-histogram .distribution div { font-size:12px }
.gv-histogram .distribution span { border-radius:8px 8px 4px 4px; opacity:.86; transform-origin:bottom }
.gv-histogram .distribution span.gv-zero { opacity:.25 }
.gv-histogram .distribution small { font-size:11.5px; color:var(--sub) }

/* Editable credit goals and a separate single-course forecast. */
.gv-grid { display:grid; gap:10px; align-items:end; grid-template-columns:repeat(2,minmax(0,1fr)) }
.gv-controls { grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto }
.gv-simulation .gv-controls { grid-template-columns:minmax(0,1fr) 100px auto }
.gv-grid label { display:grid; min-width:0; gap:5px; font-size:12px; color:var(--sub) }
.gv-grid .desk-btn { font-size:13px; padding-inline:12px }
.gv-grid .cselect,.gv-grid .cselect-trigger { width:100%; min-width:0 }
#deskContent .gv-grid input[type=number],.gv-grid input[type=number] {
  min-width:0; height:40px; width:100%; padding:0 10px; font-size:14px; font-weight:600;
  color:var(--text); background:var(--surface-alt); border:1px solid transparent; border-radius:11px
}
#deskContent .gv-grid input[type=number]:focus { background:var(--surface); border-color:var(--accent); outline:0; box-shadow:0 0 0 3px var(--accent-soft) }
#deskContent .gv-grid input[type=number]:invalid { border-color:var(--danger) }
.gv-grid input::placeholder { font-weight:450; color:var(--muted); font-size:13px }
.gv-progress,.gv-impact { display:grid; gap:8px; border-radius:12px; padding:12px; background:linear-gradient(115deg,var(--accent-soft),var(--sky)) }
.gv-progress progress { appearance:none; border:none; width:100%; height:8px; border-radius:6px; overflow:hidden; background:var(--surface) }
.gv-progress progress::-webkit-progress-bar { background:var(--surface) }
.gv-progress progress::-webkit-progress-value { border-radius:8px; background:linear-gradient(100deg,var(--accent),#549feb) }
.gv-progress progress::-moz-progress-bar { border-radius:8px; background:linear-gradient(100deg,var(--accent),#549feb) }
.gv-impact { background:linear-gradient(115deg,var(--mint),var(--sky)) }
.gv-impact .desk-help { font-size:13px; color:var(--ok); font-weight:600 }
.gv-kinds > div { display:grid; grid-template-columns:1fr .92fr .77fr 1fr; align-items:center; text-align:right; gap:4px; padding:7px 0; font-size:13px }
.gv-kinds > div + div { border-top:1px dashed var(--border) }
.gv-kinds > div > :first-child { text-align:left }
.gv-kinds small { font-size:12px; color:var(--sub) }
.gv-kinds b { justify-self:start; font-size:12px; font-weight:600; border-radius:8px; padding:3px 8px; color:var(--accent-text); background:var(--accent-soft) }
.gv-kinds > div:nth-child(3) b { color:var(--ok); background:var(--mint) }
.gv-kinds > div:nth-child(4) b { color:var(--warn); background:var(--sun) }

/* The line shares a coordinate system with the interactive term buttons. */
.gv-trend .desk-flex { margin:0; justify-content:space-between; min-width:0 }
.gv-trend .cselect { max-width:100% }
.gv-viewport { overflow-x:auto; min-width:0; scrollbar-width:thin; scrollbar-color:var(--border) transparent }
.gv-chart { display:flex; position:relative; height:160px; min-width:calc(var(--terms) * 68px) }
.gv-chart::before,.gv-chart svg {
  position:absolute; top:8px; height:120px; pointer-events:none; left:calc(50% / var(--terms));
  width:calc(100% - 100% / var(--terms))
}
.gv-chart::before {
  content:""; background:repeating-linear-gradient(0deg,var(--border) 0 1px,transparent 1px 30px)
}
.gv-chart polyline { fill:none; stroke:var(--accent); stroke-width:2.5; stroke-linejoin:round; vector-effect:non-scaling-stroke }
.gv-chart .gv-term {
  position:relative; flex:1; min-width:0; display:block; margin:0; border:none; padding:0;
  font-size:13px; background:transparent; color:var(--sub); transform:none; box-shadow:none
}
.gv-chart .gv-term:focus-visible { outline-offset:-2px }
.gv-chart .gv-term b,.gv-chart .gv-term small { position:absolute; left:0; right:0; text-align:center }
.gv-chart .gv-term b { top:calc(var(--y) - 21px); font-weight:650 }
.gv-chart .gv-term small { bottom:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:12px }
.gv-chart .gv-term::before {
  content:""; position:absolute; top:calc(var(--y) + 8px); left:50%; transform:translate(-50%,-50%);
  background:var(--surface); border:2px solid var(--accent); width:10px; height:10px; border-radius:50%; box-sizing:border-box
}
.gv-chart .gv-term:is([aria-pressed=true],:hover) { color:var(--accent-text); background:color-mix(in srgb,var(--accent) 7%,transparent) }
.gv-chart .gv-term[aria-pressed=true]::before {
  background:var(--accent); border-color:var(--surface); width:15px; height:15px;
  box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 18%,transparent)
}
.gv-chart .gv-term[aria-pressed=true] small { font-weight:700 }
.gv-body .linked-readout { min-width:0; display:grid; align-content:start; gap:10px }
.gv-body .linked-readout .desk-stats { grid-template-columns:repeat(3,minmax(0,1fr)) }
.gv-body .gv-more { justify-self:start; min-height:30px; padding:4px 10px; font-size:13px; color:var(--accent-text); background:var(--accent-soft) }
.gv-course-links { display:grid; gap:6px; grid-template-columns:repeat(2,minmax(0,1fr)) }
.gv-course-links .desk-btn {
  display:grid; align-items:center; grid-template-columns:minmax(0,1fr) auto auto; gap:5px;
  background:var(--surface-alt); color:var(--text); min-width:0; font-size:13px; padding:10px; font-weight:550
}
.gv-course-links span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.gv-course-links b { color:var(--accent-text) }
.gv-course-links .ic { width:14px; height:14px; color:var(--sub) }
.gv-course-links .desk-btn:hover { background:var(--accent-soft) }
@container grade-visual (max-width:780px) {
  .gv-columns { grid-template-columns:minmax(0,1fr) }
}
@container grade-visual (max-width:510px) {
  .gv-columns > div:not(.linked-readout) { padding:12px }
  .gv-body .desk-stats,.gv-controls { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px }
  .gv-body .desk-stats > div { padding:10px }
  .gv-body .desk-stats b { font-size:18px }
  .gv-simulation .gv-controls { grid-template-columns:minmax(0,1fr) 105px }
  .gv-plan .gv-controls button,.gv-simulation .gv-controls label:first-child { grid-column:1/-1 }
  .gv-course-links { grid-template-columns:minmax(0,1fr) }
  .gv-kinds > div { font-size:12px }
  .gv-kinds b { padding:3px 5px }
  .gv-histogram .distribution { gap:2px }
  .gv-histogram .distribution small { font-size:10px }
}
@container grade-visual (max-width:245px) {
  .gv-simulation .gv-controls,.gv-body .linked-readout .desk-stats { grid-template-columns:minmax(0,1fr) }
}
@media (prefers-reduced-motion:no-preference) {
  .gv-chart .gv-term::before { transition:width .22s var(--ease-spring),height .22s var(--ease-spring),box-shadow .2s }
  .gv-histogram .distribution span { animation:gv-rise .42s var(--ease-out) }
  .gv-course-links .desk-btn:hover .ic { transform:translateX(2px) }
  .gv-course-links .ic { transition:transform .2s var(--ease-out) }
  .gv-progress progress::-webkit-progress-value { transition:width .26s var(--ease-out) }
}
@keyframes gv-rise { from { transform:scaleY(0) } }
`;
