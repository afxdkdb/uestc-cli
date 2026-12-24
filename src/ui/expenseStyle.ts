export const expenseStyle = String.raw`
.expense-tools {
  min-width:0; padding:0 clamp(14px,2cqi,22px); border-radius:20px; border:var(--bil-line);
  background:var(--surface); overflow-wrap:anywhere; box-shadow:0 5px 20px #33297806
}
.expense-tools > summary {
  display:flex; align-items:center; gap:10px; cursor:pointer; padding:17px 0; border-radius:12px;
  font-size:17px; font-weight:700; color:var(--text); list-style:none
}
.expense-tools > summary::-webkit-details-marker { display:none }
.expense-tools > summary .i-sliders {
  width:34px; height:34px; border-radius:12px; padding:7px; background:var(--accent-soft); color:var(--accent-text)
}
.expense-tools > summary .i-chevron { margin-left:auto; width:20px; height:20px; color:var(--sub) }
.expense-tools[open] > summary .i-chevron { transform:rotate(180deg) }
.expense-body { display:grid; gap:16px; padding-bottom:20px; grid-template-columns:minmax(0,1fr) }
.expense-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px }
.expense-pair .bill-panel { padding:clamp(16px,2cqi,22px); gap:13px }
.expense-select { min-width:0; margin-top:4px }
#deskContent .expense-tools .expense-select :is(select,.cselect,.cselect-trigger) {
  width:100%; max-width:100%; min-width:0
}
.expense-select .cselect-label { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.expense-rule,.expense-actions,.expense-caption,.expense-chips,.expense-amount,
.annual-heading,.annual-actions,.annual-picker,.annual-notice,.annual-totals {
  display:flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap
}
.expense-rule,.expense-actions,.expense-amount,.annual-totals { justify-content:space-between }
.expense-rule,.expense-caption,.expense-amount span,.annual-title span,.annual-notice {
  color:var(--sub); font-size:13px
}
.expense-rule { font-size:12px; margin-top:-5px }
.expense-rule strong { color:var(--ok); font-weight:620 }
.expense-chips { gap:6px; margin:2px 0 }
.bill .expense-chips button {
  color:var(--sub); font-weight:550; min-height:31px; padding:5px 10px;
  background:var(--surface-alt); border-radius:10px
}
.bill .expense-chips button[aria-pressed=true] { color:var(--accent-text); background:var(--accent-soft); box-shadow:inset 0 0 0 1px var(--accent) }
.expense-save { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px }
.expense-save .desk-btn { min-width:0 }
.expense-actions { margin-top:auto; min-height:28px; font-size:12px }
.expense-actions small { color:var(--sub); font-size:12px }
.bill .expense-actions .expense-reset {
  padding:3px; font-size:12px; color:var(--accent-text); background:none; min-height:26px; box-shadow:none
}
.expense-amount { justify-content:flex-start; gap:4px 12px; align-items:baseline }
.expense-amount strong { font-size:clamp(24px,3.1cqi,32px); line-height:1.3; color:var(--text); letter-spacing:-.03em }
.expense-rows { display:grid; gap:4px }
.expense-rows button {
  display:grid; align-items:center; grid-template-columns:auto minmax(24px,1fr) auto auto;
  gap:10px; text-align:left; padding:8px 4px; border-radius:10px; color:var(--sub);
  font-size:13px; font-variant-numeric:tabular-nums; overflow-wrap:anywhere
}
.expense-rows .ic { width:15px; height:15px }
.expense-rows b { color:var(--text) }
.expense-line { border-radius:6px; background:var(--surface-alt); height:8px }
.expense-line i {
  display:block; height:100%; background:linear-gradient(95deg,var(--accent),#9696fc);
  border-radius:inherit; transform-origin:left
}
.expense-peaks {
  padding:12px 14px; background:linear-gradient(108deg,var(--sky),color-mix(in srgb,var(--sky) 46%,var(--surface)));
  border-radius:14px; margin-top:auto
}
.expense-caption { margin-bottom:5px; gap:6px; font-size:12px }
.expense-caption strong { color:var(--text); font-size:14px }
.expense-caption span { margin-left:auto }
.expense-caption .ic { color:var(--sky-ink) }
.bill .expense-peaks .desk-help { color:var(--sub) }
.expense-days { margin-top:8px; display:grid; max-height:116px; overflow:auto; gap:4px }
.bill .expense-days button {
  background:var(--surface); color:var(--sky-ink); font-variant-numeric:tabular-nums; font-size:12px;
  padding:6px 9px; min-height:32px; justify-content:flex-start
}
.annual {
  padding:clamp(16px,2.1cqi,24px);
  background:radial-gradient(ellipse at 45% 0%,color-mix(in srgb,var(--surface) 60%,transparent),transparent 65%),
    linear-gradient(118deg,var(--accent-soft),var(--sky) 75%,var(--mint));
  border:1px solid color-mix(in srgb,var(--accent) 12%,transparent); border-radius:18px;
}
.annual-heading { gap:12px; flex-wrap:nowrap }
.annual-heading .tile-art {
  position:static; flex:none; width:76px; z-index:auto; filter:drop-shadow(0 6px 9px #4530ce24)
}
.annual-title { margin-right:auto }
#deskContent .annual-title h3 { margin:0 0 4px; font-size:19px; line-height:1.4; color:var(--text) }
.annual-actions { gap:12px; flex-wrap:nowrap }
.annual-picker { flex-wrap:nowrap; gap:0; background:var(--surface); padding:3px; border-radius:13px; box-shadow:0 3px 10px #253f900a }
.annual-picker button {
  display:grid; place-items:center; width:32px; height:34px; color:var(--accent-text); border-radius:10px
}
#deskContent .annual-picker input[type=number] {
  width:60px; height:34px; text-align:center; border:0; font-size:16px; font-weight:670;
  background:transparent; padding:3px; appearance:textfield; font-variant-numeric:tabular-nums
}
.annual-picker input::-webkit-inner-spin-button, .annual-picker input::-webkit-outer-spin-button { appearance:none; margin:0 }
.bill .annual-actions .primary { min-height:40px; border-radius:13px; padding:9px 15px; box-shadow:0 5px 14px #6353cf21 }
.annual-notice:empty,.annual-result:empty { display:none }
.annual-notice:not(:empty) { margin-top:14px; gap:6px; font-size:12px; flex-wrap:nowrap; line-height:1.6 }
.annual-notice.limited:not(:empty) { background:var(--sun); color:var(--warn); padding:9px 12px; border-radius:11px }
.annual-result:not(:empty) {
  margin-top:14px; background:color-mix(in srgb,var(--surface) 82%,transparent);
  padding:clamp(14px,2cqi,22px); border-radius:16px; font-size:14px
}
.annual-totals output { color:var(--accent-text); font-size:14px; font-weight:650 }
.annual-bars { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:5px; margin-top:16px }
.annual-bars > * {
  min-width:0; display:grid; justify-items:center; grid-template-rows:92px auto; align-items:end;
  gap:7px; padding:6px 0; font-size:12px; color:var(--muted); border-radius:10px;
}
.annual-blank > span:first-child {
  display:grid; place-items:center; align-self:end; width:min(25px,70%); height:24px;
  border-radius:7px; background:var(--surface-alt); font-size:11px
}
.annual-track {
  display:flex; align-items:flex-end; height:100%; width:min(25px,60%); border-radius:7px;
  background:color-mix(in srgb,var(--accent) 6%,transparent)
}
.annual-track i { width:100%; border-radius:7px; transform-origin:bottom; background:linear-gradient(#aaaafb,var(--accent)) }
.annual-bars button { color:var(--sub) }
.annual-bars button[aria-pressed=true] .annual-track { transform:scaleX(1.08) }
.annual-bars button[aria-pressed=true] { background:var(--accent-soft); color:var(--accent-text); font-weight:680 }
.annual-bars button[aria-pressed=true] i { background:var(--accent) }
@media (hover:hover) {
  .annual-picker button:not(:disabled):hover,.expense-rows button:hover,.expense-chips button:not(:disabled):hover {
    color:var(--accent-text); background:var(--accent-soft)
  }
}
@container bill (max-width:780px) {
  .expense-pair { grid-template-columns:minmax(0,1fr); gap:12px }
  .annual-heading { flex-wrap:wrap }
  .annual-actions { flex:1 0 100%; justify-content:flex-start }
  .annual-title { flex:1 }
  .annual-heading .tile-art { width:62px }
}
@container bill (max-width:535px) {
  .expense-tools { padding-inline:10px }
  .expense-tools > summary { font-size:15px; gap:7px; padding:13px 0 }
  .expense-tools > summary .i-sliders { width:28px; height:28px; padding:5px }
  .expense-body { padding-bottom:10px; gap:12px }
  .expense-pair .bill-panel,.annual { padding:13px }
  .expense-chips { display:grid; grid-template-columns:repeat(3,1fr) }
  .expense-chips .desk-btn { min-height:35px }
  .annual-bars { grid-template-columns:repeat(6,minmax(0,1fr)); gap:6px }
  .annual-bars > * { grid-template-rows:60px auto }
  .annual-actions { gap:8px; flex-wrap:wrap }
  .annual-actions .primary { flex:auto }
  .annual-heading .tile-art { width:50px }
  #deskContent .annual-title h3 { font-size:17px }
  .annual-title span { font-size:12px }
  .expense-rows button { gap:5px }
}
@container bill (max-width:348px) {
  .annual-picker { flex:auto; justify-content:space-between }
  .annual-actions .primary { flex-basis:100% }
  .expense-tools > summary .i-sliders { display:none }
  .expense-save { grid-template-columns:minmax(0,1fr) }
  .expense-actions { gap:3px; flex-wrap:wrap }
}
@media (prefers-reduced-motion:no-preference) {
  .expense-tools > summary .i-chevron,.annual-heading .tile-art,.expense-chips button {
    transition:transform .38s var(--ease-spring),background .18s,color .18s
  }
  .expense-tools[open] .expense-pair,.annual-result:not(:empty) { animation:campus-enter .28s var(--ease-out) backwards }
  .expense-tools[open] .annual { animation:campus-enter .35s var(--ease-out) .05s backwards }
  .annual:is(:hover,:focus-within) .tile-art { transform:translateY(-3px) rotate(6deg) }
  .annual-track { transition:transform .27s var(--ease-spring) }
  .annual-bars i { animation:annual-rise .48s var(--ease-out) backwards }
  .expense-tools[open] .expense-line i { animation:expense-grow .42s var(--ease-out) backwards }
  .annual-actions [aria-busy=true] .ic { animation:annual-pulse 1s infinite alternate ease-in-out }
}
@keyframes expense-grow { from {transform:scaleX(0)} }
@keyframes annual-rise { from {transform:scaleY(0)} }
@keyframes annual-pulse { to {opacity:.55;transform:rotate(70deg) scale(.8)} }
`;
