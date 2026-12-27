export const plusStyle = String.raw`



.room-content{margin:0;padding:0;border:none;display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.room-content:disabled{opacity:.82}
.room-ledger .desk-flex,.task-card{padding:12px 0;border-bottom:1px solid var(--border)}
.room-ledger strong,.room-ledger small{overflow-wrap:anywhere}
.room-ledger small{flex:1 1 100%}
.room-ledger span{color:var(--muted);font-size:13px}
.study-room .room-tasks details[open]{flex:1 1 100%}
.study-room .room-tasks details[open] summary{margin-bottom:10px}
.task-options,.task-deps,.task-card details{padding:10px 12px;border-radius:14px;background:var(--surface)}
.task-options{display:grid;gap:12px;margin-block:12px}
.task-options textarea{min-height:58px;flex-grow:1;max-width:100%;resize:vertical}
.task-options [hidden]{display:none!important}
.task-options summary,.task-card summary{cursor:pointer;color:var(--accent-text);font-size:14px;font-weight:600}
.task-deps{max-height:230px;overflow:auto;background:var(--surface-alt)}
.task-deps label,.task-card details label{display:flex;gap:8px;justify-content:space-between;padding-top:10px;overflow-wrap:anywhere}
.task-card .desk-line{border-bottom:none;padding:0;flex-wrap:wrap}
.task-card:last-child{border-bottom:none}
.task-board,.record-values,.sync-overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px}
.task-board .plus-group{gap:4px;align-content:start}
.task-board .plus-group>strong{color:var(--accent-text)}
.task-board .plus-group:first-child>strong{color:var(--danger)}
.task-days{margin:10px 0}
.task-days span,.record-diff{background:var(--surface-alt);padding:10px 12px;border-radius:14px}
.task-days span{font-size:13px;font-weight:600}
.task-target{outline:2px dashed var(--accent);outline-offset:-2px}
.task-card[draggable],.agenda-event[draggable]{cursor:grab}
.record-choices{margin-block:14px}
.record-diff{padding:14px}
.record-diff select,.study-room select{max-width:100%}
.record-values>div{background:var(--surface);padding:12px;border-radius:12px;min-width:0}
.record-values pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:14px;max-height:240px;overflow:auto;margin:6px 0 0;color:var(--muted)}
.sync-overview .desk-line{margin:0;padding:10px 14px;border-radius:12px;background:var(--surface-alt);border-bottom:0}
@media(max-width:690px){.task-board,.record-values,.sync-overview{grid-template-columns:minmax(0,1fr)}
  .study-room .plus-group{padding:12px}
  .study-room .desk-flex input:not([type=checkbox]),.study-room .desk-flex select{min-width:0;max-width:100%}}
.study-room .plus-group{padding:16px}
.study-room .desk-btn,.room-choice{transition:background .16s ease,box-shadow .18s ease}
.study-room textarea{overflow-wrap:anywhere;font-size:13px;word-break:break-all}
.study-room .room-members,.room-choices,.room-tasks{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.room-members strong{color:var(--accent-text)}
.room-members span{font-size:13px;padding:6px 10px;border-radius:20px;background:var(--accent-soft);color:var(--accent-text)}
.room-choices>h3,.room-tasks>.desk-flex{width:100%}
.room-choice{flex:1 1 300px;gap:12px;border-radius:16px;border:1px solid var(--border);padding:14px;min-width:0}
.room-choice.agreed{background:var(--accent-soft)}
.room-choice strong{flex:1 1 100%;font-variant-numeric:tabular-nums}
.room-choice span,.room-tasks small{font-size:13px;color:var(--muted)}
.study-room label{display:flex;align-items:center;gap:8px;overflow-wrap:anywhere}
.study-room input[type=checkbox]{accent-color:var(--accent);width:18px;height:18px;flex:none}
.study-room .room-tasks label,.study-room form input{flex:1 1 200px}
.study-room summary{cursor:pointer;color:var(--accent-text);font-weight:600}
.room-entry{border-radius:18px;padding:16px;background:linear-gradient(118deg,var(--accent-soft),var(--surface));border:1px solid var(--border)}
.room-entry .desk-help{margin:4px 0}
.study-room [role=status]:empty{display:none}
@media(prefers-reduced-motion:no-preference){.study-room .room-members span,.room-tasks>.desk-flex{animation:room-arrive .18s ease-out}}
@keyframes room-arrive{from{opacity:.5;transform:translateY(3px)}}
.plus-top,.plus-controls{display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between}
#plusHome{padding:16px 20px;margin:0 0 16px;background:linear-gradient(110deg,var(--accent-soft),var(--surface) 64%);border:1px solid var(--border);border-radius:20px}
.plus-top small{display:block;margin-top:4px;color:var(--muted)}
.plus-top .desk-btn{background:var(--surface);color:var(--accent-text);border:1px solid var(--border)}
.plus-top .primary{background:var(--accent);color:var(--surface)}
#view-today.plus-exam>:is(#kpiStrip,.grid-2,.campus-sites){display:none}
#view-today.plus-exam #plusHome{background:linear-gradient(110deg,var(--accent-soft),var(--surface))}
.plus-settings{display:grid;grid-template-columns:190px minmax(0,1fr);gap:22px;align-items:start}
.plus-menu{display:flex;flex-direction:column;position:sticky;top:0;gap:6px;padding:8px;background:var(--surface-alt);border-radius:18px}
#deskContent .plus-menu input{width:100%;min-width:0}
.plus-menu .desk-btn{text-align:left}
.plus-menu .desk-btn:hover,.plus-menu .desk-btn:focus-visible{color:var(--accent-text);background:var(--surface)}
.plus-results,.plus-sections,.plus-group{display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.plus-group{border:1px solid var(--border);border-radius:18px;padding:18px;background:var(--surface);scroll-margin-top:12px;overflow-wrap:anywhere}
.plus-group>h3,.plus-results h3{margin:0}
.plus-group .desk-box{margin:0}
.plus-group[hidden],.plus-menu button[hidden],#plusHome[hidden],.plus-results [hidden],.plus-settings [hidden]{display:none!important}
.plus-results textarea,.plus-results input:not([type=checkbox]){max-width:100%;min-width:0}
.plus-results textarea{width:100%;resize:vertical;border-radius:12px;line-height:1.6;color:var(--text);background:var(--surface);border:1px solid var(--border);padding:10px;font:inherit}
.plus-results label{min-width:0}
.plus-results .desk-line,.plus-top>div{min-width:0;overflow-wrap:anywhere}
.plus-results progress,#plusHome progress{width:100%;accent-color:var(--accent)}
.plus-recap{background:linear-gradient(145deg,var(--accent-soft),var(--surface) 62%);border:0}
.plus-recap strong{font-variant-numeric:tabular-nums}
.plus-recap h3{color:var(--accent-text);font-size:1.2rem}
.plus-meter{display:grid;gap:8px}
.plus-meter progress{height:9px}
.plus-progress{position:sticky;top:0;z-index:2;display:block;height:3px;transform-origin:0 50%;background:var(--accent);pointer-events:none}
.plus-answer{margin-top:10px;padding:10px;border-radius:14px;background:var(--surface-alt);overflow-wrap:anywhere}
.plus-answer .desk-btn{min-height:36px;font-size:13px;padding:6px 10px}
.plus-answer p{white-space:pre-line}
.plus-settings input,.plus-settings select,.plus-settings .desk-flex{min-width:0;max-width:100%}
.plus-settings .desk-flex{flex-wrap:wrap}
.desk-updates>.desk-help{flex-basis:100%;margin:0 0 6px}
[data-theme='dark'] #plusHome{background:linear-gradient(110deg,var(--accent-soft),var(--surface) 78%)}
[data-theme='dark'] .plus-top .primary{color:#171529}
.plus-top strong{font-size:17px}
@keyframes plus-reveal{from{transform:translateY(5px);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:no-preference) {
 .drawer.show,.tt-table,.plus-results>.plus-group,.plus-settings .plus-group,.plus-answer{animation:plus-reveal .28s ease-out both}
 .plus-results>.plus-group:nth-child(2),.plus-settings .plus-group:nth-child(2){animation-delay:45ms}
 .plus-results>.plus-group:nth-child(3),.plus-settings .plus-group:nth-child(3){animation-delay:85ms}
 :is(.plus-results,.plus-settings,.plus-top,.plus-answer) button{transition:transform .16s ease,background-color .2s,color .2s}
 :is(.plus-results,.plus-settings,.plus-top,.plus-answer) button:active{transform:scale(.97)}
 .nav button:hover svg,.nav a:hover svg{transform:translateY(-1px);transition:transform .18s ease}
 .plus-progress{transition:transform .15s linear}
}
@media (hover:hover) and (prefers-reduced-motion:no-preference){
 :is(.plus-results,.plus-top,.plus-answer) button:hover{transform:translateY(-2px)}
}
@media(max-width:760px){
 .plus-settings{grid-template-columns:minmax(0,1fr);gap:12px}
 .plus-menu{position:static;flex-direction:row;flex-wrap:wrap}
 .plus-group{padding:13px}
 .plus-menu .desk-btn{font-size:13px;padding:7px 9px}
 #plusHome{padding:14px}
 .plus-top .desk-flex{gap:6px}
 .plus-top .desk-btn{padding:7px 10px}
}
:root[data-motion=soft] *, :root[data-motion=soft] *::before,:root[data-motion=soft] *::after{transition-duration:100ms!important;animation-duration:120ms!important;animation-iteration-count:1!important}
:root[data-motion=off] *, :root[data-motion=off] *::before,:root[data-motion=off] *::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}
@media(prefers-reduced-motion:reduce){.plus-results *,.plus-top *,.plus-settings *{transition:none!important;animation:none!important}}

`;
