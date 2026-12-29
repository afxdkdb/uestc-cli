export const knowledgeStyle=String.raw`
.learn-page,.learn-list,.learn-rows,.learn-block {display:grid;align-content:start;gap:12px;min-width:0;grid-template-columns:minmax(0,1fr)}
.learn-page{gap:18px}
.learn-page label,.learn-tools label,.dossier-card label,.gd-goals label{min-width:0;max-width:100%}
.learn-page label select,.gd-goals label select{min-width:0;flex:1 1 auto;text-overflow:ellipsis}
.learn-block>label>select{width:0}
.learn-page .learn-tools textarea{margin-block:10px}
.dossier-card progress{width:100%;accent-color:var(--accent);height:8px}
.dossier-card input[type=number]{width:90px}
.dossier-card .desk-flex:has(input[type=number]){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px}
.dossier-card label:has(input[type=number]){display:flex;justify-content:space-between;align-items:center;gap:6px}
.learn-page :is(p,summary,b,strong,small),.learn-list,.learn-block{overflow-wrap:anywhere;line-height:1.65}
.learn-page .desk-help,.learn-page .learn-tools p,.learn-tools>p{white-space:pre-line;margin:0}
.learn-page>div[hidden],.learn-page details[hidden]{display:none}
.learn-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr))}
.learn-page :is(input,select,textarea),.learn-tools :is(input,select){min-width:0;max-width:100%;font:inherit;color:var(--text);border-radius:12px;padding:9px;border:1px solid var(--border);background:var(--surface)}
.learn-page input[type=number]{width:72px}
.learn-page textarea{display:block;resize:vertical;width:100%;min-height:90px}
.learn-page label,.learn-tools label{display:inline-flex;gap:6px;align-items:center}
.learn-tools,.learn-alert,.learn-block,.learn-list>section{
  background:var(--surface-alt);border:1px solid var(--border);border-radius:16px;padding:14px;min-width:0}
.learn-block:nth-child(3n+1){background:linear-gradient(132deg,var(--accent-soft),var(--surface))}
.learn-block:nth-child(3n+2){background:linear-gradient(132deg,var(--sky),var(--surface))}
.learn-block:nth-child(3n){background:linear-gradient(132deg,var(--mint),var(--surface))}
.learn-alert{background:var(--sun)}
.learn-tools>summary,.learn-list>section summary{cursor:pointer;font-weight:650;color:var(--accent-text);line-height:1.6}
.learn-tools[open]>*+*{margin-top:12px}
.learn-edge{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.learn-edge span:first-child,.learn-edge b{background:var(--accent-soft);border-radius:12px;padding:8px}
.learn-edge b{background:var(--mint)}
.learn-edge small{color:var(--muted)}
#selectionDialog .learn-tools{margin:10px 0}
#selectionDialog .learn-list{overflow:visible}
#selectionDialog .learn-list section{background:var(--surface)}
#selectionDialog .learn-list .desk-btn{margin-top:8px;justify-self:start}
@media(prefers-reduced-motion:no-preference){
 .learn-tools[open]>*:not(summary),.learn-grid>.learn-block,.learn-list>section{animation:learn-rise .24s ease-out both}
 @keyframes learn-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
}
@media(max-width:560px){
 .learn-tools,.learn-block,.learn-alert,.learn-list>section{padding:11px}
 .learn-page{gap:12px}
 .learn-page .desk-flex{display:flex;flex-wrap:wrap}
}

.learn-overview{padding:18px;border:1px solid var(--border);border-radius:22px;display:grid;gap:9px;
  background:radial-gradient(ellipse at 95% 10%,var(--sky),transparent 62%),linear-gradient(130deg,var(--accent-soft),var(--surface))}
.learn-overview h3{margin:0;overflow-wrap:anywhere}
.learn-overview .desk-btn{background:var(--surface);color:var(--accent-text);border:1px solid var(--border)}
.learn-overview .desk-btn:hover{background:var(--accent-soft)}
.learn-note,.learn-source,.learn-rubric{border-radius:14px;background:var(--surface);padding:12px;display:grid;gap:8px;min-width:0}
.learn-note p:empty,.learn-page select[hidden]{display:none}
.learn-citation{margin-block:10px;border-inline-start:3px solid var(--accent);padding-inline-start:12px}
.learn-citation summary{font-size:.93em;cursor:pointer;color:var(--accent-text);font-weight:600;overflow-wrap:anywhere}
.learn-citation .learn-source{max-height:22rem;overflow:auto;margin-top:10px}
.learn-source p{white-space:pre-wrap;line-height:1.75;overflow-wrap:anywhere}
.learn-rubric{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-block:12px;background:var(--sky)}
.learn-rubric input{accent-color:var(--accent)}
.learn-grid .learn-block progress{accent-color:var(--accent);width:100%;height:7px}
.learn-page :is(.learn-tools,.learn-list,.desk-flex){scroll-margin-block-start:18px}
@media(prefers-reduced-motion:no-preference){
 .learn-overview .desk-btn{transition:transform .18s ease,background .18s ease}
 .learn-overview .desk-btn:hover{transform:translateY(-2px)}
 .learn-citation[open]>.learn-source{animation:learn-rise .2s ease-out both}
}
.learn-resume,.learn-top,.learn-question,.learn-concept{
  background:var(--surface);border-radius:18px;border:1px solid var(--border);padding:16px;min-width:0;
}
.learn-resume,.learn-top{background:linear-gradient(124deg,var(--accent-soft),var(--sky))}
.learn-top progress,.learn-map progress{width:100%;height:8px;accent-color:var(--accent);margin-block:8px}
.learn-map{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:10px}
.learn-concept[data-level=weak] progress{accent-color:#c67817}
.learn-concept[data-level=good] progress{accent-color:#108d76}
.learn-concept[data-level=idle]{background:var(--surface-alt)}
.learn-map .learn-map-title{display:block;text-align:left;height:auto;white-space:normal;padding:0;background:none;max-width:100%;overflow-wrap:anywhere}
.learn-map .desk-flex{margin-top:10px;justify-content:space-between}
.learn-map b{font-size:1.4rem;font-variant-numeric:tabular-nums}
.learn-concept small{color:var(--muted)}
.learn-page .learn-recipe{display:grid;grid-template-columns:1fr 1.2fr 1.2fr;gap:6px;align-items:center}
.learn-page .learn-recipe label{flex-wrap:wrap}
.learn-page .learn-recipe input{max-width:100%;min-width:0}
.learn-page .learn-field{border:0;margin:0;padding:0;min-width:0;display:grid;gap:10px}
.learn-field legend{color:var(--accent-text);font-size:.9rem;font-weight:650;margin-bottom:10px}
.learn-page .learn-field b{white-space:pre-wrap}
.learn-field .learn-option{display:flex;padding:10px;border:1px solid var(--border);border-radius:12px;overflow-wrap:anywhere;cursor:pointer}
.learn-field .learn-option:has(input:checked){background:var(--accent-soft);border-color:var(--accent)}
.learn-field .learn-option input{accent-color:var(--accent);flex:none}
.learn-question .desk-help:not(:empty){margin-top:10px;color:var(--text);line-height:1.7}
.learn-question .desk-help small{color:var(--accent-text);display:block}
.learn-heat{display:grid;grid-template-columns:repeat(14,minmax(0,1fr));gap:4px;max-width:510px}
.learn-heat button[data-fill]{aspect-ratio:1;border:none;background:var(--border);border-radius:5px;min-width:0;padding:0;cursor:pointer;min-height:0}
.learn-heat button[data-fill="1"]{background:color-mix(in srgb,var(--accent) 22%,var(--surface))}
.learn-heat button[data-fill="2"]{background:color-mix(in srgb,var(--accent) 44%,var(--surface))}
.learn-heat button[data-fill="3"]{background:color-mix(in srgb,var(--accent) 72%,var(--surface))}
.learn-heat button[data-fill="4"]{background:var(--accent)}
.learn-immersive[open]{display:grid;justify-items:center;align-content:center;gap:26px;width:100vw;max-width:none;
  height:100vh;height:100dvh;max-height:none;border:0;border-radius:0;margin:0;color:var(--text);text-align:center;
  background:radial-gradient(ellipse at 10% 0%,var(--sky),transparent 60%),linear-gradient(150deg,var(--surface),var(--accent-soft))}
.learn-immersive strong{font-size:clamp(2rem,8vw,7rem);font-variant-numeric:tabular-nums;color:var(--accent-text)}
.learn-immersive .desk-flex{justify-content:center}
@media(prefers-reduced-motion:no-preference){
 .learn-concept,.learn-field .learn-option{transition:background .18s ease,border-color .18s ease,transform .2s ease}
 .learn-concept:hover,.learn-field .learn-option:hover{transform:translateY(-2px);border-color:var(--accent)}
 .learn-question,.learn-resume{animation:learn-rise .24s ease-out both}
}
`;
