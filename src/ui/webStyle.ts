export const webStyle = String.raw`
/* Desktop controls share the toolbar. Leave enough space for all nine navigation links. */
.top-query { display:flex; align-items:center; position:relative; gap:6px; padding:0 10px;
  height:36px; border:1px solid var(--border); border-radius:12px; color:var(--muted); background:var(--surface-alt) }
.site-result { color:var(--accent-text); text-decoration:none }
.site-result:hover,.site-result:focus-visible { background:var(--accent-soft) }
.site-result .ic { margin-left:auto; transform:rotate(-45deg) }
.top-query .ic,.top-query kbd { pointer-events:none }
.top-query kbd { white-space:nowrap; font:500 11px system-ui; padding:1px 4px; border:1px solid var(--border); border-radius:5px }
#topQuery { position:absolute; inset:0; width:100%; font:inherit; color:var(--text); border:none; background:transparent;
  padding-left:34px; font-size:13px; border-radius:inherit; cursor:text }
.top-query:before { content:""; width:38px; order:1 }
.top-query kbd { order:2 }
@media (min-width:1421px) and (max-width:1580px) {
  .headbar.wrap { width:96%; max-width:1420px }
  #mainNav button { padding-inline:4px; font-size:13px }
}
@media (max-width:1100px) {
  .top-query { border:none; width:38px; height:42px; padding:0; justify-content:center; background:transparent; color:var(--sub) }
  .top-query kbd,.top-query:before,#topQuery::placeholder { display:none; color:transparent }
  #topQuery { padding:0; color:transparent; cursor:pointer }
}
@media (max-width:400px) {
  .headbar .brand small,.headbar .divide { display:none }
  .headbar .tools { gap:1px }
  .headbar.wrap { gap:4px; width:calc(100% - 20px) }
  .headbar .brand { font-size:16px; gap:5px }
  .headbar .brand img { width:33px; height:33px }
  .headbar .tools :is(.avatar,.icon-btn,.top-query) { width:37px }
}
#compactHero { position:absolute; top:12px; right:14px; padding:6px 10px; font-size:12px; border-radius:10px;
  background:color-mix(in srgb,var(--surface) 84%,transparent); color:var(--sub); z-index:1 }
#main:not([data-page=today]) #compactHero { display:none }
#main[data-page=today] .hero-copy { max-width:100% }
#main[data-page=today] #heroTitle { padding-right:74px }
@media(min-width:861px) {
  #main[data-page=today] .hero { min-height:165px; padding-block:19px; margin-top:16px }
  #main[data-page=today] h1 { font-size:clamp(28px,2.35vw,35px) }
  #main[data-page=today] .actions { margin-top:13px }
  #main[data-page=today] .hero .campus { max-width:62% }
}
.fold-hero #main[data-page=today] .hero { min-height:0; padding:12px 106px 12px 18px; margin-block:12px; border-radius:16px }
.fold-hero #main[data-page=today] .hero .campus,.fold-hero #main[data-page=today] .hero h1 { display:none }
.fold-hero #main[data-page=today] .hero-copy { display:flex; gap:10px 18px; flex-wrap:wrap; align-items:center }
.fold-hero #main[data-page=today] :is(.actions,#hdrMeta) { margin:0 }
.fold-hero #main[data-page=today] .hero.custom-hero { background:var(--accent-soft) }
#main #loading:not([hidden]) { display:grid; padding:20px 0 0; justify-content:stretch; gap:18px }
.loading-copy { display:flex; align-items:center; justify-content:center; gap:10px }
.skeleton { display:grid; gap:var(--gap); grid-template-columns:repeat(4,1fr) }
.skeleton i { height:130px; border-radius:var(--round); background:linear-gradient(100deg,var(--border),var(--surface),var(--border)); background-size:250% }
@media(prefers-reduced-motion:no-preference) { .skeleton i { animation:workspace-load 1.5s linear infinite } }
@keyframes workspace-load { to { background-position: -250% 0 } }
#schoolStatus,#syncReport { display:flex; align-items:center; flex-wrap:wrap; gap:8px 16px; background:var(--surface); padding:10px 16px;
  border:1px solid var(--border); border-radius:15px; margin-bottom:12px; font-size:14px }
.sync-warn { color:var(--warn) }
.sync-ok { color:var(--ok) }
#schoolStatus .quiet,#syncReport .quiet { margin-left:auto }
#schoolStatus { background:var(--sun); color:var(--warn); font-size:14px }
#schoolStatus a { color:var(--accent); font-weight:700 }
#schoolStatus strong { color:inherit }
#kpiStrip .tile .kpi-sub { overflow:visible; white-space:normal; max-width:100%; overflow-wrap:anywhere; line-height:1.5 }
#kpiStrip .mini-trend { width:19%; bottom:auto; top:10px; right:6%; max-width:65px }
#kpiStrip .tile-art { top:26%; width:25%; max-width:70px }
.tile-stamp { color:var(--muted); font-size:11px; font-variant-numeric:tabular-nums; line-height:1.5 }
.tile-stamp.failed { color:var(--danger); font-weight:600 }
#kpiStrip .tile:not(.compact) { padding-block:14px }
#kpiStrip .kpi-val { margin:3px 0 7px }
#kpiStrip .tile:not(.compact) .kpi-label { margin-right:20% }
#nowStrip > div:first-child { flex:1.18 }
#nowStrip small { display:block; line-height:1.65 }
#nowStrip b { line-height:1.55 }
#examFocus:not([hidden]) { padding:13px 20px; border-radius:17px; margin-bottom:var(--gap) }
:root[data-density=compact] { --gap:10px; --round:15px }
[data-density=compact] .card:not(.week-card),[data-density=compact] #nowStrip { padding:13px 15px }
[data-density=compact] :is(.exam,.klass,.row) { padding-block:9px }
[data-density=compact] #kpiStrip .tile { min-height:0; padding:12px 14px }
[data-density=compact] #view-today .desk-bar { margin-block:8px }
@media(max-width:720px) {
  .fold-hero #main[data-page=today] .hero { padding:12px }
  .fold-hero #main[data-page=today] #hdrMeta { max-width:calc(100% - 75px) }
  #compactHero { top:10px; right:9px }
  #examFocus:not([hidden]) { padding:14px; gap:8px }
  .skeleton { grid-template-columns:repeat(2,1fr) }
  .tile-stamp { font-size:10.5px }
  #kpiStrip .tile-art { width:23%; top:38% }
  #kpiStrip .tile:not(.compact) .kpi-label { margin:0 }
  #kpiStrip .kpi-sub { font-size:12px }
}
#ttContainer { position:relative }
#periodLine { position:absolute; pointer-events:none; height:2px; background:var(--danger); z-index:1 }
#periodLine:before { content:""; position:absolute; left:0; top:-3px; width:8px; height:8px; border-radius:50%; background:inherit }
.tt-block.live-class:after { display:none }
#ttContainer .slot-day .desk-btn { display:grid; gap:4px; padding:12px 15px; line-height:1.55; min-width:0; border-radius:13px }
#ttContainer .slot-day .desk-btn small { color:var(--sub); font-size:12px; font-variant-numeric:tabular-nums }
#ttContainer .slot-day .desk-btn strong { color:var(--text); font-size:16px }
#ttContainer .slot-day .desk-btn span { color:var(--sub); font-size:13px; font-weight:500 }
#ttContainer .day-plan { padding:6px 0 0 }
#ttContainer .located { outline:3px solid var(--accent); outline-offset:-3px; box-shadow:inset 0 0 0 6px var(--surface) }
.lesson-tip { position:fixed; z-index:50; background:var(--surface); border:1px solid var(--border); border-radius:14px;
  box-shadow:0 8px 30px #243a6326; font-size:13px; line-height:1.55; max-width:min(320px,92vw);
  display:grid; gap:3px; padding:12px 16px; color:var(--sub); pointer-events:none; overflow-wrap:anywhere }
.lesson-tip strong { color:var(--text); font-size:15px }
html.week-only { overflow:hidden }
.week-only .week-card { position:fixed; inset:0; z-index:35; padding:14px; border-radius:0; overflow:auto }
.week-only #ttContainer { --tt-bottom:18px }
.week-only .view.active { animation:none }
.week-only #main[data-page=schedule] .week-card .tt-table { height:max(320px,100dvh - var(--tt-top,130px) - 18px) }
:where(.exam-calendar) td[data-density] { box-shadow:inset 0 3px var(--accent) }
.exam-calendar td[data-density="2"] { box-shadow:inset 0 4px var(--warn); background:var(--sun) }
.exam-calendar td[data-density="3"] { box-shadow:inset 0 5px var(--danger); background:var(--danger-soft) }
.exam-calendar progress { display:block; width:100%; max-width:100%; height:7px; accent-color:var(--ok); margin-block:5px }
.review-count { color:var(--sub); font-size:12px }
@media(max-width:720px){ .review-count { display:none } }
@media(min-width:760px) and (max-width:1050px) {
  .tt-table { min-width:700px; grid-template-columns:64px repeat(7,minmax(0,1fr)) }
  .tt-table .tt-cell[rowspan] { grid-auto-columns:minmax(76px,1fr) }
  .tt-table .tt-name { font-size:12px }
  .tt-table .tt-meta { font-size:11px }
}
@media(prefers-reduced-motion:reduce){.view.active,.hero-copy { animation:none!important }}
#dayGuide:not(:empty) { display:grid; gap:6px; line-height:1.6; margin:10px 0; padding:14px 16px;
  border-radius:14px; background:var(--surface-alt); color:var(--sub); font-size:13px }
#dayGuide strong { font-size:14px; color:var(--text) }
#dayGuide .desk-btn { color:var(--accent-text); background:var(--surface); font-size:13px; padding:7px 10px }
#dayGuide .desk-flex { margin-top:3px }
#campusFeed { margin-bottom:var(--gap) }
#campusFeed > .desk-flex { align-items:center; gap:10px }
#campusFeed h2 { margin-right:auto }
#campusFeed input,#campusFeed select { padding:8px 12px; border-radius:11px; border:1px solid var(--border);
  font:inherit; font-size:14px; background:var(--surface-alt); color:var(--text); min-width:0; max-width:100% }
#campusFeed > p { font-size:13px; margin:10px 0 14px }
.feed-columns { display:grid; grid-template-columns:minmax(320px,38%) minmax(0,1fr); border-radius:16px;
  border:1px solid var(--border); overflow:hidden; min-height:300px }
.feed-left { min-width:0; background:var(--surface-alt) }
.feed-left > .desk-flex { padding:8px; justify-content:center }
.feed-left > .desk-flex .desk-btn { background:var(--surface) }
.feed-row { display:flex; align-items:center; gap:8px; border-bottom:1px solid var(--border); padding:0 10px 0 0 }
.feed-row:has([aria-current]),.feed-row:hover { background:var(--accent-soft); box-shadow:inset 3px 0 var(--accent) }
#campusFeed .feed-open { display:grid; justify-content:stretch; min-width:0; width:100%; gap:5px;
  padding:13px 8px 13px 16px; text-align:left; font-size:14px; white-space:normal; line-height:1.5;
  background:transparent; color:var(--text); border:0; overflow-wrap:anywhere }
.feed-open small { color:var(--muted); font-size:12px; font-weight:normal }
.feed-flag { color:var(--warn); background:var(--sun); font-size:12px; padding:3px 6px; border-radius:6px; margin-right:6px }
.feed-open .notice-dot { display:inline-block; margin-right:6px }
#campusFeed .feed-later { flex-shrink:0; font-size:12px; padding:8px; color:var(--accent-text); background:var(--surface) }
.feed-list > p { padding:20px }
.feed-pane { min-width:0; display:grid; align-items:stretch }
.feed-empty { display:grid; padding:26px; justify-items:center; align-content:center; gap:9px; text-align:center }
.feed-empty .ic { color:var(--accent); width:34px; height:34px }
.feed-empty .desk-help { font-size:13px; max-width:26em }
#campusFeed #feedReader #noticeDialog[open] { display:flex; position:static; margin:0; inset:auto; max-width:100%; width:100%;
  min-width:0; min-height:300px; max-height:min(590px,74vh); height:100%; border:0; box-shadow:none; border-radius:0 }
#feedReader #readerList { display:none!important }
#feedReader #noticeArticle { padding:18px 24px; overflow:auto; min-height:0 }
#feedReader #noticeTitle { font-size:19px; line-height:1.55 }
.journal .desk-line { align-items:start; padding-left:18px; border-left:3px solid var(--accent-soft) }
.journal h3 { margin:15px 0 8px }
.journal small { line-height:1.7; overflow-wrap:anywhere }
@media(max-width:919px) {
  .feed-columns { display:block; min-height:0 }
  .feed-pane { display:none }
  #campusFeed input { flex-basis:100%; order:1 }
  #campusFeed > .desk-flex { gap:6px }
  #campusFeed .feed-open { padding:11px 0 11px 10px }
  #campusFeed .feed-later { padding:8px 5px; min-height:40px }
}
.degree-info h3 { margin-block:18px 9px }
.degree-info progress { flex:0 1 260px; max-width:100%; height:11px; accent-color:var(--accent) }
.degree-info input[type=number] { max-width:96px }
.degree-info input[type=text] { width:min(340px,100%) }
.degree-row { padding:8px 12px; border-radius:14px; margin-bottom:10px; background:var(--surface-alt) }
.degree-row .desk-line { border:0; flex-wrap:wrap }
.degree-row .tag { white-space:normal; overflow-wrap:anywhere; max-width:100% }
.degree-row summary { color:var(--accent-text); font-size:13px; cursor:pointer; padding:6px 0 }
.query-tray:not(:empty) { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:8px; z-index:60;
  bottom:calc(25px + env(safe-area-inset-bottom)); left:50%; transform:translateX(-50%); position:fixed; padding:9px;
  background:var(--surface); border:1px solid var(--border); box-shadow:0 8px 30px #243a6326; border-radius:16px; width:max-content; max-width:90vw }
#campusDesk > .query-tray { position:absolute; bottom:12px }
.query-tray .desk-btn { color:var(--danger); background:var(--danger-soft); min-height:36px }
@media(max-width:860px) { body > .query-tray:not(:empty) { bottom:calc(84px + env(safe-area-inset-bottom)) } }

#assistantCredit { width:min(420px,calc(100vw - 32px)); padding:24px; border:1px solid var(--border);
  border-radius:22px; background:var(--surface); color:var(--text); box-shadow:0 16px 60px #21245d35 }
#assistantCredit::backdrop { background:rgba(22,27,56,.38) }
#assistantCredit h2 { font-size:19px; margin:0; line-height:1.4 }
#assistantCredit p { font-size:14px; line-height:1.75; margin:12px 0 20px; color:var(--muted) }
#assistantCredit .desk-flex { justify-content:flex-end; gap:8px }
#assistantCredit .desk-btn { font-size:14px; padding:9px 13px }
#assistantCredit a.desk-btn { text-decoration:none; font-weight:650; text-align:center }
@media(max-width:440px) {
  #assistantCredit .desk-flex { display:grid; grid-template-columns:1fr 1fr; margin-bottom:0 }
  #assistantCredit .desk-btn { padding-inline:6px }
  #assistantCredit a.desk-btn { grid-column:1/-1 }
}
.campus-helper { position:fixed; z-index:24; right:20px; bottom:22px; width:max-content; height:max-content;
  color:var(--text); font-size:14px; max-width:calc(100vw - 18px) }
.campus-helper [hidden],.helper-bubble[hidden] { display:none!important }
.campus-helper .helper-bubble { display:flex; align-items:center; gap:8px; padding:12px 17px;
  border-radius:24px; background:var(--action); color:white; box-shadow:0 5px 18px #4234a138; cursor:grab }
.campus-helper .helper-bubble:active,.helper-title:active { cursor:grabbing }
.helper-bubble,.helper-title { touch-action:none; user-select:none }
.helper-body { display:flex; flex-direction:column; width:min(370px,calc(100vw - 22px)); gap:10px;
  height:min(540px,calc(100dvh - 48px)); padding:15px; background:var(--surface);
  border:1px solid var(--border); border-radius:22px; overflow:auto; box-shadow:0 12px 46px #21245d2e }
.helper-line,.helper-title { display:flex; align-items:center; gap:6px; min-width:0 }
.helper-title { cursor:grab; flex:1; align-self:stretch; flex-wrap:wrap }
.helper-title strong { font-size:16px }
.helper-mode { color:var(--ok); background:var(--mint); font-size:12px; padding:3px 7px; border-radius:10px }
.helper-config { background:var(--sky); padding:12px; border-radius:14px; display:grid; gap:9px }
.helper-config a { color:var(--accent-text) }
.helper-config label {display:flex;align-items:center;gap:7px;font-size:13px}
.helper-references summary {color:var(--accent-text);margin-top:8px;cursor:pointer}
.helper-body > .desk-flex {margin:0}
.helper-body > .desk-flex select {flex:1;min-width:0;font-size:13px}
.helper-config .desk-flex { margin:0 }
.helper-config .desk-btn:not(.primary) { background:var(--surface) }
.helper-balance { padding:9px 12px; border-radius:10px; background:var(--surface);
  color:var(--sub); font-size:13px; line-height:1.65; font-variant-numeric:tabular-nums; overflow-wrap:anywhere }
.helper-balance:empty { display:none }
.helper-currency strong { display:block; color:var(--accent-text); font-size:15px }
.helper-currency + .helper-currency { border-top:1px solid var(--border); margin-top:6px; padding-top:6px }
.helper-body :is(input[type=password],textarea,select) { border:1px solid var(--border); border-radius:12px;
  color:var(--text); font:inherit; background:var(--surface); padding:9px; min-width:0 }
.helper-body input[type=password],.helper-body textarea { width:100% }
.helper-body textarea { resize:none; flex:1; background:var(--surface-alt) }
.helper-body .desk-btn { font-size:13px; min-height:32px; padding:6px 9px }
.helper-body .desk-flex { gap:5px }
.helper-messages { flex:1; min-height:102px; overflow:auto; overscroll-behavior:contain; scrollbar-width:thin }
.helper-messages > div { border-radius:14px; max-width:92%; padding:10px 13px; margin:0 0 10px; line-height:1.65;
  white-space:pre-wrap; overflow-wrap:anywhere; background:var(--surface-alt) }
.helper-messages .helper-me { margin-left:auto; background:var(--accent-soft) }
.helper-messages small { color:var(--accent-text); font-weight:650 }
@media(max-width:860px){
  .helper-body {height:min(520px,calc(100dvh - 114px))}
  .campus-helper .helper-bubble { font-size:13px; padding:10px 12px }
}
@media(min-width:1240px){
  html:is([data-side=auto],[data-side=full],[data-side=icons]) body { padding-left:var(--rail,74px) }
  html[data-side=full] { --rail:180px }
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav {
    position:fixed; left:0; top:0; bottom:0; width:var(--rail,74px); display:flex; flex-direction:column;
    height:100dvh; padding:20px 10px; background:var(--surface); border-right:1px solid var(--border);
    justify-content:flex-start; align-items:stretch; overflow:auto; gap:6px; transition:width .18s ease }
  html[data-side=auto] #mainNav:is(:hover,:focus-within){width:180px;box-shadow:var(--shadow)}
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav button {
    display:flex; flex:0 0 46px; align-items:center; justify-content:start; border-radius:14px;
    padding-inline:16px; gap:12px; overflow:hidden; white-space:nowrap; color:var(--sub) }
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav button.active { background:var(--accent-soft); color:var(--accent-text) }
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav .ic { min-width:20px;display:block }
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav button span {display:inline}
  html:is([data-side=auto],[data-side=full],[data-side=icons]) #mainNav :is(b,.nav-ink),html[data-side=icons] #mainNav button span,
  html[data-side=auto] #mainNav:not(:hover,:focus-within) button span { display:none }
  .grid-2.custom-deck.desk-three { grid-template-columns:repeat(3,minmax(0,1fr)) }
  .desk-three article:last-of-type.span-two { grid-column:1/-1 }
}
#ttContainer.free-time .tt-cell:empty { background:var(--mint);box-shadow:inset 0 0 0 2px var(--surface) }
.campus-menu { position:fixed; z-index:31; width:186px; display:grid; gap:5px; border:1px solid var(--border);
  background:var(--surface); box-shadow:0 12px 36px #27265226; padding:8px; border-radius:14px }
.exam-track { border-left:2px solid var(--border); margin:16px 0 12px 12px; padding-left:20px }
.exam-track .desk-line {position:relative}
.exam-track .desk-line::before {content:''; position:absolute; width:10px;height:10px;border-radius:50%;
  background:var(--accent); border:3px solid var(--surface); left:-29px}
.review-ring { --done:0%; display:grid; place-items:center; border-radius:50%; min-width:54px; height:54px;
  font-size:12px; font-weight:700; color:var(--ok);
  background:radial-gradient(circle,var(--surface) 55%,transparent 57%),conic-gradient(var(--ok) var(--done),var(--mint) 0) }
.feed-list .feed-row {display:grid;gap:0;padding:4px 10px 9px}
.feed-list .feed-organize {padding:4px 8px;gap:5px}
.feed-list .feed-row .feed-open {padding:6px 8px}
.feed-list > .feed-organize {padding-block:10px}
#campusFeed .feed-organize input[type=checkbox] {width:16px;height:16px;padding:0}
.desk-sensitive :is(select,input[type=number]) {max-width:100%; min-width:0}
.desk-sensitive .desk-flex label {min-width:0}
.feed-organize {display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.feed-organize .desk-btn {padding:4px 8px;font-size:12px;min-height:30px}
@media(prefers-reduced-motion:no-preference){
  .helper-body,.helper-messages>div,.view.active,.exam-track,.desk-box[open]>:not(summary) {animation:campus-enter .18s ease-out}
  @keyframes campus-enter {from{opacity:.35;translate:0 4px}to{opacity:1;translate:0 0}}
  .desk-btn,.tile {transition:background .16s,color .16s,transform .16s}
  @media(hover:hover){.desk-btn:hover,.tile:hover {transform:translateY(-2px)}}
  .desk-btn:active {transform:scale(.98)}
}
@media print {.campus-helper,.campus-menu {display:none!important}}
html.private .helper-messages {visibility:hidden}
.sync-steps {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));gap:8px;margin-block:14px}
.sync-steps>div {background:var(--sky);padding:12px 15px;border-radius:16px;display:grid;gap:4px;overflow-wrap:anywhere}
.sync-steps>div:nth-child(1) {background:var(--mint)}
.sync-steps>div:nth-child(2) {background:var(--accent-soft)}
.sync-steps>div:nth-child(4) {background:var(--gold-soft,var(--surface-alt))}
.sync-steps small,.linked-readout small {color:var(--sub)}
.sync-steps strong {font-size:14px;color:var(--text);font-variant-numeric:tabular-nums}
.nav-favorites,.transfer-preview {border-top:1px solid var(--border);padding-top:14px;margin-top:16px}
.nav-favorites [aria-pressed=true] {color:var(--accent-text);background:var(--accent-soft);box-shadow:inset 0 0 0 1px currentColor}
.transfer-preview {overflow-x:auto}
.grade-focus {margin-block:14px}
.grade-focus .desk-plot {cursor:pointer;max-width:100%}
.linked-readout .desk-btn {white-space:normal;text-align:left;overflow-wrap:anywhere}
html[data-theme=dark] :is(.grade-focus,.transfer-preview,.sync-steps>div){border:1px solid var(--border)}
@media (max-width:560px){
  .sync-steps{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sync-steps>div{padding:10px}
  .grade-focus select,.transfer-preview select{max-width:100%}
  .transfer-preview .desk-table{min-width:0;font-size:12px}
  .transfer-preview .desk-table :is(th,td){padding:8px 4px;white-space:normal}
}
@media (prefers-reduced-motion:no-preference){
  .linked-readout>*,.sync-steps>div,.transfer-preview{animation:campus-enter .18s ease-out}
}
`;
