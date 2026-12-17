import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const log=msg=>fs.appendFileSync('launcher.log',new Date().toISOString()+' '+msg+'\n');
const pipe='\\\\.\\pipe\\uestc-campus-live6-'+crypto.createHash('sha256').update(process.env.LOCALAPPDATA).digest('hex').slice(0,20);
let cli, ready=false, windows=0;
const channel=net.createServer(socket=>{
 socket.end();
 if(ready)cli.stdin.write('open\n');
});
channel.on('error',err=>{
 if(err.code==='EADDRINUSE')net.connect(pipe).on('error',()=>log('reopen failed')).on('connect',()=>log('reopen'));
 else log('control error '+err.code);
});
channel.listen(pipe,()=>{
 log('starting');
 cli=spawn(process.execPath,['../../dist/bin/uestc.js','ui','--port','0','--no-open','--reopen-on-stdin'],{env:{...process.env,UESTC_CLI_EAMS_WEBVPN:'1'},windowsHide:true,stdio:['pipe','ignore','pipe']});
 cli.stdin.on('error',()=>{});
 const stop=()=>cli.stdin.end();
 const boot=setTimeout(stop,30000);
 const lines=createInterface({input:cli.stderr});
 lines.on('line',line=>{
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[a-f0-9]{48}$/)?.[0];
  if(!url)return;
  clearTimeout(boot);
  ready=true;
  log('ready '+new URL(url).port);
  const app=spawn(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-STA','-File',path.resolve('CampusWindow.ps1')],{windowsHide:true,stdio:['pipe','ignore','ignore']});
  windows++;
  app.stdin.on('error',()=>{});
  app.stdin.end(url+'\n');
  app.once('error',err=>log('window error '+err.code));
  app.once('close',code=>{log('window exit '+code);if(--windows===0)stop()});
 });
 cli.once('exit',code=>{log('service exit '+code);clearTimeout(boot);channel.close()});
});
