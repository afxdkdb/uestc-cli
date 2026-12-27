import { campusEmblem } from './art.js';
import { CHARGER_CENTERS } from '../modules/charger.js';

// Never save the authenticated shell, login links, cookies or campus API data.
// A disconnected launch offers a public page, even after logout or account changes.
const worker = `self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      url.origin !== location.origin || url.pathname !== '/' || url.search) return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>成电校园 · 离线</title><main><h1>成电校园</h1><p>暂时无法连接本机服务。请先打开成电校园，再尝试重新连接。</p><p>离线查看课表时，请打开之前在控制台导出的 HTML 快照。</p><a href="/">重新连接</a></main></html>',
    {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}})));
});`;
export function appAsset(path:string) {
  if(path==='/campus-icon.png') return {type:'image/png',data:Buffer.from(campusEmblem('light').split(',')[1]!, 'base64')};
  if(path==='/campus-worker.js') return {type:'text/javascript; charset=utf-8',data:worker};
  if(path==='/campus-manifest.webmanifest') return {type:'application/manifest+json',data:JSON.stringify({
    id:'/',lang:'zh-CN',start_url:'/',scope:'/',name:'成电校园',short_name:'成电校园',
    display:'standalone',theme_color:'#6755df',background_color:'#f6f7fc',
    icons:[{src:'/campus-icon.png',sizes:'any',type:'image/png'}],
  })};
  return null;
}

type Weather = {celsius:number; rain:number; wind:number; at:number};
const recent = new Map<string, {until:number; request: Promise<Weather | null>}>();
export function publicWeather(key:'qsh'|'sh', get:typeof fetch = fetch):Promise<Weather|null> {
  const hit=recent.get(key);
  if(hit && hit.until>Date.now()) return hit.request;
  const {latitude,longitude}=CHARGER_CENTERS[key];
  const url='https://api.open-meteo.com/v1/forecast?latitude='+latitude.toFixed(2)+'&longitude='+longitude.toFixed(2)+
    '&current=temperature_2m,precipitation,wind_speed_10m&timeformat=unixtime';
  const request=get(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000)}).then(async r=>{
    if(!r.ok)return null;
    const v=(await r.json() as {current?:Record<string,number>}).current;
    if(!v||![v.temperature_2m,v.precipitation,v.wind_speed_10m,v.time].every(Number.isFinite)
      || Math.abs(v.time!*1000-Date.now())>5400000)return null;
    return {celsius:v.temperature_2m!,rain:v.precipitation!,wind:v.wind_speed_10m!,at:v.time!*1000};
  }).catch(()=>null);
  recent.set(key,{request,until:Date.now()+900000});
  return request;
}
