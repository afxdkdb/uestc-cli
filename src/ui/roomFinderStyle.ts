export const roomFinderStyle = String.raw`
#deskContent:has(.room-finder) {container:finder / inline-size;scrollbar-width:thin}
#campusDesk #deskContent:has(.room-finder) {padding:20px 24px 26px}
.room-finder {display:grid;grid-template-columns:minmax(0,1fr);gap:15px;font-size:14px;font-variant-numeric:tabular-nums}
.room-finder :where(.rf-heading,.rf-actions,.rf-time,.rf-top,.rf-fields,.rf-bar,.rf-filter,.rf-keyword,.rf-tabs,.rf-results,
  .rf-card-head,.rf-card-actions,.rf-source,.rf-foot,.rf-holds,.rf-hints,.desk-btn,.rf-card summary) {
  display:flex;align-items:center;gap:8px;min-width:0
}
.room-finder :is(.rf-hints:empty,.rf-output:empty) {display:none}
.room-finder :is(.rf-heading,.rf-bar,.rf-foot,.rf-top,.rf-card-actions) {justify-content:space-between}
.room-finder :is(.rf-hints,.rf-holds,.rf-results,.rf-bar,.rf-foot,.rf-heading) {flex-wrap:wrap}
.room-finder .ic {width:17px;height:17px;flex:none}
.room-finder .desk-btn {justify-content:center;min-height:36px;padding:7px 12px;font-size:13px;gap:6px;transition:background .18s,color .18s,transform .24s var(--ease-spring),box-shadow .18s}
#deskContent .rf-heading h2 {font-size:22px;margin:0;line-height:1.4}
#deskContent .room-finder :is(input,select) {height:38px;padding-block:5px;min-width:0;font-size:13px}
#deskContent .rf-actions select {background:var(--surface-alt);border-color:transparent;height:36px}
.rf-actions .rf-recommend,.rf-card .rf-add,.rf-hints button[aria-pressed=true] {color:var(--accent-text);background:var(--accent-soft)}
.rf-panel {padding:16px 18px 17px;display:grid;gap:13px;border-radius:20px;background:var(--accent-soft);
  background:linear-gradient(115deg,color-mix(in srgb,var(--accent-soft) 81%,var(--surface)),color-mix(in srgb,var(--sky) 76%,var(--surface)));
  border:1px solid color-mix(in srgb,var(--accent) 14%,var(--surface))}
.rf-time {gap:12px}
.rf-time strong {font-size:24px;line-height:1.2;letter-spacing:-.03em}
.rf-when {color:var(--accent-text);font-size:13px;font-weight:650}
.rf-top .rf-now {background:transparent;color:var(--accent-text);padding:4px;min-height:32px}
.rf-top .rf-now:hover,.rf-card .rf-hold:hover {box-shadow:none;color:var(--text)}
.room-finder .rf-periods {display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px}
.rf-periods .desk-btn {flex-direction:column;gap:2px;background:var(--surface);padding:7px 0;border-radius:11px;min-width:0;min-height:50px}
.rf-periods .desk-btn:nth-child(4n+5) {margin-left:4px}
.rf-periods b {font-size:15px}
.rf-periods small {font-size:11px;font-weight:500}
.room-finder .rf-periods .desk-btn[aria-pressed=true],.room-finder .rf-search {
  background:var(--action);color:white;box-shadow:0 4px 10px color-mix(in srgb,var(--action) 21%,transparent)
}
.rf-periods .desk-btn:disabled {opacity:.8}
#deskContent .rf-fields :is(input,select) {flex:1 1 0;width:100%;border-color:transparent}
#deskContent .rf-fields input {flex-grow:1.2}
.rf-fields {color:var(--sub)}
.rf-fields .cselect {flex:1 1 0}
.room-finder .cselect-trigger {font-size:13px;gap:4px;padding-inline:10px}
.rf-fields .cselect-trigger {border-color:transparent}
.rf-fields .rf-search {min-height:38px;padding-inline:19px}
.rf-tabs {padding:4px;background:var(--surface-alt);border-radius:14px}
.room-finder .rf-tabs {gap:2px}
.rf-tabs .desk-btn {color:var(--sub);background:transparent;min-height:32px;padding:5px 13px;border-radius:10px}
.rf-tabs .desk-btn[aria-pressed=true] {background:var(--surface);color:var(--accent-text);box-shadow:0 2px 7px #28206015}
.rf-keyword {position:relative;flex:1}
.rf-keyword .ic {position:absolute;left:11px;color:var(--muted);pointer-events:none}
#deskContent .room-finder .rf-keyword input {padding-left:35px;width:100%;flex:1}
.rf-filter {flex:1;max-width:410px}
.rf-message,.rf-foot,.rf-hints .desk-help,.rf-results {color:var(--sub);font-size:12px;line-height:1.65}
.rf-message {overflow-wrap:anywhere;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rf-message:empty {display:none}
.rf-output {display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.rf-message:has(+[aria-busy])::before {content:'';width:13px;height:13px;border-radius:50%;border:2px solid var(--border);border-top-color:var(--accent);animation:rf-spin .8s linear infinite}
@keyframes rf-spin {to {transform:rotate(360deg)}}
#deskContent .rf-results h3 {color:var(--text);margin:0;font-size:16px}
.rf-results .desk-btn {font-size:12px;padding:6px 10px;min-height:31px}
.rf-total {margin-right:auto}
.rf-key {display:inline-flex;align-items:center;gap:5px}
.rf-key::before {content:'';width:9px;height:9px;border-radius:3px;background:var(--action)}
.rf-key.free::before {background:var(--mint);border:1px solid color-mix(in srgb,var(--ok) 36%,var(--mint))}
.rf-key.busy::before {background:var(--surface-alt);border:1px solid var(--border)}
.rf-legend {display:flex;align-items:center;gap:11px}
@container finder (max-width:580px){
  .rf-results:has(button) .rf-legend {width:100%;order:2}
  .rf-legend {gap:6px;font-size:11px}
}
.rf-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}
.rf-card {min-width:0;padding:14px 16px 13px;background:var(--surface);border-radius:18px;border:1px solid var(--border);
  box-shadow:0 3px 12px #24377506;transition:box-shadow .24s,border-color .24s,transform .28s var(--ease-spring);animation:rf-enter .28s ease backwards}
.rf-card:nth-child(2){animation-delay:35ms}
.rf-card:nth-child(3),.rf-card:nth-child(4){animation-delay:65ms}
@keyframes rf-enter {from {transform:translateY(5px);opacity:0}}
@media (hover:hover) {
  .rf-card:hover {transform:translateY(-2px);box-shadow:0 8px 22px #2427700b;border-color:color-mix(in srgb,var(--accent) 40%,var(--border))}
}
.rf-card-head strong {font-size:17px;overflow-wrap:anywhere}
.rf-card-head .desk-room {padding:4px 8px;flex:none;font-size:12px;border-radius:8px}
.rf-card .rf-star {background:transparent;margin-left:auto;height:32px;min-height:32px;min-width:32px;padding:0;flex:none;border-radius:50%}
.rf-card .rf-star .ic {width:19px;height:19px}
.rf-card .rf-star[aria-pressed=true] {color:var(--warn);background:var(--sun)}
.rf-star[aria-pressed=true] .ic {fill:currentColor;animation:rf-pick .36s var(--ease-spring)}
@keyframes rf-pick {from {transform:rotate(-24deg) scale(.66)}}
.rf-detail {color:var(--sub);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.rf-card details {margin:12px 0}
.room-finder .rf-card summary {font-size:12px;color:var(--sub);cursor:pointer;list-style:none;gap:4px;min-height:28px}
.rf-card summary::-webkit-details-marker {display:none}
.rf-card summary::after,.rf-card summary::before {display:none}
.rf-card summary .ic {width:14px;transition:transform .2s}
.rf-card details[open] summary .ic {transform:rotate(180deg)}
.rf-strip {display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;flex:1;margin-right:4px}
.rf-strip span {display:grid;place-items:center;height:26px;font-size:11px;font-weight:600;border-radius:5px;background:var(--mint);color:var(--ok)}
.rf-strip .busy {background:var(--surface-alt);color:var(--muted)}
.rf-strip .chosen {background:var(--action);color:white}
.rf-card .room-track {grid-template-columns:repeat(auto-fit,minmax(min(106px,100%),1fr))}
.rf-card .desk-help,.rf-hints .desk-help {margin:0 0 7px;flex-basis:100%;font-size:12px}
.rf-card-actions {border-top:1px solid var(--border);padding-top:11px}
.rf-card .rf-hold {background:transparent;color:var(--sub);font-weight:500;padding-inline:4px}
.rf-empty {text-align:center;color:var(--sub);border-radius:18px;background:var(--surface-alt);padding:28px 18px}
.rf-empty strong {display:block;color:var(--text);margin-top:10px;font-size:16px}
.rf-empty .desk-btn {margin:10px auto 0;background:var(--surface);color:var(--accent-text)}
.rf-empty > .ic {color:var(--accent-text);width:30px;height:30px}
.rf-holds {color:var(--warn);font-size:13px}
.room-finder .rf-foot {border-top:1px solid var(--border);padding-top:12px;align-items:flex-start}
.rf-advanced summary {cursor:pointer;font-weight:600;color:var(--accent-text)}
.rf-advanced[open] {width:100%}
@container finder (max-width:765px) {
  .rf-grid {grid-template-columns:minmax(0,1fr)}
  .rf-filter {flex-basis:100%;max-width:none}
  .rf-fields {flex-wrap:wrap}
  .rf-time strong {font-size:21px}
  .rf-fields .rf-search {padding-inline:12px}
}
@container finder (max-width:599px) {
  .room-finder {gap:12px}
  .rf-panel {padding:12px;gap:10px;border-radius:16px}
  .room-finder .rf-periods {grid-template-columns:repeat(6,minmax(0,1fr))}
  .rf-periods .desk-btn:nth-child(4n+5) {margin-left:0}
  .rf-periods .desk-btn {min-height:42px;padding:4px 0;gap:1px}
  .rf-periods b {font-size:13px}
  .rf-periods small {font-size:10px}
  .room-finder .rf-time {flex-direction:column;align-items:flex-start;gap:2px}
  .rf-when {font-size:12px}
  .room-finder .rf-fields {display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:6px}
  #deskContent .rf-fields input {grid-column:1/3}
  .rf-fields .rf-search {grid-row:1;grid-column:3}
  .room-finder .rf-actions,.room-finder .rf-tabs {width:100%;justify-content:space-between;gap:4px}
  .rf-actions .desk-btn,.rf-tabs .desk-btn {flex:1;padding-inline:4px;white-space:nowrap}
  .rf-results {gap:5px}
  .rf-results .desk-btn {padding-inline:7px}
  .rf-card {padding:11px 12px}
  .rf-card summary .rf-strip + span {display:none}
  .rf-fields .cselect-trigger {padding-inline:7px;font-size:12px}
  .rf-top .rf-now {font-size:12px}
  .rf-strip {gap:3px}
}
@container finder (max-width:345px) {
  .rf-actions .ic,.rf-top .ic,.rf-search .ic,.rf-tabs .ic {display:none}
  .room-finder .desk-btn {font-size:12px}
  .rf-time strong {font-size:18px}
  .rf-fields select {padding-inline:5px}
  .rf-card-head strong {font-size:15px}
  .rf-fields .cselect-trigger {font-size:11px;padding-inline:5px;gap:2px}
  .rf-fields .cselect-trigger .ic {width:12px}
  .rf-strip {gap:2px}
}
@media (max-width:680px) {
  #campusDesk #deskContent:has(.room-finder) {padding:14px}
}
@media (prefers-reduced-motion:reduce) {
  .room-finder *,.room-finder *::before {animation:none!important;transition:none!important;transform:none!important}
}

.rf-longest{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:15px 18px;border-radius:18px;background:linear-gradient(107deg,var(--accent-soft),var(--surface-alt));color:var(--text)}
.rf-longest strong,.rf-longest small{display:block;margin-block:3px}.rf-longest .desk-help{margin:2px 0}
.rf-longest small,.rf-duration{color:var(--accent-text);font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
`;
