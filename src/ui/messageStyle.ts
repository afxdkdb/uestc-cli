// Message workspace. Share the motion, type and colour tokens of the campus dashboard.
export const messageStyle = String.raw`
#view-inbox .feed-channels {
  display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); width:100%; gap:5px; padding:5px;
  background:color-mix(in srgb,var(--accent-soft) 38%,var(--surface)); border:1px solid var(--border);
  border-radius:18px; box-shadow:var(--shadow);
}
#view-inbox .feed-channels button {
  display:flex; align-items:center; justify-content:center; gap:8px; padding:10px 4px; min-width:0;
  font-size:15px; font-weight:650; line-height:1.45; min-height:46px; color:var(--sub);
  border:0; border-radius:13px; background:transparent; box-shadow:none;
}
#view-inbox .feed-channels button:hover {color:var(--accent-text);background:var(--accent-soft)}
#view-inbox .feed-channels button[aria-pressed=true] {color:var(--accent-text);background:transparent}
#view-inbox .feed-channels .leaf-thumb {
  border-radius:13px; background:var(--accent-soft); box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 14%,transparent);
}
.feed-channels button .ic {width:19px;height:19px}
#view-inbox > .feed-channel {min-width:0; margin-top:16px; scroll-margin-top:calc(var(--bar) + 14px)}
#campusFeed {padding:clamp(14px,1.6vw,22px); --feed-line:color-mix(in srgb,var(--border) 80%,transparent)}
#campusFeed :is(h3,p) {margin:0}
#view-inbox .feed-channel:empty::before {content:'正在加载…';display:block;padding:24px;border-radius:var(--round);color:var(--sub);background:var(--surface)}
#campusFeed .desk-btn {display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:14px;line-height:1.45}
#campusFeed .desk-btn .ic {width:17px;height:17px;flex-shrink:0}
.feed-toolbar {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.feed-search {
  min-width:160px;flex:1;display:flex;align-items:center;gap:9px;color:var(--sub);
  padding:0 14px;background:var(--surface-alt);border:1px solid transparent;border-radius:13px;
  transition:background var(--t-hover),border-color var(--t-hover),box-shadow var(--t-hover);
}
.feed-search .ic {width:18px;height:18px;flex-shrink:0}
#campusFeed .feed-search input {
  width:100%;min-width:0;font:inherit;font-size:14px;color:var(--text);background:none;
  min-height:42px;border:0;box-shadow:none;outline:none;padding:0;
}
.feed-search:focus-within {background:var(--surface);border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
#campusFeed .feed-toolbar :is(.desk-btn,.cselect-trigger) {min-height:44px;border-radius:13px;padding-inline:14px;font-weight:550}
.feed-toolbar .ic {color:var(--accent-text)}
.feed-toolbar .desk-btn[aria-expanded=true] {background:var(--accent-soft);color:var(--accent-text)}
.feed-subscription {margin-top:12px;border-radius:14px;background:var(--surface-alt);padding:14px}
.feed-subscription .desk-flex {margin:0 0 6px}
.feed-subscription input {flex:1;min-width:0;font:inherit;padding:8px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text)}
.feed-shortcuts {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:16px 0 20px}
#campusFeed .feed-quick {
  --wash:var(--sky);--ink:var(--sky-ink);color:var(--ink);background:var(--wash);
  justify-content:flex-start;gap:9px;min-width:0;padding:12px 17px;border-radius:14px;
  border:1px solid transparent;box-shadow:none;font-weight:650;
}
#campusFeed .feed-quick[data-feed-scope=stars] {--wash:var(--sun);--ink:var(--warn)}
#campusFeed .feed-quick[data-feed-scope=later] {--wash:var(--accent-soft);--ink:var(--accent-text)}
#campusFeed .feed-quick[data-feed-scope=archive] {--wash:var(--mint);--ink:var(--ok)}
#campusFeed .feed-quick[aria-pressed=true] {border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor}
#campusFeed .feed-quick .ic {width:20px;height:20px}
.feed-quick b {margin-left:auto;line-height:1.3;font-size:21px;font-variant-numeric:tabular-nums}
.feed-columns {display:grid;grid-template-columns:minmax(355px,44%) minmax(0,1fr);border:1px solid var(--border);
  border-radius:18px;overflow:hidden;background:var(--surface)}
.feed-left,.feed-pane {min-width:0;min-height:0}
.feed-left {display:flex;flex-direction:column;border-right:1px solid var(--border)}
.feed-list {overflow-y:auto;flex:1;scrollbar-width:thin;scrollbar-color:var(--border) transparent;scroll-padding-top:52px}
.feed-organize,.feed-organize label,.feed-pages,.feed-batch,.feed-actions,.feed-meta,.feed-tip,.feed-subtitle {display:flex;align-items:center;gap:8px}
.feed-organize {
  min-height:49px;position:sticky;top:0;z-index:1;background:var(--surface-alt);padding:6px 16px;
  font-size:13px;color:var(--sub);border-bottom:1px solid var(--feed-line);
}
.feed-organize label {cursor:pointer;min-height:32px;gap:12px}
.feed-count {font-variant-numeric:tabular-nums}
.feed-batch {margin-left:auto;gap:5px}
#campusFeed .feed-batch .desk-btn {font-size:12px;min-height:32px;padding:5px 8px;color:var(--accent-text);background:var(--surface)}
#campusFeed input[type=checkbox] {width:16px;height:16px;padding:0;accent-color:var(--action);margin:0;cursor:pointer;flex-shrink:0}
.feed-row {display:grid;position:relative;grid-template-columns:16px minmax(0,1fr);align-items:start;column-gap:12px;
  padding:0 16px;transition:background var(--t-hover),box-shadow var(--t-hover)}
.feed-row + .feed-row {border-top:1px solid var(--feed-line)}
.feed-row .feed-check {align-self:start;position:relative;top:15px}
.feed-row:hover,.feed-row:focus-within {background:var(--surface-alt)}
.feed-row.is-reading,.feed-row:has(.feed-check:checked) {background:var(--accent-soft);box-shadow:inset 3px 0 var(--accent)}
#campusFeed .feed-open,#campusFeed .feed-highlight {
  display:grid;position:relative;min-width:0;width:100%;height:auto;gap:6px;justify-content:stretch;text-align:left;
  color:var(--text);background:transparent;border:0;box-shadow:none;white-space:normal;overflow-wrap:anywhere;
  font-weight:inherit;border-radius:9px;padding:12px 0;transform:none;
}
.feed-meta {gap:6px;flex-wrap:wrap;min-width:0}
.feed-meta small,.feed-open small,.feed-pages small {font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;font-weight:500}
.feed-open > small {padding-right:98px;min-height:19px;line-height:19px}
.feed-badge,.feed-flag {padding:3px 7px;font-size:12px;line-height:1.35;border-radius:7px;font-weight:650;color:var(--accent-text);background:var(--accent-soft)}
.feed-badge.is-notice,.feed-badge.is-mail {background:var(--sky);color:var(--sky-ink)}
.feed-badge.is-student {background:var(--mint);color:var(--ok)}
.feed-badge.is-teacher,.feed-badge.is-change {background:var(--sun);color:var(--warn)}
.feed-flag {color:var(--danger);background:var(--rose)}
.feed-open strong,.feed-highlight strong {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  line-height:1.55;font-size:15px;font-weight:640;overflow-wrap:anywhere}
.feed-open .notice-dot {display:inline-block;vertical-align:middle;margin:0 6px 2px 0}
.feed-actions {position:absolute;right:11px;bottom:6px;gap:1px}
#campusFeed .feed-action {width:31px;height:31px;min-height:0;padding:0;border-radius:9px;color:var(--sub);background:none}
#campusFeed .feed-action:is(:hover,[aria-pressed=true]) {color:var(--accent-text);background:var(--accent-soft)}
#campusFeed .feed-star:is(:hover,[aria-pressed=true]) {color:var(--warn);background:var(--sun)}
.feed-star[aria-pressed=true] .ic {fill:currentColor}
.feed-pages {padding:9px 12px;justify-content:space-between;border-top:1px solid var(--border)}
#campusFeed .feed-pages .desk-btn {font-size:13px;padding:6px 11px;min-height:34px}
.feed-nothing {display:grid;justify-items:center;gap:14px;color:var(--sub);padding:60px 15px;text-align:center}
.feed-nothing .ic {width:32px;height:32px;color:var(--accent)}

/* The right pane is a local digest until a reader is explicitly opened. */
@media(min-width:920px) {
  .feed-columns {height:clamp(568px,69vh,712px)}
}
.feed-pane {display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
.feed-digest {padding:clamp(17px,2vw,30px);display:flex;flex-direction:column;gap:20px;overflow:auto;scrollbar-width:thin}
.feed-summary {
  display:flex;position:relative;align-items:center;isolation:isolate;justify-content:space-between;
  overflow:hidden;flex-shrink:0;padding:17px 25px;border-radius:18px;
  background:linear-gradient(112deg,var(--accent-soft),var(--sky) 56%,var(--mint));color:var(--text)
}
.feed-summary::before,.feed-summary::after {
  content:'';position:absolute;z-index:-1;right:-66px;top:-64px;width:268px;height:268px;
  border:1px dashed color-mix(in srgb,var(--ok) 20%,transparent);border-radius:50%;
}
.feed-summary::after {top:-25px;right:-26px;width:188px;height:188px;background:rgba(255,255,255,.15);border-style:solid}
.feed-summary .tile-art {width:clamp(84px,8vw,106px);height:auto;position:static;flex-shrink:0;filter:drop-shadow(0 9px 12px rgba(19,125,105,.12))}
.feed-caption,.feed-summary p {font-size:13px;font-weight:500;color:var(--sub)}
#campusFeed .feed-summary h3 {font-size:21px;line-height:1.45;margin:3px 0 5px}
.feed-summary h3 b {font-size:31px;line-height:1.1;font-variant-numeric:tabular-nums}
.feed-subtitle {margin-bottom:3px;color:var(--accent-text)}
.feed-subtitle .ic {width:19px;height:19px}
.feed-subtitle h3 {font-size:16px;color:var(--text)}
.feed-highlights {flex:1}
#campusFeed .feed-highlight {grid-template-columns:minmax(0,1fr) 20px;align-items:center;column-gap:14px;padding:13px 0;border-radius:0}
.feed-highlight .feed-meta,.feed-highlight strong {grid-column:1}
.feed-highlight + .feed-highlight {border-top:1px solid var(--feed-line)!important}
.feed-highlight .ic {grid-column:2;grid-row:1/3;color:var(--aux)}
.feed-highlight:is(:hover,:focus-visible) :is(.ic,strong),.feed-row.is-reading strong {color:var(--accent-text)}
.feed-tip {padding-top:12px;border-top:1px solid var(--feed-line);color:var(--muted);font-size:12px;line-height:1.6}
.feed-tip .ic {flex-shrink:0;width:16px;height:16px}
#campusFeed #feedReader #noticeDialog[open] {
  display:flex;position:static;inset:auto;margin:0;width:100%;max-width:100%;min-width:0;
  height:100%;max-height:none;min-height:0;border:0;box-shadow:none;border-radius:0;
}
#feedReader #readerList {display:none!important}
#feedReader #noticeArticle {padding:21px 26px;overflow:auto;min-height:0;scrollbar-width:thin}
#feedReader #noticeTitle {font-size:20px;line-height:1.55;letter-spacing:.01em}
#feedReader .notice-bar {background:var(--surface-alt);padding:7px 17px;min-height:49px}
#feedReader #closeNotice {width:32px;height:32px}
#feedReader #noticeBody {line-height:1.95;letter-spacing:.015em}
#feedReader #noticeActions .desk-btn {font-size:13px}
#feedReader #noticeBody p {margin:0 0 1em}

/* Source-specific controls stay with the original pagers and read receipts. */
#view-inbox .feed-channel .section-head {gap:12px;flex-wrap:wrap}
#campusInbox #mailPanel {background:linear-gradient(108deg,var(--accent-soft),var(--sky));border:none;padding:16px 18px}
#campusInbox #mailPanel .desk-flex {align-items:center}
#campusInbox #mailPanel .desk-btn:not(.primary) {background:var(--surface);color:var(--accent-text)}
#campusInbox #inboxSummaryMeta {padding:0;background:none;color:var(--sub);margin:0}
#campusInbox .broadcast-head {margin:22px 0 10px}
#campusInbox .broadcast-head h3 {margin-right:auto}
#view-inbox .feed-channel :is(.row.inbox-message,.row.notice) {
  padding:15px 10px;gap:12px;min-width:0;transition:background var(--t-hover),border-radius var(--t-hover);
}
#view-inbox .feed-channel button.row:hover {background:var(--surface-alt);border-radius:12px}
#view-inbox .feed-channel .row-title {font-size:15px;line-height:1.65;overflow-wrap:anywhere}
#view-inbox .feed-channel .campus-pager {margin-top:5px}
#allNotices #deskNoticeFilters {margin:12px 0;padding:14px;gap:9px;background:var(--surface-alt);border-radius:15px}
#allNotices #deskNoticeFilters :is(input,.desk-btn) {background:var(--surface)}
#allNotices #deskNoticeFilters .desk-btn:hover {background:var(--accent-soft);color:var(--accent-text)}
#allNotices #deskNoticeFilters .desk-help:empty {display:none}
#view-inbox .feed-channel > .desk-card {margin:0}
#view-inbox .feed-channel .card-head {align-items:center;margin-bottom:18px}
#view-inbox .feed-channel .card-title {font-size:19px;line-height:1.5}
#view-inbox .feed-channel .card-sub {color:var(--sub);font-size:13px}
#view-inbox .feed-channel .btn-ghost {display:inline-flex;white-space:nowrap;background:var(--accent-soft);color:var(--accent-text)}
#view-inbox .feed-channel .desk-body > .desk-list {display:block;counter-reset:posts}
#view-inbox .feed-channel .desk-list > .desk-item {
  position:relative;counter-increment:posts;background:transparent;border:0;border-radius:0;
  padding:15px 12px 15px 58px;min-width:0;margin:0;
}
#view-inbox .feed-channel .desk-list > .desk-item + .desk-item {border-top:1px solid var(--border)}
#view-inbox .feed-channel .desk-item::before {
  content:counter(posts,decimal-leading-zero);display:grid;place-items:center;position:absolute;
  left:7px;top:18px;font-size:13px;font-weight:700;width:35px;aspect-ratio:1;
  color:var(--accent-text);background:var(--accent-soft);border-radius:11px;
}
#feedLectures.feed-channel .desk-item::before {color:var(--sky-ink);background:var(--sky)}
#feedPopular.feed-channel .desk-item::before {color:var(--sub);background:var(--surface-alt)}
#feedPopular.feed-channel .desk-item:nth-child(-n+3)::before {color:var(--warn);background:var(--sun)}
#view-inbox .feed-channel .desk-item-top :is(.desk-item-title,.desk-link-btn) {
  color:var(--text);font-weight:630;font-size:15px;line-height:1.6;overflow-wrap:anywhere;text-align:left;
}
#view-inbox .feed-channel .desk-item-top .desk-link-btn:hover {color:var(--accent-text);text-decoration:underline;text-underline-offset:4px}
#view-inbox .feed-channel .desk-item .muted {font-size:13px;color:var(--muted);margin-top:4px}
#view-inbox .feed-channel .desk-detail-box {border-radius:16px;padding:20px;line-height:1.9;scroll-margin-top:calc(var(--bar) + 16px)}
#view-inbox .feed-channel .desk-detail-box .desk-btn {float:right;margin:0 0 8px 12px;color:var(--accent-text);background:var(--surface)}

.feed-mobile-note,.feed-private {display:none}
html.private #campusFeed,.feed-empty .feed-pane {display:none!important}
html.private .feed-private,.feed-empty .feed-nothing {
  display:grid;justify-items:center;gap:9px;padding:48px 16px;text-align:center;
  background:linear-gradient(105deg,var(--surface),var(--surface-alt));border-radius:18px;color:var(--sub);
}
html.private .feed-private .ic {color:var(--accent-text);width:32px;height:32px}
.feed-empty .feed-columns {display:block;height:auto}
.feed-empty .feed-left {border:0}
.feed-empty .feed-nothing .desk-btn {background:var(--accent-soft);color:var(--accent-text);margin-top:6px}
@media(min-width:920px) {
  .feed-short .feed-columns {height:auto}
  .feed-short .feed-pane {grid-template-rows:auto}
  .feed-short .feed-digest {gap:12px}
}
#view-inbox .feed-channel .desk-detail-p {white-space:pre-wrap;line-height:1.85}

#view-inbox .feed-channel .card-head .btn-ghost {min-height:38px;border-radius:12px;box-shadow:none}
#view-inbox .feed-channel #inboxNoticesList .notice .row-title {min-width:0}
#allNotices #deskNoticeFilters {display:grid;grid-template-columns:minmax(150px,1fr) auto auto auto}
#allNotices #deskNoticeFilters > input[type=search] {width:100%;min-width:0;min-height:40px;padding-inline:13px}
#deskNoticeFilters .feed-advanced,#deskNoticeFilters .feed-notice-tools {
  grid-column:1/-1;display:flex;align-items:center;flex-wrap:wrap;gap:8px;
}
#deskNoticeFilters .feed-advanced input[type=search] {flex:1;min-width:110px}
#deskNoticeFilters > .desk-help {grid-column:1/-1}
#deskNoticeFilters [aria-controls=noticeMore] {display:inline-flex;gap:6px;align-items:center;justify-content:center}
#deskNoticeFilters [aria-controls=noticeMore] .ic {width:16px;height:16px}
#allNotices #deskNoticeFilters [aria-expanded=true] {background:var(--accent-soft);color:var(--accent-text)}
#view-inbox .feed-channel #deskNoticeFilters .feed-notice-tools .desk-btn {font-size:13px;padding:6px 10px;min-height:34px}
#campusFeed .feed-row:hover .feed-check,#campusFeed .feed-organize label:hover input {border-color:var(--accent)}
@supports (appearance:none) {
  #campusFeed input[type=checkbox] {appearance:none;border:1.5px solid var(--aux);border-radius:5px;background:var(--surface);display:grid;place-items:center}
  #campusFeed input[type=checkbox]:is(:checked,:indeterminate) {background:var(--action);border-color:var(--action)}
  #campusFeed input[type=checkbox]::before {content:'';display:block;width:8px;height:4px;border:solid #fff;
    border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg) scale(0)}
  #campusFeed input[type=checkbox]:checked::before {transform:translateY(-1px) rotate(-45deg) scale(1)}
  #campusFeed input[type=checkbox]:indeterminate::before {height:0;border-left:0;transform:none}
}
@media(forced-colors:active) {
  #campusFeed input[type=checkbox] {appearance:auto;display:inline-block}
  #campusFeed input[type=checkbox]::before {display:none}
}
@media(max-width:919px) {
  #campusFeed .feed-mobile-note {display:block;color:var(--sub);font-size:12px;margin:-2px 2px 12px;line-height:1.5}
}
@media(max-width:690px) {
  #allNotices #deskNoticeFilters {grid-template-columns:repeat(2,minmax(0,1fr))}
  #allNotices #deskNoticeFilters > :is(input,[aria-controls=noticeMore]) {grid-column:1/-1}
  #allNotices #deskNoticeFilters > .cselect {width:100%}
  #allNotices #deskNoticeFilters .feed-advanced input[type=search] {flex-basis:100%}
}
@media(prefers-reduced-motion:no-preference) {
  .feed-advanced:not([hidden]) {animation:feed-reveal var(--t-switch) var(--ease-out)}
  #campusFeed input[type=checkbox]::before {transition:transform var(--t-hover) var(--ease-spring)}
}
@media(max-width:980px) {
  #view-inbox .feed-channels button {font-size:14px;gap:6px}
  .feed-toolbar {gap:8px}
  #campusFeed .feed-toolbar :is(.cselect-trigger,.desk-btn) {padding-inline:10px;font-size:13px}
  #campusFeed .feed-quick {padding:11px}
}
@media(max-width:919px) {
  .feed-columns {display:block}
  .feed-pane {display:none}
  .feed-left {border:0}
  .feed-list {overflow:visible}
  .feed-organize {position:static}
  .feed-search {flex-basis:100%}
  .feed-toolbar > :is(.desk-btn,.cselect) {flex:1}
}
@media(max-width:780px) {
  #view-inbox .feed-channels {grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
  #view-inbox .feed-channels button {min-height:42px;padding:8px 1px;font-size:13px}
  .feed-channels button .ic {width:16px;height:16px}
  #view-inbox > .feed-channel {margin-top:12px}
  #campusFeed {padding:12px}
  .feed-shortcuts {gap:6px;margin:12px 0}
  #campusFeed .feed-quick {font-size:13px;gap:6px;padding:10px 8px}
  #campusFeed .feed-quick .ic {width:16px;height:16px}
  .feed-quick b {font-size:17px}
  .feed-actions {right:5px;bottom:3px}
  #campusFeed .feed-action {width:38px;height:38px}
  .feed-open > small {padding-right:115px}
  .feed-row {column-gap:9px;padding:0 11px}
  .feed-organize {padding:6px 10px;gap:6px}
  .feed-organize label {gap:8px}
  #campusFeed input[type=checkbox] {width:18px;height:18px}
  .feed-open strong {font-size:14px;-webkit-line-clamp:3}
  #view-inbox .feed-channel :is(.row.inbox-message,.row.notice) {padding:13px 0;gap:6px}
  #view-inbox .feed-channel .row-title {font-size:14px}
}
@media(max-width:600px) {
  .feed-toolbar {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
  .feed-search {grid-column:1/-1;min-width:0}
  #campusFeed .feed-search input {font-size:16px}
  .feed-shortcuts {grid-template-columns:repeat(2,minmax(0,1fr))}
  #campusFeed .feed-quick {padding:9px 12px;min-height:42px}
  .feed-organize {font-size:12px}
  #campusFeed .feed-batch .desk-btn {padding:5px}
  #campusInbox #mailPanel,#allNotices #deskNoticeFilters {padding:12px}
  #allNotices #deskNoticeFilters input[type=search] {min-width:100%}
  #allNotices #deskNoticeFilters label {min-width:0;max-width:100%}
  #view-inbox .feed-channel .desk-list > .desk-item {padding:12px 0 12px 42px}
  #view-inbox .feed-channel .desk-item::before {left:0;width:30px;top:12px}
}
@media(max-width:380px) {
  #view-inbox .feed-channels .ic,.feed-organize:has(.feed-batch:not([hidden])) .feed-count {display:none}
  #campusFeed .feed-toolbar .desk-btn {padding:7px 3px}
}
@media(prefers-reduced-motion:no-preference) {
  #view-inbox.active > .feed-channel:not([hidden]),.feed-subscription:not([hidden]),.feed-batch:not([hidden]),
  #feedReader #noticeDialog[open],#view-inbox .desk-detail-box {animation:feed-reveal var(--t-switch) var(--ease-out)}
  .feed-summary .tile-art,.feed-highlight .ic,.feed-action .ic,.feed-quick .ic,.feed-channels .ic {
    transition:transform var(--t-switch) var(--ease-spring)
  }
  .feed-summary:hover .tile-art {transform:translateY(-4px) rotate(4deg)}
  .feed-highlight:hover .ic {transform:translateX(3px)}
  .feed-action:hover .ic,.feed-quick:hover .ic,.feed-channels button[aria-pressed=true] .ic {transform:scale(1.12)}
  @media(hover:hover) {
    #campusFeed .feed-quick:hover {transform:translateY(-2px);box-shadow:var(--shadow)}
    #campusFeed .feed-quick:active {transform:scale(.98)}
  }
}
@keyframes feed-reveal {from {opacity:0;transform:translateY(6px)}to {opacity:1;transform:none}}
`;
