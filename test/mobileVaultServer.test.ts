import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { createMobileVault } from '../src/ui/mobileVault.js';
import { startUiServer, type UiServerDeps } from '../src/ui/server.js';

it('mobile vault settings use the active principal and never return the credential to the UI', async () => {
  const root = mkdtempSync(join(tmpdir(),'campus-mobile-http-'));
  const vault = createMobileVault(root,randomBytes(32).toString('base64'));
  const deps = {auth:{
    getPrincipal: ()=>'test-only',getState:()=>({}),cookies:{serialize:()=>[]},http:{useWebVpn:false},
    store:{loadAcademicCache:()=>({v:1})},
  }} as unknown as UiServerDeps;
  const owner = 'uestc-campus-v1-'+createHash('sha256').update('test-only').digest('base64');
  const ui = await startUiServer(deps,{port:0,android:true,mobileVault:vault});
  try {
    const response = await fetch(ui.launchUrl,{redirect:'manual'});
    const cookie = response.headers.get('set-cookie')!.split(';')[0]!;
    const post = (path:string, body:object) => fetch(ui.baseUrl + path,{
      method:'POST',headers:{cookie,origin:ui.baseUrl,'x-uestc-ui':'1'},body:JSON.stringify(body),
    });
    const route = '/api/mobile-vault';
    const read = async (result: Response) => JSON.parse(await result.text()).data;
    const status = async (op:string) => read(await post(route,{owner,op}));
    assert.equal((await post(route,{owner:'different',op:'enable'})).status,403);
    assert.deepEqual(await status('status'),{available:true,enabled:false});
    assert.deepEqual(await status('enable'),{available:true,enabled:true});
    const key = 'sk-'+randomBytes(16).toString('hex');
    vault.storage(owner)!.save({key,model:'deepseek-flash',id:'local',enabled:true});
    const assistant = () => post('/api/assistant',{owner,op:'status'});
    const config = await read(await assistant());
    assert.equal(config.configured,true);
    assert.equal(config.encrypted,true);
    assert.ok(!JSON.stringify(config).includes(key));
    assert.deepEqual(await status('disable'),{available:true,enabled:false});
    assert.equal((await read(await assistant())).configured,false);
  } finally {
    await ui.close();
    rmSync(root,{recursive:true,force:true});
  }
});
