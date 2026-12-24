export const dormPowerStyle = String.raw`
.dorm-tools {
  min-width:0; border-radius:20px; background:var(--surface); border:var(--bil-line);
  box-shadow:0 5px 20px #33297806; padding:0 clamp(14px,2cqi,22px); overflow-wrap:anywhere;
}
.dorm-tools > summary {
  display:flex; align-items:center; gap:10px; cursor:pointer; padding:17px 0;
  font-size:17px; font-weight:700; color:var(--text); list-style:none; border-radius:12px
}
.dorm-tools > summary::-webkit-details-marker { display:none }
.dorm-tools > summary .i-book {
  width:34px; height:34px; border-radius:12px; padding:7px; background:var(--accent-soft); color:var(--accent-text)
}
.dorm-tools > summary .i-chevron { margin-left:auto; width:20px; height:20px; color:var(--sub) }
.dorm-tools[open] > summary .i-chevron { transform:rotate(180deg) }
.dorm-body { display:grid; gap:16px; grid-template-columns:minmax(0,1fr); padding-bottom:20px }
.dorm-estimate {
  display:flex; align-items:center; justify-content:space-between; gap:14px;
  padding:18px clamp(16px,2.4cqi,32px); border-radius:17px;
  background:linear-gradient(110deg,var(--accent-soft) 5%,var(--sky) 78%,var(--mint))
}
.dorm-figure,.dorm-kicker,.dorm-stepper,.dorm-duration,.dorm-empty { display:flex; align-items:center }
.dorm-figure { gap:clamp(12px,2cqi,26px); min-width:0 }
.dorm-copy { min-width:0 }
.dorm-figure .tile-art { position:static; width:clamp(70px,9cqi,116px); max-width:none; flex:none; z-index:auto;
  filter:drop-shadow(0 8px 8px #6554dc21) }
.dorm-kicker { font-weight:600; font-size:14px; gap:10px; color:var(--sub); flex-wrap:wrap }
.dorm-badge {
  display:inline-flex; align-items:center; gap:6px; background:var(--mint); color:var(--ok);
  padding:5px 10px; border-radius:50px; font-size:12px; line-height:1.4; font-weight:650
}
.dorm-badge.is-high { color:var(--warn); background:var(--sun) }
.dorm-badge.is-unknown { color:var(--sub); background:var(--surface-alt) }
.dorm-kicker .dorm-badge::before,.dorm-away .dorm-badge::before {
  content:''; width:6px; height:6px; border-radius:50%; background:currentColor
}
.dorm-copy output {
  display:block; color:var(--text); font-weight:750; font-size:clamp(28px,3.5cqi,38px);
  letter-spacing:-.03em; line-height:1.25; margin:5px 0; font-variant-numeric:tabular-nums
}
.dorm-estimate .desk-help { color:var(--sub); font-size:13px }
.dorm-controls {
  width:clamp(274px,32cqi,350px); flex:none; padding:12px 14px; border-radius:16px;
  background:color-mix(in srgb,var(--surface) 84%,transparent); border:1px solid color-mix(in srgb,var(--surface) 88%,transparent)
}
.dorm-duration { justify-content:space-between; gap:6px; font-weight:600; margin-bottom:10px }
.dorm-stepper { gap:6px; color:var(--sub); font-size:13px }
.dorm-stepper .desk-btn {
  width:34px; height:34px; min-height:34px; font-size:21px; font-weight:500; line-height:1;
  padding:0; color:var(--accent-text); background:var(--accent-soft); border-radius:11px
}
#deskContent .dorm-stepper input[type=number] {
  width:42px; height:34px; border:none; padding:0; border-radius:7px; background:none;
  font-size:18px; font-weight:700; text-align:center; appearance:textfield; margin-right:-5px
}
.dorm-stepper input::-webkit-inner-spin-button,.dorm-stepper input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0 }
.dorm-presets {
  display:grid; grid-template-columns:repeat(3,1fr); padding:3px; background:var(--surface-alt);
  border-radius:12px; position:relative; isolation:isolate
}
.dorm-presets .leaf-thumb { top:3px; left:3px; width:calc((100% - 6px)/3); bottom:3px }
.dorm-presets .desk-btn {
  position:relative; padding:4px; background:none; box-shadow:none; font-size:13px;
  color:var(--sub); font-weight:550; min-height:32px
}
.dorm-presets .desk-btn[aria-pressed=true] { color:var(--accent-text); font-weight:700 }
.dorm-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; align-items:stretch }
.dorm-pair .bill-panel { gap:13px; padding:clamp(15px,2cqi,22px) }
.dorm-pair .bill-heading { gap:8px; margin-bottom:2px }
.dorm-fields {
  display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:end; gap:12px 14px
}
.dorm-field { min-width:0; display:grid; gap:6px; font-size:13px; font-weight:550; color:var(--sub) }
#deskContent .bill .dorm-fields input {
  min-width:0; width:100%; height:42px; border-radius:11px; font-weight:500;
  padding:7px 11px; background:var(--surface-alt); border-color:transparent; color:var(--text)
}
#deskContent .bill .dorm-fields input:focus-visible { background:var(--surface); border-color:var(--accent) }
.dorm-fields .desk-btn {
  border-radius:11px; min-height:42px; font-size:14px; font-weight:650; padding:7px 10px;
  box-shadow:0 4px 12px color-mix(in srgb,var(--accent) 16%,transparent)
}
.dorm-log {
  border-top:1px dashed var(--border); max-height:292px; overflow:auto; scrollbar-width:thin; padding-top:6px
}
.dorm-payment,.dorm-over {
  display:grid; grid-template-columns:auto minmax(0,1fr) auto auto; gap:12px; align-items:center;
  min-height:64px; padding-block:8px; font-size:14px
}
.dorm-log > * + * { border-top:1px solid var(--border) }
.dorm-avatar,.dorm-empty .ic { width:36px; height:36px; border-radius:12px; background:var(--mint); color:var(--ok) }
.dorm-avatar { display:grid; place-items:center; font-weight:700 }
.dorm-payment:nth-child(3n+2) .dorm-avatar { background:var(--sky); color:var(--sky-ink) }
.dorm-payment:nth-child(3n+3) .dorm-avatar { background:var(--accent-soft); color:var(--accent-text) }
.dorm-payment strong,.dorm-payment b { font-weight:650 }
.dorm-payment small { display:block; font-size:12px; color:var(--sub); margin-top:3px }
.dorm-payment .dorm-remove { padding:0; width:34px; min-height:34px; color:var(--sub); background:none }
.dorm-payment .dorm-remove:is(:hover,:focus-visible) { color:var(--danger); background:var(--danger-soft) }
.dorm-empty { justify-content:center; gap:9px; color:var(--sub); min-height:64px; font-size:13px }
.dorm-empty .ic { padding:8px; color:var(--sub); background:var(--surface-alt) }
.dorm-empty .i-check { background:var(--mint); color:var(--ok) }
.dorm-over { grid-template-columns:auto minmax(0,1fr) minmax(80px,auto); font-size:13px; min-height:58px; row-gap:3px }
.dorm-over time { color:var(--sub) }
.dorm-over b { text-align:center; background:var(--sun); color:var(--warn); border-radius:9px; padding:5px 9px; font-weight:650 }
.dorm-over small { grid-column:3; justify-self:center; font-size:11px; color:var(--sub) }
.dorm-meter {
  height:8px; border-radius:6px; position:relative;
  background:linear-gradient(to right,#74cdb9 var(--limit),#ffbb5d var(--limit),#ffbb5d var(--used),var(--surface-alt) var(--used))
}
.dorm-meter::before {
  content:''; position:absolute; left:var(--limit); top:-2px; width:2px; height:12px;
  background:var(--surface); border-radius:2px; transform:translateX(-1px)
}
@container bill (max-width:830px) {
  .dorm-pair { grid-template-columns:minmax(0,1fr) }
  .dorm-figure .tile-art { width:66px }
  .dorm-estimate .desk-help { font-size:12px }
}
@container bill (max-width:690px) {
  .dorm-figure { width:100%; flex-direction:row-reverse; justify-content:space-between }
  .dorm-estimate { flex-direction:column; align-items:stretch; padding:15px }
  .dorm-controls { width:100%; padding:11px 13px }
  .dorm-pair,.dorm-body { gap:12px }
  .dorm-tools > summary { font-size:16px; padding-block:14px }
  .dorm-figure .tile-art { width:23%; max-width:88px }
  .dorm-pair .bill-panel { padding:14px }
  #deskContent .bill .dorm-fields input { font-size:16px; padding-inline:8px }
  .dorm-fields { gap:10px }
  .dorm-presets .desk-btn,.dorm-stepper .desk-btn { min-height:36px }
}
@container bill (max-width:414px) {
  .dorm-tools { padding-inline:10px }
  .dorm-tools > summary { gap:6px; font-size:15px }
  .dorm-body { padding-bottom:10px }
  .dorm-fields { grid-template-columns:minmax(0,1fr) }
  .dorm-figure { gap:5px }
  .dorm-estimate { padding:12px }
  .dorm-kicker { gap:5px }
  .dorm-duration { font-size:13px }
  .dorm-controls { padding:8px }
  .dorm-badge { font-size:11px; padding:4px 7px }
  .dorm-payment,.dorm-over { gap:7px; font-size:13px }
  .dorm-payment { grid-template-columns:minmax(0,1fr) auto auto }
  .dorm-avatar { display:none }
}
@container bill (max-width:310px) {
  .dorm-tools > summary .i-book { display:none }
  .dorm-duration { flex-wrap:wrap; justify-content:center }
  .dorm-figure { justify-content:flex-end }
  .dorm-figure .tile-art { display:none }
}
@media(prefers-reduced-motion:no-preference) {
  .dorm-tools > summary .i-chevron { transition:transform .28s var(--ease-out) }
  .dorm-tools[open] .dorm-body,.dorm-payment:first-child,.dorm-over { animation:campus-enter .28s var(--ease-out) backwards }
  .dorm-tools[open] .tile-art { animation:dorm-rise .5s var(--ease-spring) }
  .dorm-fields input { transition:background .2s,box-shadow .2s,border-color .2s }
  .dorm-stepper .desk-btn:active { transform:scale(.89) }
  .dorm-presets .desk-btn:hover { transform:none; box-shadow:none }
  @keyframes dorm-rise { from {opacity:.3;transform:translateY(6px) rotate(-12deg) scale(.85)} }
  @media(hover:hover) {
    .dorm-estimate:hover .tile-art { transform:translateY(-3px) rotate(6deg) }
  }
}
`;
