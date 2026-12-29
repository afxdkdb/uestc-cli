// Inline, original artwork keeps the assistant available offline in both WebViews.
const assistantBot = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 136">
<defs>
 <linearGradient id="shell" x1=".25" y1=".1" x2=".73" y2="1">
  <stop stop-color="#fff"/><stop offset=".55" stop-color="#f6faff"/><stop offset=".86" stop-color="#d4ddff"/><stop offset="1" stop-color="#b3bdf6"/>
 </linearGradient>
 <linearGradient id="trim" x1=".18" y1=".06" x2=".72" y2="1">
  <stop stop-color="#b9b3ff"/><stop offset=".42" stop-color="#8577ff"/><stop offset="1" stop-color="#4b45be"/>
 </linearGradient>
 <linearGradient id="screen" x1=".15" y1="0" x2=".84" y2="1">
  <stop stop-color="#495191"/><stop offset=".65" stop-color="#222754"/><stop offset="1" stop-color="#37397d"/>
 </linearGradient>
 <linearGradient id="hat" x1=".1" y1=".18" x2=".9" y2=".9">
  <stop stop-color="#a2b5ff"/><stop offset=".48" stop-color="#796af4"/><stop offset="1" stop-color="#5448ce"/>
 </linearGradient>
</defs>
<g stroke-linecap="round" stroke-linejoin="round">
 <path fill="url(#trim)" d="M42 95Q32 95 19 108C11 120 28 121 43 111Z"/>
 <path fill="url(#shell)" d="M44 94C27 91 12 109 19 114C28 120 45 106 44 94Z"/>
 <path fill="url(#shell)" d="M98 94Q108 96 116 82C124 70 135 81 129 93Q122 110 103 112Z"/>
 <path fill="url(#trim)" d="M107 93Q116 96 119 106L110 111 101 97Z"/>
 <path fill="url(#shell)" stroke="#adb8ef" d="M40 93Q28 108 46 122C58 132 83 132 96 120Q109 107 98 91Z"/>
 <path fill="#c1cef8" d="M38 97Q70 122 102 97L92 91H45Z"/>
 <path fill="url(#trim)" d="M33 99Q68 117 104 98L103 90H35Z"/>
 <path fill="#8373ed" d="M69 110Q70 116 77 117Q70 118 69 124Q68 118 61 117Q68 116 69 110"/>
 <g transform="rotate(-6 70 65)">
  <rect x="8" y="50" width="122" height="34" rx="15" fill="url(#trim)"/>
  <rect x="11" y="55" width="116" height="20" rx="9" fill="#8ebcff"/>
  <rect x="17" y="27" width="106" height="76" rx="34" fill="url(#shell)" stroke="#b1bdf0" stroke-width="1.6"/>
  <path d="M29 51Q35 35 53 35H88" stroke="white" stroke-width="5" fill="none"/>
  <rect x="28" y="43" width="83" height="48" rx="23" fill="url(#screen)" stroke="#8995ec" stroke-width="2"/>
  <path d="M39 56Q44 48 56 48H84" fill="none" stroke="#8293e5" stroke-width="2" opacity=".62"/>
  <path d="M51 61V71M87 61V71" stroke="#84edff" stroke-width="7"/>
  <path d="M51 60V63M87 60V63" stroke="#e6fdff" stroke-width="4"/>
  <path d="M63 73Q69 80 75 73" stroke="#c1f8ff" stroke-width="3" fill="none"/>
  <path d="M40 75h5m48 0h5" stroke="#ffaecb" stroke-width="4"/>
  <path d="M41 19V37Q70 26 98 38V18Z" fill="url(#trim)"/>
  <path d="M23 17L69 3L116 17L69 32Z" stroke="#d9dcff" stroke-width="1.2" fill="url(#hat)"/>
  <path d="M24 18L69 32L115 18" fill="none" stroke="#4c44b4" stroke-width="2"/>
  <path d="M69 17L31 23V42" fill="none" stroke="#ffbc50" stroke-width="2.5"/>
  <circle cx="31" cy="40" r="3.5" fill="#ffca66"/><path fill="#ffb647" d="M31 40Q26 44 27 52H35Q36 44 31 40Z"/>
  <ellipse cx="69" cy="17" rx="5" ry="2.7" fill="#ffe29c"/>
 </g>
</g></svg>`);

const assistantSky = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 386 138" fill="none">
 <path d="M-10 88C36 101 67 66 62 58C54 44 35 79 93 81C129 83 227 57 255 74C281 90 304 72 321 46" stroke="#8490f1" opacity=".55" stroke-dasharray="4 6" stroke-width="1.5" stroke-linecap="round"/>
 <path d="M311 38L347 23L331 56L326 43Z" fill="#fff"/>
 <path d="M326 43L347 23L320 41L320 50Z" fill="#7e91f7"/><path d="M320 50L330 47L326 43Z" fill="#5064cb"/>
 <path d="M104 19Q105 30 116 31Q105 32 104 43Q103 32 92 31Q103 30 104 19" fill="#ffbf4e"/>
 <path d="M265 26Q267 34 274 35Q267 36 265 44Q264 36 256 35Q264 34 265 26" fill="#9687f9"/>
 <path d="M280 90Q281 96 287 97Q281 98 280 104Q279 98 273 97Q279 96 280 90" fill="#4fcdaa"/>
 <circle cx="78" cy="43" r="3" fill="#82c4ff"/><circle cx="244" cy="19" r="2.5" fill="#91c3fc"/>
 <circle cx="119" cy="92" r="4" fill="#bcb5fc"/>
</svg>`);

const thinkingArt = assistantBot
  .replace('M51%2061V71M87%2061V71','M46%2067h10M82%2067h10')
  .replace('M51%2060V63M87%2060V63','M46%2066h8M82%2066h8')
  .replace('M63%2073Q69%2080%2075%2073','M65%2076H73');
export const assistantStyle = String.raw`
/* The launcher, conversation and settings share a single movable frame. */
.campus-helper {
  position:fixed; right:20px; bottom:20px; z-index:24;
  width:max-content; height:max-content; max-width:var(--helper-width,calc(100vw - 16px));
  color:var(--text); font-size:14px; line-height:1.5; isolation:isolate;
  --helper-art:url("data:image/svg+xml,${assistantBot}");
  --helper-wash:linear-gradient(122deg,var(--accent-soft),var(--sky) 78%,var(--mint));
  --helper-shadow:0 18px 60px -12px #28357235,0 5px 15px #333b7510;
  --helper-gutter:20px;
}
[data-theme=dark] .campus-helper {--helper-shadow:0 16px 56px #0406157a,0 5px 14px #07081a38}
.campus-helper [hidden] {display:none!important}
.campus-helper button {margin:0;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.campus-helper button:disabled {cursor:default}
.campus-helper .desk-btn:not(:disabled):hover {box-shadow:none;transform:none}
.campus-helper :focus-visible,#assistantCredit :focus-visible {outline:2px solid var(--accent);outline-offset:2px}
.helper-sr {position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.helper-bot {display:block;flex:none;background:var(--helper-art) center/contain no-repeat;pointer-events:none}
.campus-helper .helper-bubble {
  display:grid;place-items:center;position:relative;isolation:isolate;
  width:62px;height:62px;min-height:0;padding:0;border-radius:50%;cursor:grab;
  background:var(--surface);border:2px solid var(--surface);
  box-shadow:0 5px 18px #4547a539,0 1px 4px #42468624;
}
.campus-helper .helper-bubble:before {
  content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;
  background:linear-gradient(150deg,#d7ceff,#a8caff 66%,#85e0d2);
}
.helper-bubble .helper-bot {width:56px;height:56px;margin-top:-4px;filter:drop-shadow(0 3px 2px #29348938)}
.helper-bubble,.helper-title {touch-action:none;user-select:none;-webkit-user-select:none}
.helper-body {
  width:min(410px,var(--helper-width,calc(100vw - 16px)));height:min(614px,var(--helper-height,calc(100vh - 40px)));
  position:relative;isolation:isolate;display:flex;flex-direction:column;
  overflow:hidden;background:var(--surface);border:1px solid var(--border);border-radius:26px;box-shadow:var(--helper-shadow);
}
.helper-body:before {
  content:'';position:absolute;inset:0 0 auto;height:58%;z-index:-1;
  background:linear-gradient(transparent,var(--surface)),var(--helper-wash);pointer-events:none;
}
.helper-top,.helper-title,.helper-mode,.helper-between,.helper-local,.helper-actions,.helper-attribution,
.helper-range,.helper-key a,.helper-notice,.helper-option,.helper-model {display:flex;align-items:center;gap:8px;min-width:0}
.helper-between,.helper-option,.helper-model,.helper-actions {justify-content:space-between}
.helper-top {padding:12px 13px 8px var(--helper-gutter);gap:4px;flex:none}
.helper-title {cursor:grab;flex:1;align-self:stretch;gap:12px;white-space:nowrap}
.helper-title strong {font-size:17px;font-weight:700;letter-spacing:.02em}
.helper-mode {font-size:12px;color:var(--sub);gap:6px}
.helper-mode:before {content:'';width:7px;height:7px;border-radius:50%;background:#1db58d;box-shadow:0 0 0 3px #1db58d18}
.helper-mode.is-cloud:before {background:var(--accent);box-shadow:0 0 0 3px #8574ef1f}
.campus-helper .helper-icon {
  width:36px;height:36px;min-height:0;padding:0;display:grid;place-items:center;flex:none;
  color:var(--sub);border-radius:12px;background:transparent;position:relative;
}
.helper-icon .ic {width:19px;height:19px}
.helper-top .i-left {width:21px;height:21px}
.helper-top .helper-icon:has(.i-left) {margin-left:-10px}
.campus-helper .helper-title:active,.campus-helper.is-dragging .helper-bubble {cursor:grabbing}
.helper-thread,.helper-config {display:flex;flex:1;min-height:0;flex-direction:column}
.helper-starters,.helper-options-scroll,.helper-messages {
  min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--border) transparent;
}
.helper-starters {
  display:flex;flex-direction:column;flex:1;justify-content:space-evenly;justify-content:safe space-evenly;
  gap:16px;padding:0 var(--helper-gutter) 6px;
}
.helper-welcome {text-align:center;flex:none}
.helper-scene {
  position:relative;display:grid;place-items:center;margin:0 calc(-1 * var(--helper-gutter));
  height:122px;background:url("data:image/svg+xml,${assistantSky}") center/100% auto no-repeat;
}
.helper-scene:before {
  content:'';position:absolute;bottom:5px;width:70px;height:9px;border-radius:50%;
  background:radial-gradient(closest-side,#6d73cf48,transparent);
}
.helper-scene .helper-bot {width:112px;height:110px;margin-top:-6px;filter:drop-shadow(0 6px 6px #4444821c)}
.helper-welcome h2 {display:block;text-align:center;font-size:22px;line-height:1.4;letter-spacing:.01em;margin:5px 0}
.helper-welcome h2 span {color:var(--accent-text)}
.helper-welcome p {color:var(--muted);font-size:14px}
.helper-prompts {flex:none}
.helper-prompts .helper-between {margin:0 1px 12px}
.helper-prompts strong {font-size:14px;font-weight:650}
.helper-local {font-size:12px;gap:4px;color:var(--muted)}
.helper-local .ic {height:15px;width:15px;color:var(--ok)}
.helper-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.campus-helper .helper-prompt {
  display:flex;align-items:center;gap:10px;text-align:left;white-space:nowrap;
  padding:10px 11px;border:1px solid var(--border);border-radius:16px;min-height:56px;
  background:var(--surface);font-weight:600;color:var(--text);box-shadow:0 2px 5px #4b4f8905;
}
.helper-prompt>.i-right {margin-left:auto;color:var(--muted);height:14px;width:14px;opacity:.65}
.helper-symbol {display:grid;flex:none;place-items:center;width:34px;height:34px;border-radius:11px}
.helper-symbol .ic {width:19px;height:19px}
.helper-symbol.lilac {background:var(--accent-soft);color:var(--accent-text)}
.helper-symbol.amber {background:var(--sun);color:var(--warn)}
.helper-symbol.blue {background:var(--sky);color:var(--sky-ink)}
.helper-symbol.mint {background:var(--mint);color:var(--ok)}
.helper-symbol.peach {background:var(--danger-soft);color:var(--danger)}
.helper-symbol.sky {background:var(--cyan);color:var(--cyan-ink)}
[data-theme=dark] .helper-symbol.sky {background:var(--cyan);color:var(--cyan-ink)}
/* Conversations give space to long grade lists and keep the composer anchored. */
.helper-thread.in-chat .helper-starters {order:1;display:block;flex:none;min-width:0;padding:4px var(--helper-gutter)}
.in-chat .helper-prompts .helper-between,.in-chat .helper-prompt :is(.helper-symbol,.i-right) {display:none}
.in-chat .helper-grid {grid-template-columns:repeat(3,4fr) 2.5fr 2.5fr 3fr;gap:5px;padding:4px 0}
.campus-helper .in-chat .helper-prompt {
  font-size:12px;font-weight:500;color:var(--sub);border-radius:9px;background:var(--surface-alt);
  justify-content:center;padding:6px 0;min-height:32px;border:0;
}
.in-chat .helper-grid :focus-visible {outline-offset:-2px}
.helper-thread.in-chat .helper-foot {order:2;padding-top:4px}
.helper-messages {
  display:flex;flex-direction:column;gap:17px;flex:1;padding:14px var(--helper-gutter) 18px;
  overflow-wrap:anywhere;line-height:1.72;scroll-padding:12px;
}
.campus-helper .helper-messages:focus-visible {outline-offset:-3px;border-radius:10px}
.helper-messages>div {flex:none}
.helper-copy,.helper-references div {white-space:pre-wrap}
.helper-fact {display:block;color:var(--accent-text);font-weight:650;margin-bottom:2px}
.helper-fact:not(:first-child) {border-top:1px solid var(--border);margin-top:12px;padding-top:10px}
.helper-me {
  max-width:84%;padding:9px 14px;align-self:flex-end;border-radius:18px 18px 4px;
  color:white;background:var(--action);
}
.helper-answer {align-self:stretch}
.helper-attribution {gap:7px;color:var(--muted);margin-bottom:6px}
.helper-attribution small {font-size:12px;font-weight:600}
.helper-attribution .helper-bot {width:27px;height:27px}
.helper-pending .helper-bot {background-image:url("data:image/svg+xml,${thinkingArt}")}
.helper-answer .plus-answer {grid-column:1/-1;white-space:normal}
.helper-answer .plus-answer .desk-btn {margin:3px 3px 3px 0;white-space:normal}
.helper-answer .plus-answer .plus-results {gap:6px}
.helper-answer>.helper-copy {
  background:var(--surface-alt);color:var(--text);border-radius:4px 17px 17px;
  padding:11px 14px;width:fit-content;max-width:100%;font-variant-numeric:tabular-nums;
}
.helper-pending>.helper-copy {color:var(--muted);font-size:13px}
.helper-references {font-size:13px;color:var(--sub);margin-top:7px}
.helper-references summary {color:var(--accent-text);padding:4px 1px;cursor:pointer}
.helper-thread-edit {display:grid;gap:8px;padding:9px;border:1px solid var(--border);border-radius:14px;background:var(--surface-alt)}
.helper-thread-edit input{min-width:0;max-width:100%}
.helper-thread-edit summary{cursor:pointer;overflow-wrap:anywhere}
.helper-source-chips{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0}
.helper-source>p,.helper-references>p{white-space:pre-wrap;overflow-wrap:anywhere;max-height:15em;overflow:auto;scrollbar-width:thin}
.campus-helper .helper-retry,.campus-helper .helper-source-chips button{
  padding:5px 9px;font-size:12px;min-height:30px;color:var(--accent-text);background:var(--accent-soft);border-radius:12px}
.campus-helper .helper-retry{margin-top:8px;background:transparent;color:var(--muted)}
.campus-helper .helper-retry:hover{background:var(--accent-soft);color:var(--accent-text)}
.helper-tools{display:flex;align-items:center;gap:4px;flex:none}
.helper-tools .helper-stop{color:var(--accent-text);background:var(--accent-soft);padding:7px;font-size:12px}
.helper-tools [hidden],.helper-file-list[hidden]{display:none!important}
.helper-file-list{display:flex;gap:5px;overflow-x:auto;padding-bottom:6px}
.helper-file-list button{max-width:148px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;flex:none;font-size:12px}
.chat-token-row{display:flex;align-items:center;gap:10px;font-size:12px}
.chat-token-row meter{flex:1;min-width:0;accent-color:var(--accent)}
.helper-foot {padding:12px var(--helper-gutter) 18px;flex:none}
.helper-compose {
  background:var(--surface);border:1px solid var(--border);border-radius:19px;padding:10px 10px 9px 14px;
  box-shadow:0 4px 18px #343d880a;
}
.helper-compose:focus-within {border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft),0 5px 16px #343d880a}
.campus-helper .helper-compose textarea {
  display:block;font:inherit;line-height:1.55;background:transparent;outline:0;box-shadow:none;
  width:100%;padding:0;margin:2px 0 10px;border:0;resize:none;min-height:25px;max-height:105px;
  color:var(--text);border-radius:0;scrollbar-width:thin;caret-color:var(--accent-text);
}
.helper-compose textarea::placeholder {color:var(--muted);opacity:.85}
.campus-helper .helper-range {
  border:0;border-radius:11px;color:var(--sub);background:var(--surface-alt);
  max-width:calc(100% - 54px);min-height:34px;padding:0 10px;gap:7px;
}
.helper-range .ic {width:16px;height:16px;flex:none;color:var(--accent-text);pointer-events:none}
.helper-range .i-chevron {width:13px;color:inherit}
.helper-range output {font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.campus-helper .helper-range:is([aria-expanded=true],.is-specified,:hover) {
  color:var(--accent-text);background:var(--accent-soft);
}
.helper-range[aria-expanded=true] .i-chevron {transform:rotate(180deg)}
/* Keep the scope picker inside the draggable panel and leave the draft in place. */
.helper-thread.helper-scoping > :is(.helper-starters,.helper-messages) {display:none}
.helper-picker {
  display:flex;flex-direction:column;flex:1;min-height:0;gap:13px;
  padding:6px var(--helper-gutter) 3px;
}
.helper-filter {
  display:flex;align-items:center;gap:9px;padding-left:13px;min-height:43px;
  color:var(--muted);background:var(--surface);border:1px solid var(--border);border-radius:14px;
}
.helper-filter>.ic {height:18px;width:18px;flex:none}
.helper-filter:focus-within {
  border-color:var(--accent);color:var(--accent-text);box-shadow:0 0 0 3px var(--accent-soft);
}
.campus-helper .helper-filter input {
  flex:1;width:0;padding:8px 0;line-height:1.5;font:inherit;color:var(--text);
  background:transparent;border:0;outline:0;box-shadow:none;
}
.helper-filter input::placeholder {color:var(--muted)}
.campus-helper .helper-erase {
  display:grid;place-items:center;padding:0;background:none;color:var(--sub);width:38px;height:38px;
}
.helper-erase .ic {height:16px;width:16px}
.helper-categories {
  display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:4px;
  border-radius:14px;background:var(--surface-alt);border:1px solid var(--border);
}
.campus-helper .helper-categories button {
  min-height:32px;font-size:14px;padding:2px;background:transparent;color:var(--sub);border-radius:10px;
}
.campus-helper .helper-categories [aria-pressed=true] {
  color:var(--accent-text);background:var(--surface);font-weight:650;box-shadow:0 1px 5px #2b32571a;
}
.helper-result-count {font-size:13px;color:var(--muted);margin-left:3px}
.helper-scope-list {
  flex:1;display:flex;flex-direction:column;min-height:0;overflow:auto;overscroll-behavior:contain;
  scrollbar-width:thin;scrollbar-color:var(--border) transparent;margin:-3px;padding:3px;
}
.helper-choices {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.helper-result-count[hidden]+.helper-scope-list .helper-choices {
  flex:1;grid-auto-rows:minmax(52px,1fr);
}
.campus-helper .helper-choice {
  display:flex;position:relative;gap:10px;align-items:center;justify-content:flex-start;
  font-weight:550;padding:8px 10px;min-height:55px;text-align:left;
  border:1px solid var(--border);border-radius:15px;background:var(--surface);color:var(--text);
  box-shadow:0 2px 5px #34366a06;
}
.helper-choice-label {display:grid;gap:1px}
.helper-choice-label small {font-size:12px;color:var(--muted);font-weight:400}
.campus-helper .helper-choice[data-scope=auto] {
  grid-column:1/-1;background:var(--helper-wash);padding:10px 13px;gap:12px;
}
.helper-choice[data-scope=auto] .helper-symbol {
  color:white;background:linear-gradient(145deg,#988bff,#6046d7);
  box-shadow:0 3px 8px #6349d337,inset 0 1px 1px #ffffff66;
}
.campus-helper .helper-choice[aria-pressed=true] {color:var(--accent-text);border-color:var(--accent)}
.campus-helper .helper-choice[aria-pressed=true]:not([data-scope=auto]) {background:var(--accent-soft)}
.helper-tick {
  display:grid;place-items:center;flex:none;margin-left:auto;border-radius:50%;width:18px;height:18px;
  background:var(--action);color:white;
}
.helper-tick:before {
  content:'';width:8px;height:4px;border-left:2px solid;border-bottom:2px solid;transform:translateY(-1px) rotate(-45deg);
}
.helper-no-results {text-align:center;margin:auto;color:var(--muted);font-size:13px;display:grid;gap:6px}
.helper-no-results .ic {width:34px;height:34px;color:var(--accent-text);margin:0 auto 6px}
.helper-no-results strong {color:var(--text);font-size:15px}
.campus-helper .helper-send {
  width:37px;height:37px;border-radius:50%;color:white;background:var(--action);
  box-shadow:0 3px 9px #5145b62b;
}
.helper-send .ic {width:20px;height:20px;stroke-width:2.35}
.campus-helper .helper-send:disabled {opacity:.58}
.helper-config .desk-btn,#assistantCredit .desk-btn {font-size:14px;padding:9px 14px;font-weight:600}
.helper-options-scroll {display:flex;flex-direction:column;gap:14px;flex:1;padding:12px var(--helper-gutter)}
.helper-options,.helper-key {flex:none;border:1px solid var(--border);background:var(--surface);padding:0 15px;border-radius:17px}
.helper-option,.helper-model {min-height:54px;gap:16px;padding:12px 0;font-size:14px}
.helper-model,.helper-model+.helper-option {border-top:1px solid var(--border)}
.helper-option small {display:block;color:var(--muted);font-size:12px;line-height:1.55;margin-top:3px}
.helper-option {cursor:pointer}
.helper-option input {
  appearance:none;-webkit-appearance:none;display:block;flex:none;cursor:pointer;
  width:42px;height:24px;margin:0;background:color-mix(in srgb,var(--aux) 60%,var(--border));border:none;border-radius:16px;padding:3px;
  transition:background-color var(--t-switch) var(--ease-out);
}
.helper-option input:checked {background:var(--action)}
.helper-option input:before {
  display:block;content:'';width:18px;height:18px;border-radius:50%;background:white;box-shadow:0 1px 4px rgba(25,33,59,.24);
  transition:transform var(--t-switch) var(--ease-spring),width var(--t-tap) var(--ease-out);
}
.helper-option input:active:before {width:22px}
.helper-option input:checked:before {transform:translateX(18px)}
.helper-option input:checked:active:before {transform:translateX(14px)}
.helper-config :disabled {opacity:.65;cursor:default}
.helper-key input,.helper-model select {
  border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface-alt);
  color:var(--text);font:inherit;max-width:100%;min-width:0;
}
.helper-model select {font-size:13px;cursor:pointer}
.helper-key {padding-block:13px 10px}
.helper-key label {font-weight:650}
.helper-key a {font-size:13px;color:var(--accent-text);text-decoration:none;gap:4px}
.helper-key .ic {width:14px;height:14px}
.helper-key input {margin:10px 0 6px;display:block;width:100%;padding:10px 12px}
.helper-key .desk-btn {min-height:36px;padding:6px 9px;background:var(--accent-soft);color:var(--accent-text);font-size:13px}
.helper-key .helper-forget {color:var(--danger);background:transparent}
.helper-notice {align-items:flex-start;flex:none;gap:6px;color:var(--muted)}
.helper-notice .ic {width:16px;height:16px;margin-top:2px;color:var(--ok)}
.helper-notice .desk-help {font-size:12px;line-height:1.65;margin:0}
.helper-actions {flex:none;padding:12px var(--helper-gutter) 16px;border-top:1px solid var(--border)}
.helper-actions .primary {min-width:44%}
.helper-balance {font-size:13px;margin-top:9px;background:var(--sky);color:var(--sub);border-radius:11px;padding:10px}
.helper-balance:empty {display:none}
.helper-currency strong {display:block;color:var(--sky-ink);font-size:15px}
.helper-currency+.helper-currency {margin-top:6px;border-top:1px solid var(--border);padding-top:6px}
#assistantCredit {
  width:min(400px,calc(100vw - 28px));padding:24px;border:1px solid var(--border);border-radius:24px;
  background:var(--surface);color:var(--text);box-shadow:0 16px 60px #21245d35;
}
#assistantCredit::backdrop {background:#161b3860;backdrop-filter:blur(4px)}
.helper-credit-icon {display:grid;place-items:center;color:var(--warn);background:var(--sun);width:46px;height:46px;border-radius:16px;margin-bottom:16px}
.helper-credit-icon .ic {width:25px;height:25px}
#assistantCredit h2 {font-size:20px;margin:0;line-height:1.4}
#assistantCredit p {font-size:14px;line-height:1.75;margin:10px 0 20px;color:var(--muted)}
#assistantCredit .desk-flex {display:grid;grid-template-columns:1fr 1.25fr;gap:10px;margin:0}
#assistantCredit .desk-btn {min-height:44px;padding:9px 6px}
#assistantCredit a.desk-btn {grid-column:1/-1;text-decoration:none;text-align:center}
@media(max-width:500px),(pointer:coarse) {
  .campus-helper {--helper-gutter:16px}
  .campus-helper .helper-bubble {width:56px;height:56px}
  .helper-bubble .helper-bot {width:50px;height:50px}
  .helper-body {border-radius:23px}
  .helper-top {padding-top:8px;padding-right:8px;gap:1px}
  .campus-helper .helper-icon {width:44px;height:44px}
  .campus-helper .helper-compose textarea,.helper-key input,.helper-model select {font-size:16px}
  .helper-key .desk-btn,.helper-actions .desk-btn {min-height:44px}
  .helper-foot {padding-bottom:max(12px,env(safe-area-inset-bottom))}
  .helper-range {height:38px}
  .helper-range output {font-size:13px}
  .helper-options,.helper-key {padding-inline:12px}
  .campus-helper .in-chat .helper-prompt {min-height:38px}
  .helper-grid {gap:9px}
  .helper-options-scroll {padding-top:6px}
}
@media(max-width:370px) {
  .in-chat .helper-grid {grid-template-columns:repeat(3,1fr)}
  .campus-helper {--helper-gutter:12px}
  .helper-title {gap:8px}
  .helper-title strong {font-size:16px}
  .helper-top .helper-mode {font-size:11px;gap:4px}
  .campus-helper .helper-prompt {padding:7px;gap:7px;font-size:13px}
  .helper-symbol {width:30px;height:30px}
  .helper-prompt>.i-right {display:none}
  .helper-model {gap:6px}
  .helper-welcome h2 {font-size:20px}
}
@media(max-width:500px),(pointer:coarse) {
  .campus-helper .helper-filter input {font-size:16px}
  .campus-helper .helper-categories button {min-height:38px}
  .campus-helper .helper-choice {padding-inline:8px;gap:7px}
}
@media(max-width:390px) {
  .campus-helper .helper-choice {font-size:13px;gap:6px}
  .helper-choice .helper-symbol {width:29px;height:29px;border-radius:9px}
  .helper-choice .helper-tick {width:16px;height:16px}
  .helper-picker .helper-choices {gap:8px}
}
@media(max-width:355px) {
  .helper-choice:not([data-scope=auto]) .helper-tick {position:absolute;right:4px;top:4px;width:14px;height:14px}
  .helper-filter input::placeholder {font-size:13px}
}
.helper-short .helper-picker {gap:9px;padding-top:3px}
.helper-short .helper-choices {gap:7px}
.helper-short .helper-result-count[hidden]+.helper-scope-list .helper-choices {grid-auto-rows:minmax(46px,1fr)}
.helper-short .helper-choice {min-height:46px;padding-block:5px}
.helper-picker .helper-scope-list .helper-choices.is-dense {
  grid-auto-rows:minmax(46px,1fr);gap:7px;
}
.helper-picker .is-dense .helper-choice {padding-block:3px;min-height:46px}
.helper-short .is-dense [data-scope=auto] small {display:none}
.helper-choices .helper-choice:only-child {grid-column:1/-1}
.helper-tiny .helper-scoping .helper-foot {display:none}
.helper-tiny .helper-choice[data-scope=auto] small {display:none}
@media(hover:hover) {
  .campus-helper .helper-choice:hover {border-color:var(--accent);color:var(--accent-text)}
  .campus-helper .helper-categories button:hover,.campus-helper .helper-erase:hover {color:var(--accent-text)}
}
@media(prefers-reduced-motion:no-preference) {
  .helper-picker {animation:helper-arrive .19s ease-out}
  .helper-choice {animation:scope-in .18s ease-out backwards}
  .helper-choice:nth-child(n+2) {animation-delay:.025s}
  .helper-choice:nth-child(n+4) {animation-delay:.05s}
  .helper-choice:nth-child(n+6) {animation-delay:.075s}
  .helper-choice .helper-symbol,.helper-range .i-chevron {transition:transform .2s}
  .helper-choice:hover .helper-symbol {transform:translateY(-1px) rotate(-5deg)}
  @keyframes scope-in {from{opacity:0;transform:translateY(4px)}}
}
.helper-short .helper-scene {height:82px;background-size:76% auto}
.helper-short .helper-scene .helper-bot {width:78px;height:78px}
.helper-short .helper-welcome h2 {font-size:18px;margin:0}
.helper-short .helper-welcome p,.helper-tiny .helper-welcome {display:none}
.helper-short .helper-top {padding-block:4px}
.helper-short .helper-starters {gap:10px}
.helper-short .helper-grid {gap:6px}
.helper-short .helper-prompts .helper-between {margin-bottom:7px}
.helper-short .helper-prompt {padding-block:5px;min-height:44px}
.helper-short .helper-foot {padding-block:6px 9px}
.helper-short .helper-compose textarea {max-height:62px;margin-bottom:3px}
.helper-tiny .helper-top {padding-block:0}
.helper-tiny .helper-compose {display:flex;align-items:center;gap:6px;padding:5px 6px 5px 12px}
.helper-tiny .helper-compose textarea {margin:0;min-width:0;flex:1}
.helper-tiny .helper-range {max-width:38px;padding:0 10px}
.helper-tiny .helper-range :is(output,.i-chevron),.helper-tiny .in-chat .helper-starters {display:none}
.helper-tiny .helper-actions {padding-block:5px}
@media (prefers-reduced-motion:no-preference) {
  .helper-body {animation:helper-open .24s cubic-bezier(.2,.8,.25,1)}
  .helper-config,.helper-messages>div {animation:helper-arrive .22s ease-out}
  .helper-scene .helper-bot {animation:helper-float 3.4s ease-in-out 1}
  .helper-option input,.helper-option input:before,.helper-compose,.helper-bubble .helper-bot,
  .campus-helper .desk-btn,.helper-prompt>.i-right {transition:transform .2s,background-color .18s,border-color .18s,box-shadow .18s,color .18s}
  .helper-pending>.helper-copy {animation:helper-thinking 1s ease-in-out 4}
  @keyframes helper-open {from {opacity:0;transform:translateY(7px) scale(.98)}}
  @keyframes helper-arrive {from {opacity:0;transform:translateY(6px)}}
  @keyframes helper-float {0%,100% {transform:translateY(0)} 50% {transform:translateY(-5px)}}
  @keyframes helper-thinking {50% {opacity:.62}}
  @media(hover:hover) {
    .campus-helper .helper-prompt:not(:disabled):hover {transform:translateY(-2px);box-shadow:0 5px 16px #4942a215}
    .helper-prompt:hover>.i-right {transform:translateX(2px)}
    .campus-helper:not(.is-dragging) .helper-bubble:hover .helper-bot {transform:translateY(-3px) scale(1.06)}
    .campus-helper .helper-send:not(:disabled):hover {transform:translateY(-2px)}
  }
  .campus-helper .desk-btn:not(:disabled):active {transform:scale(.97)}
}
@media(hover:hover) {
  .helper-top .helper-icon:hover {color:var(--accent-text);background:var(--surface)}
  .campus-helper .helper-prompt:hover {border-color:var(--accent);color:var(--accent-text)}
  .helper-key a:hover,.helper-key .helper-forget:hover {text-decoration:underline}
  .campus-helper .helper-bubble:not(:disabled):hover {box-shadow:0 6px 24px #49448e45}
}
@media(prefers-reduced-motion:reduce) {
  .campus-helper *,.campus-helper *:before {animation:none!important;transition:none!important}
}
`;
