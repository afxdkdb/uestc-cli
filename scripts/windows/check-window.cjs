const http=require('http'),cp=require('child_process');
const s=http.createServer((q,r)=>r.end('<html>ok</html>')).listen(42786,'127.0.0.1',()=>{
const p=cp.spawn('powershell.exe',['-NoProfile','-STA','-File','CampusWindow.ps1','-Check'],{windowsHide:true,stdio:'inherit',timeout:20000});
p.on('exit',code=>{s.close();s.closeAllConnections();process.exitCode=code??1})});
