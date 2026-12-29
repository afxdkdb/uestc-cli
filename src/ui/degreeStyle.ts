import { knowledgeStyle } from './knowledgeStyle.js';
import { degreeAdvisorStyle } from './degreeAdvisorStyle.js';
import { degreeCoursesStyle } from './degreeCoursesStyle.js';

export const degreeStyle = String.raw`
${knowledgeStyle}
.merit-planner {padding:16px;border:1px solid var(--border);border-radius:20px;background:var(--surface)}
.merit-planner>summary {cursor:pointer;color:var(--accent-text);font-weight:700}
.merit-planner[open]>summary {padding-bottom:10px;border-bottom:1px solid var(--border)}
.merit-fields,.merit-rules {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}
.merit-weight,.merit-report {padding:14px;border-radius:15px;background:var(--accent-soft);min-width:0}
.merit-weight:nth-child(2) {background:var(--sky)}
.merit-weight:nth-child(3) {background:var(--mint)}
.merit-weight>.merit-fields {grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:0}
#campusDesk .merit-fields>label {display:grid;gap:6px;color:var(--sub);font-size:13px;min-width:0}
#campusDesk .merit-fields :is(input,select) {box-sizing:border-box;min-width:0;width:100%;max-width:100%;color:var(--text);background:var(--surface)}
.merit-lines {margin-block:12px;overflow-wrap:anywhere}
.merit-report {margin-block:12px;background:linear-gradient(112deg,var(--accent-soft),var(--sky))}
.merit-report p {margin:0}
@container degree (max-width:760px){
  .merit-fields {grid-template-columns:repeat(2,minmax(0,1fr))}
  .merit-rules {grid-template-columns:1fr}
}
@container degree (max-width:430px){
  .merit-fields {grid-template-columns:1fr}
  .merit-planner {padding:12px}
}
@media (prefers-reduced-motion:no-preference){
  .merit-planner[open]>.merit-rules .merit-weight {animation:degree-rise .22s ease-out both}
  .merit-planner[open]>.merit-rules .merit-weight:nth-child(2){animation-delay:45ms}
  .merit-planner[open]>.merit-rules .merit-weight:nth-child(3){animation-delay:90ms}
  @keyframes degree-rise {from {opacity:0;transform:translateY(5px)}}
}
.degree-loading, .degree-title, .degree-audit, .degree-private, .degree-blank,
.degree-editor .degree-headline, .degree-forecast > div, .degree-module-tools, .degree-state,
.degree-gap, .degree-switch > button, .degree-save, .degree-module-id {
  display:flex; align-items:center; gap:8px
}
#deskContent:has(.degree-info) { container:degree / inline-size; scrollbar-width:thin; scrollbar-color:var(--border) transparent }
#campusDesk:has(.degree-info) { height:min(90dvh,850px) }
html.private #campusDesk:has(.degree-info) { height:fit-content }
#campusDesk #deskContent:has(.degree-info) { padding:22px 26px 24px }
.degree-title { gap:14px; flex-wrap:wrap; margin-bottom:16px }
#deskContent .degree-title h2 { margin:0 auto 0 0; font-size:23px }
.degree-title small { font-size:12px; color:var(--sub) }
.degree-audit { background:var(--sun); color:var(--warn); padding:7px 12px; border-radius:18px; font-size:13px; gap:6px }
.degree-audit.passed { color:var(--ok); background:var(--mint) }
.degree-info { display:grid; gap:18px; font-size:14px; font-variant-numeric:tabular-nums; line-height:1.5 }
.degree-info > *, .degree-info input { min-width:0 }
.degree-title .ic,.degree-info .ic,.degree-loading .ic,.degree-private .ic { width:17px; height:17px; flex:none }
.degree-private, html.private :is(.degree-info,.degree-title .desk-sensitive) { display:none }
html.private .degree-private, .degree-loading, .degree-blank:not([hidden]) {
  display:flex; justify-content:center; border-radius:16px; padding:42px 18px;
  background:var(--surface-alt); color:var(--sub); font-size:14px
}
.degree-loading .ic,.degree-private .ic,.degree-blank .ic { color:var(--accent-text); width:21px; height:21px }
.degree-overview {
  position:relative; display:flex; align-items:center; gap:clamp(20px,3cqi,38px);
  background:radial-gradient(ellipse at 85% 120%,var(--mint),transparent 50%),
    linear-gradient(104deg,var(--accent-soft) 7%,var(--sky) 94%);
  padding:19px 24px; border-radius:20px; isolation:isolate; overflow:hidden
}
.degree-ring {
  flex:none; width:108px; aspect-ratio:1;
  position:relative; display:flex; flex-direction:column; align-items:center; justify-content:center;
  border-radius:50%; background:color-mix(in srgb,var(--surface) 62%,transparent);
  box-shadow:0 4px 15px #5143b217
}
.degree-ring svg { position:absolute; inset:0; width:100%; height:100%; transform:rotate(-90deg); fill:none }
.degree-ring circle { stroke-width:7; stroke-linecap:round }
.degree-ring .track { stroke:color-mix(in srgb,var(--accent) 14%,transparent) }
.degree-ring .value { stroke:var(--accent); stroke-dasharray:100 }
.degree-ring b { font-size:21px; line-height:1.25; letter-spacing:-.04em; color:var(--accent-text) }
.degree-ring span { font-size:12px; color:var(--sub) }
.degree-figures { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); flex:1; margin-right:22%; min-width:0 }
.degree-figure { padding-left:clamp(16px,3.8cqi,46px); display:grid; gap:5px; align-content:center }
.degree-figure + .degree-figure { border-left:1px solid color-mix(in srgb,var(--accent-text) 15%,transparent) }
.degree-figure:first-child { padding-left:0 }
.degree-figure span { font-size:14px; color:var(--sub); font-weight:550 }
.degree-figure strong { font-size:clamp(22px,3.2cqi,32px); font-weight:730; line-height:1.14; letter-spacing:-.02em; overflow-wrap:anywhere }
.degree-figure:last-child strong { color:var(--ok) }
.degree-art { width:25%; height:100%; position:absolute; bottom:0; right:1.5%; z-index:-1 }
.degree-goal {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(195px,25%); gap:22px;
  border:1px solid var(--border); border-radius:19px; padding:16px 16px 16px 20px
}
#deskContent h3.degree-headline { font-size:16px; margin:0; font-weight:670 }
.degree-headline .ic { color:var(--accent-text); width:19px; height:19px }
.degree-fields {
  display:grid; gap:12px; align-items:end; margin:12px 0 9px;
  grid-template-columns:repeat(4,minmax(0,1fr)) auto
}
.degree-fields label { display:grid; gap:5px; font-size:13px; color:var(--sub); min-width:0 }
#deskContent .degree-fields input {
  width:100%; height:39px; font-weight:600; font-size:15px; padding:6px 11px;
  color:var(--text); background:var(--surface-alt); border:1px solid transparent; border-radius:11px;
  appearance:textfield; -moz-appearance:textfield; transition:background .2s,border-color .2s,box-shadow .2s
}
.degree-fields input::-webkit-inner-spin-button, .degree-fields input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0 }
#deskContent .degree-fields label:last-of-type input { color:var(--accent-text); background:var(--surface); border-color:var(--accent) }
#deskContent .degree-fields input:focus { border-color:var(--accent); outline:0; box-shadow:0 0 0 3px var(--accent-soft); background:var(--surface) }
#deskContent .degree-fields input:invalid { border-color:var(--danger) }
.degree-fields input::placeholder { font-size:13px; font-weight:450; color:var(--muted) }
.degree-editor small { display:block; color:var(--muted); font-size:12px }
.degree-save { justify-content:center; min-height:39px; min-width:90px; font-size:14px }
.degree-save[disabled] { opacity:1; background:var(--accent-soft); color:var(--accent-text); box-shadow:none; transform:none }
.degree-forecast {
  background:linear-gradient(130deg,var(--accent-soft),color-mix(in srgb,var(--sky),var(--surface)));
  border-radius:14px; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:5px; padding:15px 10px; color:var(--accent-text); text-align:center
}
.degree-forecast > div { font-size:13px; font-weight:600; gap:5px }
.degree-forecast > span { font-size:12px; color:var(--sub) }
.degree-forecast.has-value { color:var(--ok); background:linear-gradient(130deg,var(--mint),var(--sky)) }
.degree-result { font-size:29px; line-height:1.22; letter-spacing:-.025em }
.degree-bar {
  position:sticky; top:-22px; z-index:2; background:var(--surface);
  display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:13px;
  margin-top:-8px; padding:8px 0 13px
}
.degree-bar > .degree-switch { display:flex; overflow:clip; align-items:center; padding:4px; border-radius:14px }
.degree-switch button { gap:6px; justify-content:center; white-space:nowrap; min-height:35px; border-radius:11px; background:transparent; font-weight:600 }
.degree-courses, .degree-blank, .degree-module-list { grid-column:1/-1; min-width:0 }
.degree-switch > button:focus-visible { outline-offset:-2px }
.degree-info [hidden] { display:none }
.degree-module-tools { justify-content:flex-end; min-width:0; gap:10px }
.degree-module-tools small { font-size:12px; color:var(--sub); white-space:nowrap }
.degree-gap { background:transparent; min-height:36px; padding:0 9px; color:var(--sub); white-space:nowrap; font-size:13px }
.degree-gap .ic { border-radius:5px; padding:1px; border:1px solid var(--aux); stroke:transparent; width:16px; height:16px }
.degree-gap[aria-pressed=true] { color:var(--accent-text) }
.degree-gap[aria-pressed=true] .ic { background:var(--action); border-color:var(--action); stroke:white; stroke-width:3 }
.degree-search { width:min(200px,46%); position:relative }
.degree-search .ic { position:absolute; inset:50% auto auto 11px; transform:translateY(-50%); color:var(--muted); pointer-events:none }
#deskContent .degree-search input[type=search] { padding-left:35px; height:37px; width:100%; font-size:13px; background:var(--surface); border-radius:12px }
.degree-module-list { display:grid }
.degree-module:not([hidden]) {
  display:grid; align-items:center; grid-template-columns:auto minmax(0,1.5fr) minmax(0,1fr) minmax(110px,.54fr);
  gap:14px; padding:14px 13px; border-bottom:1px solid var(--border)
}
.degree-module.major { background:color-mix(in srgb,var(--accent-soft) 48%,var(--surface)); border-radius:14px; border:0 }
.degree-module.minor { padding-left:34px }
.degree-module-id { min-width:34px; min-height:34px; padding:2px 5px; justify-content:center; border-radius:11px; background:var(--sky); color:var(--sky-ink); font-size:13px; font-weight:650 }
.degree-module-id[data-level=group] { background:var(--accent-soft); color:var(--accent-text) }
.degree-module-id[data-level=section] { background:var(--rose); color:var(--danger) }
.degree-module-id[data-level="2"] { background:var(--mint); color:var(--ok) }
.degree-module-id[data-level="3"] { background:var(--sun); color:var(--warn) }
.degree-module-id[data-level="4"] { background:var(--cyan); color:var(--cyan-ink) }
.degree-module-copy { display:grid; gap:3px; overflow-wrap:anywhere }
.degree-module-copy strong { font-weight:650; font-size:15px }
.degree-module-copy small { font-size:12px; color:var(--sub) }
.degree-meter { display:grid; gap:6px; color:var(--accent-text) }
.degree-meter > :first-child { display:flex; align-items:baseline; justify-content:space-between; gap:4px; flex-wrap:wrap; font-size:12px }
.degree-amount { color:var(--sub) }
.degree-amount b { font-size:15px; color:var(--text) }
.degree-track { height:7px; background:color-mix(in srgb,var(--accent) 13%,transparent); border-radius:8px; overflow:hidden }
.degree-track i { display:block; height:100%; border-radius:inherit; background:linear-gradient(90deg,var(--action),#9188f5); transform-origin:left }
.degree-state { font-size:12px; font-weight:600; line-height:1.5; color:var(--sub); background:var(--surface-alt); padding:5px 10px; border-radius:10px; justify-self:end; gap:5px; overflow-wrap:anywhere }
.degree-state .ic { width:14px; height:14px }
.degree-module[data-tone=gap] .degree-state { color:var(--warn); background:var(--sun) }
.degree-module[data-tone=done] .degree-state { color:var(--ok); background:var(--mint) }
.degree-module[data-tone=done] .degree-meter { color:var(--ok) }
.degree-module[data-tone=done] .degree-track i { background:linear-gradient(90deg,#14a688,#61d3af) }
.degree-module:last-child { border-bottom:0 }
@media (prefers-reduced-motion:no-preference) {
  .degree-info { animation:degree-rise .28s var(--ease-out) both }
  .degree-ring .value { animation:degree-draw .85s var(--ease-out) both }
  .degree-track i { animation:degree-fill .65s var(--ease-out) both }
  .degree-cap { animation:degree-float 4.6s ease-in-out infinite }
  .degree-loading .ic { animation:degree-spin 1.2s linear infinite }
  .degree-module { transition:background .18s }
  .degree-module-id,.degree-gap .ic { transition:transform .24s var(--ease-spring) }
  .degree-gap:active .ic { transform:scale(.9) }
}
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  .degree-module:hover { background:var(--surface-alt); border-radius:12px }
  .degree-module:hover .degree-module-id { transform:translateY(-2px) }
}
@keyframes degree-rise { from { opacity:0; transform:translateY(7px) } }
@keyframes degree-draw { from { stroke-dashoffset:100 } }
@keyframes degree-fill { from { transform:scaleX(0) } }
@keyframes degree-float { 50% { transform:translateY(-4px) } }
@keyframes degree-spin { to { transform:rotate(1turn) } }
@container degree (max-width:832px) {
  .degree-fields { gap:8px }
  .degree-goal { padding:14px; gap:12px; grid-template-columns:minmax(0,1fr) 184px }
  .degree-figure { padding-left:20px }
  .degree-ring { width:96px }
  .degree-module:not([hidden]) { gap:10px; grid-template-columns:auto minmax(0,1.15fr) minmax(0,1fr) 114px }
  .degree-save { min-width:76px; font-size:13px; padding-inline:9px }
}
@container degree (max-width:720px) {
  .degree-title { gap:8px; margin-bottom:14px }
  .degree-title small { display:none }
  .degree-info { gap:14px }
  .degree-overview { gap:18px; padding:16px }
  .degree-figure { padding-left:14px }
  .degree-figure span { font-size:13px }
  .degree-goal { grid-template-columns:1fr }
  .degree-forecast { flex-direction:row; flex-wrap:wrap; padding:10px; column-gap:10px }
  .degree-result { font-size:23px }
  .degree-bar { grid-template-columns:minmax(0,1fr); gap:10px }
  .degree-switch button { flex:1; padding-inline:6px }
  .degree-module-tools small { margin-right:auto }
  .degree-module:not([hidden]) { grid-template-columns:auto minmax(0,1fr) minmax(0,auto); gap:6px 10px; padding:13px 10px }
  .degree-module .degree-state { grid-area:1/3; max-width:125px }
  .degree-meter { grid-column:2/-1; gap:5px }
  .degree-module.minor { padding-left:20px }
  .degree-state { font-size:11px; padding:4px 7px }
}
@container degree (max-width:580px) {
  #deskContent .degree-title h2 { font-size:20px }
  .degree-audit { font-size:12px; padding:6px 9px; gap:4px }
  .degree-audit .ic { width:14px }
  .degree-figures { margin-right:0 }
  .degree-art { display:none }
  .degree-goal { padding:13px; border-radius:17px }
  .degree-fields { grid-template-columns:repeat(2,minmax(0,1fr)); margin:11px 0 8px }
  .degree-fields .degree-save { grid-column:1/-1; min-height:38px; margin-top:2px }
  .degree-fields label { font-size:12px; gap:3px }
  #deskContent .degree-fields input { font-size:16px }
  .degree-forecast { border-radius:12px; gap:1px 12px; padding:8px }
  .degree-forecast > span { width:100% }
  .degree-editor small { font-size:11px }
  .degree-module-copy strong { font-size:14px }
  .degree-module-id { min-width:29px; min-height:29px; font-size:12px }
  .degree-module-tools { gap:4px }
  .degree-search { width:44% }
  #deskContent .degree-search input[type=search] { font-size:16px }
  .degree-search input::placeholder { font-size:13px }
  .degree-ring { width:76px }
  .degree-ring b { font-size:16px }
  .degree-ring span { font-size:10px }
}
@container degree (max-width:455px) {
  .degree-overview { justify-content:flex-start; display:grid; grid-template-columns:1fr; gap:12px; padding:13px 15px }
  .degree-figures { text-align:center; border-top:1px solid color-mix(in srgb,var(--accent-text) 11%,transparent); padding-top:10px }
  .degree-figure { padding-left:0; gap:1px }
  .degree-figure span { font-size:12px }
  .degree-ring { flex-direction:row; width:max-content; gap:6px; padding-left:44px; min-height:34px; aspect-ratio:auto; background:none; box-shadow:none }
  .degree-ring svg { width:34px; height:34px }
  .degree-ring b { font-size:19px }
  .degree-ring span { font-size:12px }
  .degree-art { display:block; width:106px; height:61px; top:0; right:10px }
  .degree-module:not([hidden]) { column-gap:7px; padding-inline:6px; grid-template-columns:auto minmax(0,1fr) fit-content(34%) }
  .degree-state .ic { display:none }
  .degree-switch .ic { width:15px; height:15px }
  .degree-module-copy small { font-size:11px }
}
@container degree (max-width:344px) {
  #deskContent .degree-title h2 { font-size:17px }
  .degree-switch button { font-size:13px }
  .degree-module-tools { flex-wrap:wrap }
  .degree-module-tools small { font-size:11px }
  .degree-gap { padding:3px }
  .degree-figure strong { font-size:19px }
  .degree-art { width:84px }
  .degree-audit { padding:6px }
  .degree-audit .ic { display:none }
}
@media (max-width:760px) {
  .degree-bar { top:-16px }
  #campusDesk:has(.degree-info) { height:100dvh; max-height:100dvh }
  #campusDesk #deskContent:has(.degree-info) { padding:16px 14px 26px }
}
${degreeCoursesStyle}
${degreeAdvisorStyle}
`;
