export const pulseStyle = String.raw`

.pulse-panel,.pulse-rows,.pulse-list{display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.pulse-head,.pulse-empty,.pulse-row,.pulse-summary,.pulse-form,.pulse-note,.pulse-archive {border:1px solid var(--border);border-radius:20px;padding:18px;min-width:0;overflow-wrap:anywhere}
.pulse-head,.pulse-summary {background:linear-gradient(115deg,var(--accent-soft),var(--sky) 60%,var(--mint));color:var(--text)}
.pulse-head{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:16px;padding:22px}
.pulse-head h3{font-size:26px;letter-spacing:-.02em;margin:6px 0}
.pulse-head span,.pulse-row small,.pulse-head small,.pulse-link small,.pulse-summary summary span,.pulse-form label{color:var(--sub);font-size:13px}
.pulse-tabs{display:flex;flex-wrap:wrap;gap:5px;background:var(--surface-alt);border-radius:17px;padding:6px;width:fit-content}
.pulse-tabs .desk-btn{background:none}
.pulse-tabs .desk-btn[aria-pressed=true]{background:var(--surface);color:var(--accent-text);box-shadow:0 2px 10px #24235c13}
.pulse-row,.pulse-empty{background:var(--surface)}
.pulse-row .desk-line{padding:0;border:0}
.pulse-row label,.pulse-panel .desk-flex>label{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 14px 2px 0}
.pulse-row p,.pulse-note{white-space:pre-wrap;line-height:1.75;font-size:14px;color:var(--sub)}
.pulse-note{padding:12px;margin:4px 0;background:var(--surface-alt)}
.pulse-range{width:100%;height:7px;border-radius:6px;overflow:hidden;margin:14px 0 5px;background:var(--surface-alt)}
.pulse-range i{display:block;height:100%;min-width:2px;border-radius:inherit;background:linear-gradient(90deg,var(--accent),var(--sky-ink));transform-origin:left}
.pulse-form,.pulse-digest{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(212px,100%),1fr));gap:12px;align-items:end}
.pulse-edit:empty{display:none}
.pulse-form{background:var(--surface-alt)}
.pulse-form>label{display:grid;gap:7px;min-width:0}
.pulse-form :is(input,select,textarea),.pulse-panel input:not([type=checkbox]),.pulse-archive :is(input,select){max-width:100%;min-width:0}
.pulse-form :is(input,select,textarea){width:100%;background:var(--surface);color:var(--text);font:inherit;border:1px solid var(--border);padding:10px;border-radius:12px}
.pulse-form textarea{resize:vertical}
.pulse-empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 16px}
.pulse-empty svg{color:var(--accent);width:34px;height:34px}
.pulse-summary{margin:12px 0;background:var(--surface);padding:14px 18px}
.pulse-summary summary,.pulse-archive summary{cursor:pointer;font-weight:700}
.pulse-summary summary span{margin-inline-start:12px;font-weight:500}
.pulse-digest{grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;gap:8px;margin:14px 0 6px}
.pulse-digest .pulse-link {display:grid;grid-template-columns:1fr auto;gap:5px 8px;align-content:start;text-align:left;white-space:normal;min-width:0;padding:13px;border:1px solid transparent;background:var(--surface-alt);color:var(--text);font-size:14px;min-height:72px;height:auto}
.pulse-link strong{grid-column:1;overflow-wrap:anywhere}
.pulse-link svg{grid-area:1/2/3/3;width:16px;align-self:center;color:var(--accent)}
.pulse-link:hover{border-color:var(--accent);background:var(--accent-soft)}
.pulse-light :is(.grid-2,#kpiStrip:not(.home-editing),.today-coach){display:none!important}
.pulse-archive{margin-block:14px}
.rf-room-note{font-size:13px;color:var(--sub);padding:6px 0}.rf-room-note summary{cursor:pointer;color:var(--accent-text)}.rf-room-note input[type=number]{max-width:110px}
.pulse-hours{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:4px;margin-block:8px}
.pulse-hours span{background:var(--surface-alt);color:var(--sub);border-radius:8px;font-size:12px;text-align:center;padding:7px 0}
.pulse-hours .quiet{background:var(--mint);color:var(--ok)}
.pulse-hours .busy{background:var(--sun);color:var(--warn)}
#editHomeRegion .workspace-slot{flex-wrap:wrap}
#editHomeRegion .workspace-slot select{max-width:8em}
@media(max-width:760px){.pulse-digest{grid-template-columns:repeat(2,minmax(0,1fr))}.pulse-hours{grid-template-columns:repeat(6,minmax(0,1fr))}.pulse-head,.pulse-summary,.pulse-row,.pulse-form{padding:13px}.pulse-head h3{font-size:22px}.pulse-summary summary span{display:block;margin:4px 0 0 16px}.pulse-form,.pulse-panel .desk-line{display:grid;grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:no-preference){
 html[data-motion=normal] :is(.pulse-row,.pulse-digest,.pulse-edit:not(:empty)){animation:pulse-arrive .24s ease-out both}
 html[data-motion=normal] .pulse-range i{animation:pulse-fill .36s ease-out both}
 html:not([data-motion=off]) :is(.pulse-link,.pulse-row,.pulse-tabs button){transition:transform .16s ease,box-shadow .16s ease,background .16s ease}
 html[data-motion=normal] .pulse-link:hover{transform:translateY(-2px)}
 html:not([data-motion=off]) .pulse-link:active{transform:scale(.98)}
}
@keyframes pulse-arrive{from{opacity:0;transform:translateY(5px)}}
@keyframes pulse-fill{from{transform:scaleX(.08)}}

`;
