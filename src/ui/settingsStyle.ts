export const settingsStyle = String.raw`
#campusDesk:has(.plus-settings) {height:min(686px,92dvh)}
#deskContent:has(.plus-settings) {container:preferences / inline-size;scrollbar-width:thin;scrollbar-color:var(--border) transparent}
.pref-head,.pref-private,.pref-rail button,.pref-search,.pref-preview>label,.pref-sync small,.pref-schedule>label,
.pref-switch,.pref-switch button,.pref-hours,.pref-history {display:flex;align-items:center}
.pref-head {justify-content:space-between;gap:10px;margin-bottom:20px}
#deskContent .pref-head h2 {margin:0;letter-spacing:-.03em}
.pref-head .pref-private {gap:7px;font-size:13px;border-radius:24px;background:var(--surface);border:1px solid var(--border);min-height:36px}
.pref-private[aria-pressed=true],.pref-head .pref-private:hover {background:var(--mint);color:var(--ok)}
.pref-head .ic,.plus-settings .ic {width:18px;height:18px;flex-shrink:0}
.plus-settings {grid-template-columns:202px minmax(0,1fr);gap:24px;font-size:14px}
.plus-settings .plus-menu {flex-direction:column;padding:0;gap:16px;background:var(--surface);z-index:2}
.pref-search {position:relative;color:var(--muted)}
.pref-search>.ic {position:absolute;left:12px;pointer-events:none}
#deskContent .pref-search input {padding-inline:38px 10px;min-width:0;border-radius:13px;background:var(--surface-alt);border-color:transparent}
#deskContent .pref-search input:focus {background:var(--surface);border-color:var(--accent)}
.plus-settings .desk-flex>label {min-width:0;max-width:100%}
#deskContent .pref-home input[type=file] {width:min(245px,100%)}
@media (max-height:540px) {
  .plus-settings .plus-menu {position:static}
}
.pref-rail {display:grid;gap:5px}
.pref-rail .desk-btn {position:relative;gap:12px;min-height:45px;padding-inline:14px;background:transparent;font-size:14px}
.pref-rail .desk-btn:hover,.pref-rail .desk-btn:focus-visible {transform:none;box-shadow:none;background:var(--surface-alt)}
.pref-rail .desk-btn[aria-pressed=true] {background:var(--accent-soft);color:var(--accent-text);font-weight:700}
.pref-rail .desk-btn[aria-pressed=true]::after {content:"";border-radius:4px;width:4px;height:17px;margin-left:auto;background:var(--accent)}
.plus-settings .plus-group {padding:20px;gap:16px;border-radius:21px;box-shadow:0 5px 18px #27367408}
#deskContent .plus-settings h3 {font-size:16px;margin:0}
.plus-settings :is(.studio-options,.desk-flex,.desk-help) {margin-block:0}
.plus-settings .desk-help {line-height:1.7;font-size:13px}
.plus-settings :is(.studio-options,.desk-box) {display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
.plus-settings .desk-box>.desk-box {padding:0}
.plus-settings .desk-line {flex-wrap:wrap;gap:8px}
.plus-settings .desk-line>div:first-child {min-width:min(105px,100%)}
.plus-settings :is(.desk-btn, .cselect-trigger) {font-size:14px}
.plus-settings .desk-btn:focus-visible,.pref-shades button:focus-visible {outline:2px solid var(--accent);outline-offset:3px}
.pref-appearance {display:grid;grid-template-columns:minmax(0,1fr);gap:22px}
.pref-preview {
  position:relative;isolation:isolate;display:grid;gap:14px;align-content:center;
  min-height:150px;border-radius:17px;padding:20px;overflow:hidden;
  background:linear-gradient(115deg,var(--accent-soft) 10%,var(--sky) 70%,var(--mint))
}
.pref-preview>svg {pointer-events:none;position:absolute;right:0;bottom:0;width:62%;height:auto;z-index:-1}
html[data-theme=dark] .pref-preview>svg {filter:brightness(.72) saturate(.84)}
.pref-preview>label {font-size:14px;gap:10px;color:var(--text);font-weight:650;justify-self:start}
.pref-preview .cselect-trigger {min-height:36px;height:36px;border:0;background:var(--surface);border-radius:10px}
.pref-shades {display:flex;gap:6px;flex-wrap:wrap;max-width:100%;width:max-content;padding:6px;background:var(--surface);border-radius:24px}
.pref-shades [data-shade] {
  display:grid;place-items:center;border-radius:50%;position:relative;flex:none;
  width:32px;height:32px;background:var(--swatch);color:white;box-shadow:inset 0 0 0 1px #19224317
}
[data-shade=purple] {--swatch:#6955dd}
[data-shade=blue] {--swatch:#3c84cb}
[data-shade=green] {--swatch:#229e82}
[data-shade=gold] {--swatch:#ce8722}
[data-shade=pink] {--swatch:#de5e9e}
[data-shade=minimal] {--swatch:#f1f3f8}
[data-shade=navy] {--swatch:#1a3563}
[data-shade=oled] {--swatch:#0b0c11}
.pref-shades .ic {opacity:0;transform:scale(.45);stroke-width:3}
.pref-shades [data-shade=minimal] .ic {color:#334155}
.pref-shades [aria-pressed=true] {box-shadow:inset 0 0 0 2px var(--surface),0 0 0 2px var(--swatch)}
.pref-shades [aria-pressed=true] .ic {opacity:1;transform:none}
.pref-fields,.pref-quick {display:grid;gap:16px 12px;grid-template-columns:repeat(4,minmax(0,1fr))}
.pref-fields>label,.pref-shortcuts {display:grid;gap:8px;color:var(--sub);min-width:0;font-size:13px}
.pref-fields :is(.cselect,.cselect-trigger,select),.pref-schedule .cselect-trigger {width:100%;min-width:0;font-size:14px;color:var(--text)}
.pref-schedule {display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;border-top:1px solid var(--border);padding-top:18px}
.pref-schedule>label {gap:8px;flex-wrap:wrap;font-weight:600}
.pref-schedule>label>.ic {color:var(--accent-text)}
.pref-schedule>label .cselect {min-width:132px;margin-left:6px;font-weight:400}
.pref-hours {gap:12px;flex-wrap:wrap}
.pref-hours label {display:flex;gap:6px;align-items:center;color:var(--sub);font-size:13px}
.pref-switch {padding:4px;background:var(--surface-alt);border-radius:13px}
.pref-switch .desk-btn {background:transparent;gap:6px;transform:none;border-radius:10px;min-height:34px;font-size:13px}
.pref-switch .desk-btn[aria-pressed=true] {color:var(--accent-text);background:var(--surface);box-shadow:0 2px 9px #26347715}
.pref-switch .ic {width:16px;height:16px}
.pref-sync {display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.pref-sync>.desk-flex {justify-content:space-between;gap:12px}
.pref-sync .sync-steps {grid-template-columns:repeat(2,minmax(0,1fr));margin:0;gap:10px}
.pref-sync .sync-steps>div {gap:8px}
.pref-sync .sync-steps small {gap:5px;font-size:13px}
.pref-sync .sync-steps .ic {width:16px;height:16px}
.pref-sync .sync-steps strong {font-size:15px}
.pref-sync :is(.pref-history,.desk-help):empty {display:none}
.pref-history {gap:6px 18px;flex-wrap:wrap;color:var(--sub);font-size:13px;font-variant-numeric:tabular-nums}
.pref-more {font-size:13px;color:var(--sub)}
.pref-more summary {cursor:pointer;color:var(--accent-text);font-weight:600}
.pref-more .desk-help {margin-top:7px}
.pref-shortcuts {gap:12px;color:var(--text);font-size:14px}
.pref-quick {grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.pref-quick>.desk-flex {flex-wrap:nowrap;padding:6px 7px 6px 13px;border:1px solid var(--border);border-radius:14px}
.pref-quick label {flex:1;justify-content:space-between}
.pref-quick .desk-btn {color:var(--accent-text);font-size:12px;padding:6px 9px;min-height:34px}
@container preferences (max-width:820px) {
  .plus-settings {grid-template-columns:168px minmax(0,1fr);gap:16px}
  .plus-settings .plus-group {padding:16px}
  .pref-fields {grid-template-columns:repeat(2,minmax(0,1fr))}
  .pref-quick {grid-template-columns:minmax(0,1fr)}
  .pref-preview>svg {width:71%}
  .pref-preview {min-height:160px;align-content:start}
}
@container preferences (max-width:690px) {
  .plus-settings {grid-template-columns:minmax(0,1fr);gap:14px}
  .plus-settings .plus-menu {position:static;display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
  .pref-rail {grid-template-columns:repeat(3,minmax(0,1fr));background:var(--surface-alt);border-radius:15px;padding:4px;gap:4px}
  .plus-settings .pref-rail .desk-btn {justify-content:center;min-height:37px;padding:6px 2px;white-space:nowrap;gap:5px;font-size:13px}
  .plus-settings .pref-rail .desk-btn[aria-pressed=true] {background:var(--surface);box-shadow:0 2px 6px #24437312}
  .pref-rail .desk-btn[aria-pressed=true]::after {display:none}
  .pref-rail .ic {width:16px;height:16px}
  .pref-head {margin-bottom:14px}
  #deskContent .pref-head h2 {font-size:20px}
  .pref-head .pref-private {gap:5px;padding:6px 9px;font-size:12px}
  .pref-appearance {gap:16px}
  .pref-schedule {padding-top:14px}
  .pref-schedule>label {width:100%}
  .pref-schedule>label .cselect {margin-left:auto}
  .pref-switch,.pref-hours {width:100%;justify-content:space-between}
  .pref-switch .desk-btn {flex:1;justify-content:center}
  .pref-hours label {display:grid;flex:1;min-width:0}
  #deskContent .pref-hours input {width:100%;padding:5px}
  .pref-sync>.desk-flex>label {width:100%;justify-content:space-between}
  .pref-sync .sync-steps>div {padding:12px;border-radius:14px}
  .pref-sync .sync-steps strong {font-size:13px}
  .pref-preview {padding:16px}
}
@container preferences (max-width:450px) {
  .plus-settings .plus-group {padding:12px;gap:12px}
  .pref-preview {min-height:168px;padding:12px;gap:10px}
  .pref-preview>svg {width:80%}
  .pref-shades {width:100%;display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;padding:6px}
  .pref-shades [data-shade] {width:100%;height:auto;aspect-ratio:1}
  .pref-shades .ic {width:15px;height:15px}
  .pref-fields {gap:12px 9px}
  .pref-quick>.desk-flex {gap:7px}
  .pref-quick label {font-size:13px}
}
.plus-settings .pref-reminder-fields,.plus-settings .pref-calendar {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(136px,100%),1fr));align-items:end;gap:12px}
.plus-settings :is(.pref-reminder-fields,.pref-calendar)>label {display:grid;gap:6px;min-width:0;font-size:13px}
#deskContent .plus-settings :is(.pref-reminder-fields,.pref-calendar) :is(input:not([type=checkbox]),.cselect,.cselect-trigger) {width:100%;min-width:0;font-size:14px}
.plus-settings .pref-reminder-switches {display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr))}
.pref-reminder-switches label {justify-content:space-between;padding:12px;border-radius:12px;background:var(--surface)}
.pref-calendar>label:first-child {grid-column:1/-1}
.pref-calendar>.desk-btn {background:var(--surface);color:var(--accent-text)}
.pref-sync .sync-steps>div:nth-child(4) {background:var(--sun)}
@media (max-width:760px) {
  #campusDesk:has(.plus-settings) {height:100dvh}
}
@container preferences (max-width:368px) {
  .plus-settings .pref-rail .desk-btn {font-size:12px;gap:3px}
  .plus-settings .pref-rail .ic {width:14px;height:14px}
  .plus-settings .pref-reminder-fields {grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container preferences (max-width:334px) {
  .plus-settings .pref-rail .ic {display:none}
}
@media (hover:hover) and (pointer:fine) {
  .pref-shades button:hover {transform:translateY(-3px)}
}
@media(prefers-reduced-motion:no-preference) {
  .pref-shades .ic,.pref-shades button,.pref-preview {transition:transform .22s var(--ease-spring,ease-out),box-shadow .22s,opacity .18s}
  .plus-settings .plus-group:nth-child(n) {animation:pref-in .24s ease-out}
  .pref-preview>svg {animation:pref-in .42s ease-out}
  .pref-hours:not([hidden]),.pref-more[open] p {animation:pref-in .18s ease-out}
  .sync-running>div:nth-child(2) .ic {animation:pref-spin 1.4s linear infinite}
}
@keyframes pref-in {from{opacity:0;transform:translateY(5px)}}
@keyframes pref-spin {to{transform:rotate(360deg)}}
`;
