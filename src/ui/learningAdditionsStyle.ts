export const learningAdditionsStyle = String.raw`
.dossier-page {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,345px),1fr));gap:14px}
.dossier-page > * {min-width:0;overflow-wrap:anywhere}
.dossier-cover,.selection-scenarios {padding:16px;border:1px solid var(--border);border-radius:16px;
  background:linear-gradient(120deg,var(--soft,var(--bg)),var(--bg) 70%,var(--surface))}
.dossier-cover {display:grid;gap:12px;grid-column:1/-1}
.dossier-cover small {font-weight:700;color:var(--accent)}
.dossier-cover select {max-width:100%;min-width:0;width:max-content;font-weight:700}
.dossier-page .dossier-card {margin:0;display:grid;align-content:start;gap:10px}
.dossier-card h3,.dossier-card .desk-help {margin:0}
.dossier-card progress,.dossier-card textarea {box-sizing:border-box;width:100%;min-width:0;accent-color:var(--accent)}
.dossier-card textarea {padding:12px;background:var(--surface);border:1px solid var(--border);color:var(--text);border-radius:12px;resize:vertical}
.dossier-links {display:grid;gap:5px;overflow-wrap:anywhere}
.dossier-card .desk-btn {justify-self:start}
#selectionDialog .selection-scenarios {margin-block:16px}
#selectionDialog .scenario-tools {display:flex;align-items:center;gap:9px;flex-wrap:wrap}
#selectionDialog .scenario-tools b {color:var(--accent)}
#selectionDialog .scenario-tools input {max-width:12em;min-width:0}
#selectionDialog .scenario-tools select {margin-inline-start:auto}
#selectionDialog .scenario-scroll {margin-bottom:12px;overflow:auto;border-radius:12px;background:var(--surface)}
#selectionDialog .scenario-scroll table {font-variant-numeric:tabular-nums;min-width:812px}
#selectionDialog .scenario-scroll td:last-child {min-width:124px}
#selectionDialog .scenario-scroll .desk-btn {padding:7px 11px;margin-right:4px}
#selectionDialog .scenario-scroll tbody tr:first-child {background:var(--bg);color:var(--accent)}
.election-options .desk-line {padding:10px 0}
@media(prefers-reduced-motion:no-preference) {
  .dossier-card,.dossier-cover,.election-options:not(:empty) {animation:dossierEnter .22s ease-out both}
  .dossier-card:nth-child(2n) {animation-delay:45ms}
  @keyframes dossierEnter {from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
  #selectionDialog .scenario-scroll tr {transition:background-color .15s}
  #selectionDialog .scenario-scroll tbody tr:hover {background:var(--bg)}
}
`;
