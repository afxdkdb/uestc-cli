// Layout shared by the split desktop assets and the embedded mobile console.
export const campusStyle = String.raw`
.campus-app { --gap:18px; --round:20px; --bar:68px }
.campus-app[data-density=compact] { --gap:11px; --round:15px }
.campus-app .wrap { width:min(94%,1360px) }
.page-path,.nav-section,#allServices b { display:none }
#allServices { display:flex; align-items:center; gap:7px; color:var(--accent-text); font-weight:650;
  font-size:14px; padding:9px 13px; border-radius:12px; background:var(--accent-soft); white-space:nowrap }
#allServices .ic { width:18px; height:18px }
.top-query { border-radius:13px; height:38px }
.campus-app .headbar { gap:12px }
.campus-app .tools { gap:10px }
@media(min-width:1240px) {
  html[data-side=full] { --rail:211px }
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav button b {display:none!important}
  html[data-side=full] #mainNav { top:77px;height:calc(100dvh - 77px);padding:11px 14px 22px; gap:4px; background:var(--surface); scrollbar-width:thin }
  html[data-side=full] .headbar .brand { position:fixed; left:0; top:0; height:77px; width:var(--rail);
    padding:0 22px; z-index:2; background:var(--surface); border-right:1px solid var(--border); gap:11px }
  html[data-side=full] #mainNav .nav-section,html[data-side=auto] #mainNav:is(:hover,:focus-within) .nav-section {
    display:flex; align-items:center; margin:14px 12px 5px; color:var(--muted); font-size:12px;
    letter-spacing:.1em; font-weight:600; gap:11px }
  #mainNav .nav-section:after { content:''; height:1px; flex:1; background:var(--border) }
  html[data-side=full] #mainNav .nav-section:first-child { margin-top:0 }
  html[data-side=full] #mainNav button { font-size:15px; gap:14px; flex-basis:45px; padding-inline:17px }
  html[data-side=full] #mainNav .nav-ink { border-radius:13px; background:var(--accent-soft); box-shadow:none }
  html[data-side=full] #mainNav button.active:after { display:block; inset:50% 15px auto auto; height:6px;
    width:6px; border-radius:50%; background:var(--accent); transform:translateY(-50%) }
  html[data-side=full] #mainNav button:hover:not(.active) { background:var(--surface-alt) }
  html[data-side=full] .page-path { display:flex; align-items:center; gap:13px; font-size:14px; color:var(--muted) }
  .page-path .ic { width:14px; height:14px; color:var(--aux) }
  .page-path strong { color:var(--text); font-size:16px }
  html:not([data-side=top]) #allServices { margin-left:auto }
  html:not([data-side=top]) .top-query { width:clamp(210px,19vw,330px); justify-content:space-between }
  .campus-app[data-side=top] #mainNav button { font-size:14px; padding-inline:6px }
  .campus-app[data-side=top] .headbar.wrap { width:97%; max-width:1600px }
}
@media(min-width:1240px) and (max-height:720px) {
  html[data-side=full] #mainNav { gap:2px; padding-top:3px }
  html[data-side=full] #mainNav button { flex-basis:39px }
  html[data-side=full] #mainNav .nav-section { margin:7px 10px 3px }
}
@media(min-width:861px) and (max-width:1530px) {
  html[data-side=top] #mainNav button span {display:none}
  html[data-side=top] #mainNav button b {display:block!important}
  html[data-side=top] #allServices span {display:none}
}
@media(min-width:861px) and (max-width:1239px) {
  .campus-app .headbar.wrap { width:97%; gap:5px }
  .campus-app .tools { gap:3px }
  #allServices { padding:9px }
  #allServices span { display:none }
  .campus-app #mainNav button { padding-inline:5px }
}
@media(min-width:861px) and (max-width:1000px) {
  .campus-app .brand {font-size:16px;gap:6px}
  .campus-app .brand img {width:32px;height:32px}
  .campus-app .brand small {display:none}
}
@media(max-width:860px) {
  .campus-app { --gap:14px; --round:18px; --bar:60px }
  .campus-app .tools { gap:4px }
  .campus-app .headbar {gap:4px}
  .campus-app #mainNav { padding-inline:0 20%; gap:0 }
  .campus-app #mainNav button:not([data-primary]) { display:none }
  .campus-app #mainNav button { order:var(--slot); gap:4px; flex:1 1 0 }
  #allServices { position:fixed; bottom:env(safe-area-inset-bottom); right:0; z-index:1; width:20%; height:62px;
    flex-direction:column; justify-content:center; gap:4px; color:var(--sub); background:none; padding:0; font-size:12px }
  #allServices span {display:none}
  #allServices b {display:block}
  #allServices .ic,.campus-app #mainNav .ic { width:21px; height:21px }
  .campus-app #mainNav .nav-ink { inset:3px 9px 4px; border-radius:15px; box-shadow:none }
}
@media(min-width:1240px) and (max-width:1300px){
  html[data-side=top] .headbar { gap:7px }
  html[data-side=top] #mainNav button { padding-inline:5px }
}
.page-guide {display:flex;flex-wrap:wrap;align-items:center;gap:6px 9px;margin-bottom:var(--gap)}
.page-guide button {display:flex;align-items:center;gap:7px;border-radius:11px;padding:9px 14px;
  font-size:14px;font-weight:600;background:var(--surface);color:var(--sub);border:1px solid var(--border)}
.tool-page .page-guide button {background:var(--surface-alt);border-color:transparent}
.page-guide button:after {content:'';width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;
  transform:translateY(-2px) rotate(45deg);opacity:.72}
.page-guide button:is(:hover,:focus-visible) {background:var(--accent-soft);color:var(--accent-text)}
.campus-app [data-jump-label],.campus-app #termExams {scroll-margin-top:calc(var(--bar) + 16px)}
.campus-app [data-jump-label]:focus-visible {outline:2px solid var(--accent);outline-offset:2px}
@media(max-width:860px){
  .page-guide {gap:6px}
  .page-guide button {padding:9px 10px;font-size:13px}
  .page-guide button:after {display:none}
}
@media(prefers-reduced-motion:no-preference){
  .page-guide button {transition:background-color .2s,color .2s,transform .2s var(--ease-spring)}
  .page-guide button:active {transform:scale(.96)}
}
/* A short launch area, four live figures and a week at a glance. */
.welcome-grid {display:grid;grid-template-columns:minmax(0,1.98fr) minmax(304px,1fr);gap:var(--gap);margin:var(--gap) 0}
#main[data-page=today] .welcome-grid .hero {margin:0;padding:24px 28px;min-height:188px;border-radius:var(--round)}
#main[data-page=today] .welcome-grid h1 {font-size:clamp(24px,2.08vw,32px);line-height:1.34}
#main[data-page=today] .welcome-grid .campus {height:auto;width:75%;max-width:none;right:-8%;bottom:0}
#main[data-page=today] .welcome-grid .actions {margin-top:19px;gap:8px}
.welcome-grid .actions .btn {min-height:37px;padding:9px 13px;font-size:13px}
.welcome-grid .actions .ic {width:16px;height:16px}
.welcome-grid .quick-panel {display:flex;flex-direction:column;justify-content:center;padding:16px 19px;gap:10px}
.quick-head {display:flex;align-items:center;justify-content:space-between}
.quick-head h2 {font-size:16px}
.quick-head .link {font-size:12px;gap:3px}
.quick-head .link .ic {width:14px}
#main .quick-panel .desk-bar {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 10px;margin:0}
#main .quick-panel .desk-bar button {display:flex;align-items:center;gap:7px;justify-content:center;
  flex-direction:column;font-weight:550;background:none;color:var(--sub);border:0;box-shadow:none;padding:0 2px;
  min-height:56px;font-size:12.5px;line-height:1.2}
.quick-panel .desk-bar .ic {width:32px;height:32px;padding:7px;border-radius:11px;background:var(--accent-soft);
  color:var(--accent-text);transition:transform .24s var(--ease-spring)}
.quick-panel [data-desk=grade] .ic,.quick-panel [data-desk=find] .ic {color:var(--sky-ink);background:var(--sky)}
.quick-panel [data-desk=room] .ic {color:var(--ok);background:var(--mint)}
.quick-panel [data-desk=bill] .ic {color:var(--warn);background:var(--sun)}
.quick-panel [data-desk=settings] .ic {color:var(--danger);background:var(--rose)}
#main:not([data-page=today]) .quick-panel {display:none}
.fold-hero .welcome-grid .quick-panel {padding-block:9px;margin-bottom:var(--gap)}
.fold-hero .quick-panel .quick-head {display:none}
@media(min-width:861px){
  .fold-hero #main .quick-panel .desk-bar {grid-template-columns:repeat(6,minmax(0,1fr))}
  .fold-hero #main .quick-panel .desk-bar button {flex-direction:row;min-height:36px}
  .campus-app #examFocus:not([hidden]) {padding-inline-end:74px}
}
#main:not([data-page=today]) .welcome-grid,.fold-hero .welcome-grid {display:block;margin:0}
.fold-hero #main[data-page=today] .welcome-grid .hero {min-height:0;margin:12px 0;padding:12px 108px 12px 17px}
.fold-hero #main[data-page=today] .welcome-grid .actions {margin:0}
.campus-app #main:not([data-page=today]):not([data-page=schedule]) .hero {margin:var(--gap) 0;
  padding:17px 24px;min-height:104px;border-radius:var(--round)}
.campus-app #main:not([data-page=today]):not([data-page=schedule]) .hero h1 {font-size:25px}
.campus-app #view-search > * + *, .campus-app #view-inbox > * + *,
.campus-app .tool-page > * + * {margin-top:var(--gap)}
.campus-app #view-inbox > .grid-2 {grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.campus-app #view-inbox > .grid-2 .stack {min-width:0}
.campus-app .tool-page > #deskContent > h2:first-child {display:none}
#view-bus #routes {max-width:100%}
#view-bus #fullBusList {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:18px}
#view-bus #fullBusList > * {margin:0}
.day-board {display:grid;grid-template-columns:minmax(0,1.6fr) minmax(330px,1fr);gap:var(--gap);margin-bottom:var(--gap)}
.day-board .card {padding:18px 21px;min-width:0}
.day-board .section-head {margin:0 0 13px}
.day-board h2 {font-size:17px;gap:9px}
.day-board h2 .tint {width:30px;height:30px;border-radius:10px}
.day-board h2 .ic {width:17px;height:17px}
.day-rail {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:clamp(4px,.6vw,10px)}
.day-rail button {display:grid;justify-items:center;align-content:center;gap:3px;min-height:79px;
  border-radius:15px;font-variant-numeric:tabular-nums;color:var(--text);background:var(--surface-alt);line-height:1.35}
.day-rail button span {font-size:12px;color:var(--sub)}
.day-rail button strong {font-size:19px}
.day-rail button i {width:5px;height:5px;border-radius:50%}
.day-rail [data-mark=lesson] i {background:var(--accent)}
.day-rail [data-mark=exam] i {background:var(--warn)}
.day-rail .is-today {box-shadow:inset 0 0 0 1px var(--accent)}
.day-rail button[aria-pressed=true] {color:white;background:linear-gradient(155deg,#8070f0,#5948cd);
  box-shadow:0 5px 12px #6755df30}
.day-rail button[aria-pressed=true] span {color:white}
.day-rail button[aria-pressed=true]:not([data-mark=""]) i {background:white}
#dayPreview {display:flex;align-items:center;flex-wrap:wrap;gap:9px 14px;padding-top:15px;overflow-wrap:anywhere}
#dayPreview > div:first-child {flex:1;min-width:0}
#dayPreview b {font-size:15px;line-height:1.55}
#dayPreview small {display:block;color:var(--sub);font-size:12.5px;line-height:1.65}
#dayPreview .week-event {display:flex;gap:12px;align-items:center;flex-basis:100%!important}
.week-event time {color:var(--accent-text);font-weight:650}
#dayPreview .desk-btn {min-height:35px;background:var(--accent-soft);color:var(--accent-text);font-size:13px}
.day-board #nowStrip {display:grid;grid-template-columns:1fr auto;align-items:center;background:var(--surface);
  margin:0;padding:18px 21px;gap:11px 8px;align-content:space-between}
#nowStrip h2,#nowStrip > div:first-of-type {grid-column:1/-1}
.day-board #nowStrip > div {min-width:0;overflow-wrap:anywhere}
.day-board #nowStrip b {font-size:14px}
.day-board #nowStrip small {font-size:12.5px}
.day-board #nowStrip small:empty {display:none}
.day-board #nowStrip progress {height:7px;display:block;margin:8px 0;color:var(--ok);width:100%}
.day-board #nowStrip .todo-actions {display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.day-board #nowStrip .desk-btn {padding:7px 10px;min-height:35px;background:var(--mint);color:var(--ok);font-size:13px}
.sync-panel {margin:var(--gap) 0;display:flex;gap:15px;align-items:center;flex-wrap:wrap}
.sync-panel h2 {font-size:15px}
.sync-panel #deskUpdates {margin:0}
#main[data-page=today] .welcome-grid .hero.custom-hero .campus {display:none}
.campus-app #problem:not([hidden]) {padding:9px 16px;font-size:13px;margin-bottom:var(--gap);border-radius:14px}
#serviceDirectory {background:var(--surface);border:1px solid var(--border);box-shadow:var(--shadow-float);
  color:var(--text);margin:auto;width:min(790px,94vw);border-radius:25px;padding:22px;
  max-height:min(790px,90dvh);overflow:hidden}
#serviceDirectory[open] {display:flex;flex-direction:column;gap:16px}
#serviceDirectory::backdrop {background:#13183e55;backdrop-filter:blur(6px)}
.directory-head,.directory-input,.directory-grid button {display:flex;align-items:center;gap:12px}
.directory-head {justify-content:space-between}
.directory-head h2 {font-size:21px}
.directory-input {background:var(--surface-alt);border-radius:14px;color:var(--sub);padding:0 15px;flex:none}
.directory-input:focus-within {box-shadow:inset 0 0 0 1.5px var(--accent)}
#directorySearch {flex:1;min-width:0;background:transparent;border:0;height:43px;outline:none;color:var(--text);font:inherit;padding:0}
.directory-body {overflow:auto;overscroll-behavior:contain;padding:2px 5px 8px}
.directory-body h3 {font-size:14px;margin:0 0 8px;color:var(--sub);font-weight:650}
.directory-body section + section {margin-top:16px}
.directory-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
@media(min-width:861px) {
  .directory-body section:nth-child(3) .directory-grid:has(button:nth-child(4)) {grid-template-columns:repeat(2,minmax(0,1fr))}
}
.directory-grid button {background:var(--surface-alt);min-width:0;padding:13px 11px;text-align:left;
  border-radius:14px;font-size:14px;gap:9px;line-height:1.4}
.directory-grid button[aria-current=page] {box-shadow:inset 0 0 0 1.5px var(--accent);background:var(--accent-soft)}
.directory-grid button small {display:block;color:var(--sub);margin-top:3px;font-size:11.5px}
.directory-grid .tint {flex:none}
@media(prefers-reduced-motion:no-preference) {
  @keyframes campus-arrive {from {opacity:0;transform:translateY(10px) scale(.986)} to{opacity:1;transform:none}}
  #serviceDirectory[open],.quick-panel,.day-board .card {animation:campus-arrive .34s var(--ease-out) both}
  .day-board #nowStrip {animation-delay:50ms}
  #serviceDirectory[open] .directory-body section {animation:campus-arrive .28s var(--ease-out) backwards}
  #serviceDirectory[open] section:nth-child(2) {animation-delay:.035s}
  #serviceDirectory[open] section:nth-child(3) {animation-delay:.07s}
  #serviceDirectory[open] section:nth-child(4) {animation-delay:.105s}
  .day-rail button,.directory-grid button,#allServices {transition:transform .2s var(--ease-spring),background-color .18s,box-shadow .18s}
  @media(hover:hover){
    .day-rail button:hover,.directory-grid button:hover,#allServices:hover {transform:translateY(-2px);box-shadow:var(--shadow-hover)}
    .quick-panel .desk-bar button:hover .ic {transform:translateY(-2px) scale(1.09)}
    #mainNav button:hover .ic {transform:translateY(-1px)}
  }
  .day-rail button:active,.directory-grid button:active,#allServices:active {transform:scale(.96)}
}
@media(max-width:1060px) {
  .welcome-grid {grid-template-columns:minmax(0,1fr) 270px}
  #main[data-page=today] .welcome-grid .hero {padding:20px}
  .day-board {grid-template-columns:minmax(0,1.4fr) minmax(290px,1fr)}
}
@media(max-width:860px) {
  .campus-app .wrap {width:calc(100% - 28px)}
  .campus-app #view-inbox > .grid-2 {grid-template-columns:minmax(0,1fr)}
  .day-board,.welcome-grid {grid-template-columns:1fr}
  #main[data-page=today] .welcome-grid .hero {padding:18px;min-height:166px}
  #main[data-page=today] .welcome-grid .actions {margin-top:13px;flex-wrap:wrap}
  #main .quick-panel .desk-bar {grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
  .quick-panel .quick-head {display:none}
  .welcome-grid .quick-panel {padding:10px 8px}
  .day-board .card,.day-board #nowStrip {padding:15px}
  .day-rail button {min-height:68px;border-radius:12px;padding:0}
  .day-rail button strong {font-size:17px}
  .day-rail button span {font-size:11px}
  #serviceDirectory {width:100%;max-width:100vw;border-radius:22px 22px 0 0;margin:auto 0 0;max-height:88dvh;
    padding:16px 12px calc(16px + env(safe-area-inset-bottom))}
  #serviceDirectory[open] {gap:12px}
  .directory-head {padding-inline:5px}
  .directory-grid {grid-template-columns:repeat(2,minmax(0,1fr))}
  .directory-body section:nth-child(-n+2) .directory-grid {grid-template-columns:repeat(3,minmax(0,1fr))}
  .directory-body section:nth-child(-n+2) button {flex-direction:column;gap:6px;text-align:center;padding-inline:3px}
  .directory-head .icon-btn:focus-visible {outline-width:2px;outline-offset:0}
  .directory-body {padding-inline:2px}
  .directory-grid button {padding:12px 9px}
  .directory-grid button small {display:none}
}
@media(max-width:640px) {
  #main[data-page=today] .welcome-grid .hero:not(.custom-hero) {padding-bottom:82px}
  #main[data-page=today] .welcome-grid .hero .campus {height:94px;width:auto;max-width:100%;right:0}
  #main[data-page=today] .welcome-grid .hero .actions {gap:7px;display:flex}
  #main[data-page=today] .welcome-grid .hero .actions .btn {padding:7px 10px;min-height:35px;font-size:12px;gap:4px}
  .fold-hero #main[data-page=today] .welcome-grid .hero {padding:12px!important;min-height:0}
  #main[data-page=today] .welcome-grid .hero h1 {font-size:23px}
  #main[data-page=today] .welcome-grid #hdrMeta {font-size:12px;margin-top:8px}
  #main .quick-panel .desk-bar button {font-size:11px;min-height:52px;padding:0;gap:6px}
  .campus-app #main:not([data-page=today]):not([data-page=schedule]) .hero {padding:16px;min-height:0}
  .campus-app #main:not([data-page=today]):not([data-page=schedule]) .hero h1 {font-size:21px}
  .campus-app #main:not([data-page=today]) .hero .campus {display:none}
  .campus-app #kpiStrip .tile:not(.compact) {padding:13px;min-height:116px}
  .campus-app #kpiStrip .kpi-val {font-size:24px}
  .campus-app #kpiStrip .kpi-label {font-size:13px}
  .campus-app #kpiStrip .tile-stamp {font-size:10px}
  .day-board #nowStrip small {font-size:12px}
  .directory-grid .tint {width:27px;height:27px}
  .directory-grid button {font-size:13px}
  #dayPreview {gap:6px}
}
@media(max-width:375px) {
  #main[data-page=today] .welcome-grid .hero h1 {font-size:clamp(18px,5.9vw,22px);text-wrap:balance}
  .campus-app #kpiStrip .kpi-val {font-size:21px}
  .directory-grid button {gap:6px;padding-inline:6px}
  .campus-app .headbar .tools {gap:0}
  .campus-app .headbar .tools :is(.icon-btn,.top-query,.avatar) {width:34px}
  .campus-app .headbar .brand img {width:30px;height:30px}
  #main .quick-panel .desk-bar {gap:2px}
  .day-board .week-overview {padding:12px 10px}
  .day-rail {gap:3px}
}
`;
