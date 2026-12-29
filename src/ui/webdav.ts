import { createHash } from 'node:crypto';
import { resolve4 } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { encodeQrMatrix } from '../core/qr.js';
import { AppError } from '../core/errors.js';

export const davLimit = 4000000;
const bad = () => new AppError('input','请使用公网 HTTPS WebDAV 文件夹地址、用户名及应用专用密码');
const strong = /^"[a-zA-Z0-9._:+~-]{1,180}"$/;
export function permittedAddress(ip: string) {
  if (isIP(ip) !== 4) return false;
  const [a,b,c] = ip.split('.').map(Number) as [number,number,number,number];
  return !(a===0 || a===10 || a===127 || a>=224 || (a===100 && b>=64 && b<=127) ||
    (a===169 && b===254) || (a===172 && b>=16 && b<=31) ||
    (a===192 && (b===168 || (b===0 && (c===0 || c===2)) || (b===88 && c===99))) ||
    (a===198 && (b===18 || b===19 || (b===51 && c===100))) ||
    (a===203 && b===0 && c===113));
}
export function davTarget(folder: unknown, part?: unknown): URL {
  if(part!==undefined && (typeof part!=='string'||!/^[a-f0-9]{64}$/.test(part)))throw bad();
  if (typeof folder !== 'string' || folder.length>1500 || /[?#\\]/.test(folder)) throw bad();
  let url;
  try { url = new URL(folder); } catch { throw bad(); }
  if (url.protocol!=='https:' || url.port || url.username || url.password ||
      !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(url.hostname) || /\.(local|localhost|internal)$/i.test(url.hostname)) throw bad();
  url.pathname = url.pathname.replace(/\/*$/, '/')+(part?'campus-part-'+part+'.json':'campus-sync-v1.json');
  return url;
}
export function checkedEnvelope(raw: string) {
  if (raw.length>davLimit) throw bad();
  let value;
  try {value=JSON.parse(raw);} catch {throw bad();}
  const valid=(s:unknown,max:number)=>typeof s==='string' && s.length<=max && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
  if (value?.version!==1 || !valid(value.salt,24) || value.salt.length!==24 ||
      !valid(value.iv,16) || value.iv.length!==16 || !valid(value.body,3900000) || value.body.length<24)
    throw new AppError('input','文件不是成电校园的加密备份');
  return {version:1,salt:value.salt,iv:value.iv,body:value.body};
}

// The transport handles only the manifest and immutable digest-addressed parts. Never attach school cookies,
// follow redirects or let DNS resolve the destination again when connecting.
export async function syncDav(body: Buffer, owner: string, signal?: AbortSignal) {
  let data;
  try { data=JSON.parse(body.toString()); } catch {throw bad();}
  if (!owner || data?.owner!==owner) throw new AppError('security','请重新打开本账号的同步设置');
  const {folder,user,pass,action,etag,ifNoneMatch}=data;
  const target=davTarget(folder,data.part);
  // This handoff intentionally has no login, password, device ID or credentials.
  // The receiving client still authenticates independently and confirms its scope.
  if(action==='handoff'){
    if(!Number.isSafeInteger(data.flags)||data.flags<0||data.flags>127||data.part!==undefined)throw bad();
    const expires=Math.floor(Date.now()/1000)+180;
    const path=target.href.slice(0,-'campus-sync-v1.json'.length);
    const text='CAMPUS-SYNC2 '+expires+' '+data.flags+' '+path;
    return {text,modules:Buffer.byteLength(text)<=213?encodeQrMatrix(text).modules:null};
  }
  if (![user,pass].every(s=>typeof s==='string' && s.length>0 && s.length<512 && !/[\r\n\0]/.test(s)) ||
      user.includes(':') || !['download','upload'].includes(action)) throw bad();
  const put=action==='upload';
  if (ifNoneMatch!==undefined && (put || typeof ifNoneMatch!=='string' || !strong.test(ifNoneMatch))) throw bad();
  if (put && etag!==null && (typeof etag!=='string' || !strong.test(etag))) throw bad();
  const bytes=put ? Buffer.from(JSON.stringify(checkedEnvelope(JSON.stringify(data.archive ?? null)))) : null;
  if(data.part && bytes && (etag!==null || bytes.length>1500000 ||
      createHash('sha256').update(bytes).digest('hex')!==data.part))throw bad();
  const failure=new AppError('service','同步未完成，请检查 WebDAV 地址、权限、网络和文件大小');
  if (signal?.aborted) throw failure;
  const addresses=await resolve4(target.hostname).catch(()=>[]);
  if (signal?.aborted) throw failure;
  const address=addresses[0];
  if (!address || !addresses.every(permittedAddress)) throw bad();
  return new Promise<{archive?:ReturnType<typeof checkedEnvelope>;etag?:string|null;missing?:boolean;unchanged?:boolean}>((resolve,reject)=>{
    const req=request(target, {
      method:put?'PUT':'GET', agent:false, family:4, signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
      lookup:(_host,_opts,cb)=>cb(null,address,4),
      headers:{
        Authorization:'Basic '+Buffer.from(user+':'+pass).toString('base64'),
        'Cache-Control':'no-store',
        ...(ifNoneMatch ? {'If-None-Match':ifNoneMatch} : {}),
        ...(bytes ? { 'Content-Type':'application/json','Content-Length':bytes.length,
          ...(etag===null ? {'If-None-Match':'*'} : {'If-Match':etag}) } : {}),
      },
    }, res=>{
      const status=res.statusCode;
      if (status===304 && ifNoneMatch) {resolve({unchanged:true});res.destroy();return;}
      if (status===404 && !put) { resolve({missing:true,etag:null});res.destroy();return; }
      if (status===412) {reject(new AppError('service','云端版本已变化，请重新对比。'));res.destroy();return;}
      if (!status || !(put?[200,201,204]:[200]).includes(status)) {reject(failure);res.destroy();return;}
      if (put) {resolve({});res.destroy();return;}
      const chunks:Buffer[]=[];
      let length=0;
      res.on('data',(b:Buffer)=>{
        length+=b.length;
        if (length>davLimit) {reject(failure);res.destroy();} else chunks.push(b);
      });
      res.on('error',()=>reject(failure));
      res.on('end',()=>{
        try {
          const tag=res.headers.etag;
          resolve({archive:checkedEnvelope(Buffer.concat(chunks).toString()),...(tag && strong.test(tag) ? {etag:tag} : {})});
        } catch {reject(failure);}
      });
    });
    req.on('error',()=>reject(failure));
    req.end(bytes ?? undefined);
  });
}
