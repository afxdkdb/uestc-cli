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
`;
