import { it } from 'node:test';
import assert from 'node:assert/strict';
import { askLocalModel } from '../src/ui/assistant.js';
import { publicWeather, appAsset } from '../src/ui/appShell.js';

it('uses only fixed public assets for disconnected launches',()=>{
  const worker=String(appAsset('/campus-worker.js')!.data);
  assert.doesNotMatch(worker,/caches\.|localStorage|indexedDB|\/api\//);
  assert.match(worker,/url\.search/);
  assert.equal(appAsset('/campus-worker.js?token=a'),null);
  assert.equal(appAsset('/campus-secret'),null);
  assert.equal(JSON.parse(String(appAsset('/campus-manifest.webmanifest')!.data)).start_url,'/');
  assert.equal(Buffer.from(appAsset('/campus-icon.png')!.data).toString('hex',0,4),'89504e47');
});

it('coalesces weather per campus and discards stale or invalid readings',async()=>{
  let calls=0;
  const mock:typeof fetch=async(url,init)=>{
    calls++;
    assert.equal(new URL(String(url)).hostname,'api.open-meteo.com');
    assert.equal(init!.credentials,'omit');
    return Response.json({current:{time:calls===1?Date.now()/1000:1,temperature_2m:14,precipitation:0,wind_speed_10m:12}});
  };
  const a=publicWeather('sh',mock);
  assert.equal(a,publicWeather('sh',mock));
  assert.equal((await a)?.celsius,14);
  assert.equal(await publicWeather('qsh',mock),null);
  assert.equal(calls,2);
});

it('routes optional local analysis only to the local model and rejects cross-account and sensitive input',async()=>{
  const run=(input:object,fetcher:typeof fetch)=>askLocalModel(Buffer.from(JSON.stringify({owner:'one',model:'test:4b',question:'解释重力',...input})),'one',fetcher);
  const seen:string[]=[];
  const model:typeof fetch=async(url,init)=>{
    seen.push(String(url));
    assert.equal(init?.redirect,'error');
    assert.equal(init?.credentials,'omit');
    return Response.json(String(url).endsWith('/show')?{details:{}}:{response:'本地结果'});
  };
  for (const patch of [{owner:'other'},{question:'密码'},{context:'学号'},{model:'demo-cloud'},{model:'https://bad#url'}])
    assert.ok((await run(patch,model)).reason);
  assert.deepEqual(seen,[]);
  assert.equal((await run({},model)).answer,'本地结果');
  assert.deepEqual(seen,['http://127.0.0.1:11434/api/show','http://127.0.0.1:11434/api/generate']);
  assert.ok((await run({},async()=>Response.json({remote_host:'remote',details:{}}))).reason);
});
