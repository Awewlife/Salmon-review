import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFile,mkdtemp,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {desktopRelease,desktopUpdates,manifestName,setupName,validateSetup} from '../server/desktop-update.js';
import {repository} from '../server/updater/release.js';
import {version} from '../server/version.js';

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const latest='990.0.1',file=Buffer.from('synthetic test payload');
const manifest={format:1,platform:'windows-x64',repository,dataFormat:1,version:latest,asset:setupName(latest),
  bytes:file.length,sha256:createHash('sha256').update(file).digest('hex')};
function envelope(m){
  const payload=Buffer.from(JSON.stringify(m));
  return {payload:payload.toString('base64'),signature:sign(null,payload,privateKey).toString('base64')};
}
const release={draft:false,prerelease:false,tag_name:'v'+latest,assets:[{id:1,name:manifestName},{id:2,name:manifest.asset}]};
async function fixture(t,settings={}){
  const dir=await mkdtemp(path.join(tmpdir(),'salmon-desktop-test-'));
  const f={tasks:{},account:{},settings,calls:[],applied:[],release,body:file,signature:envelope(manifest),
    store:{directory:path.join(dir,'data'),get:(key,defaultValue)=>settings[key]??defaultValue,set:(k,v)=>{settings[k]=v}},
    path:path.join(dir,'updates','setup.exe')};
  const client=desktopRelease({key:publicKey,transport:async(url,{headers})=>{
    assert.equal(url.hostname,'api.github.com');
    assert.equal(headers.Authorization,undefined);
    const route=url.pathname.split('/').at(-1);
    f.calls.push(route);
    if(route==='latest')return Response.json(f.release);
    if(route==='1')return Response.json(f.signature);
    if(route==='2')return new Response(f.body);
    throw Error('unexpected');
  }});
  f.updater=desktopUpdates({...f,client,apply:hash=>f.applied.push(hash),writesPending:()=>f.writing});
  f.status=()=>f.updater.request('status');
  f.act=async(action,body={})=>{
    assert.equal(f.updater.request(action,body).accepted,true);
    await f.updater.ready();
    return f.status();
  };
  t.after(async()=>{await f.updater.close();await rm(dir,{recursive:true,force:true})});
  return f;
}
test('signed Windows manifest binds exact platform, repository, version, size, name and digest',()=>{
  assert.deepEqual(validateSetup(envelope(manifest),publicKey,latest),manifest);
  for(const patch of [{platform:'linux/amd64'},{repository:'other'},{version:'0.0.1'},{asset:'../setup.exe'},
    {dataFormat:2},{bytes:0},{bytes:1e10},{sha256:'fake'}]){
    assert.throws(()=>validateSetup(envelope({...manifest,...patch}),publicKey,latest),/invalid_manifest/);
  }
  assert.throws(()=>validateSetup({...envelope(manifest),payload:'AA=='},publicKey,latest),/invalid_signature/);
});
test('default desktop check is notice-only, click rechecks before download and waits for all writers',async t=>{
  const f=await fixture(t);
  assert.equal(f.status().automatic,false);
  assert.equal((await f.act('check')).phase,'available');
  assert.deepEqual(f.calls,['latest','1']);
  assert.equal(f.updater.request('install',{version:'1.1.1'}).accepted,false);
  f.tasks.active=true;
  assert.equal((await f.act('install',{version:latest})).phase,'waiting');
  assert.deepEqual(f.calls,['latest','1','latest','1','2']);
  assert.deepEqual(await readFile(f.path),file);
  f.tasks.active=false;f.tasks.authBusy=true;f.updater.tick();
  f.tasks.authBusy=false;f.account.pending={};f.updater.tick();
  f.account.pending=null;f.writing=true;f.updater.tick();
  assert.deepEqual(f.applied,[]);
  f.writing=false;f.updater.tick();f.updater.tick();
  assert.deepEqual(f.applied,[manifest.sha256]);
  assert.equal(f.tasks.updateLocked,true);
  assert.equal(f.settings.desktopPending,latest);
  assert.equal(f.updater.request('cancel-install').accepted,false);
});
test('fully automatic mode persists and can cancel a verified update while waiting',async t=>{
  const f=await fixture(t);
  assert.equal(f.updater.request('preferences',{automatic:'true'}).accepted,false);
  await f.act('preferences',{automatic:true});
  assert.equal(f.settings.desktopAutomatic,true);
  f.account.pending={};
  assert.equal((await f.act('check')).phase,'waiting');
  assert.equal((await f.act('cancel-install')).phase,'cancelled');
  f.account.pending=null;f.updater.tick();
  assert.deepEqual(f.applied,[]);
  await assert.rejects(stat(f.path),{code:'ENOENT'});
  assert.equal((await f.act('check')).phase,'installing');
});
test('tray scheduler checks without a web page, allows cancelling, then waits for the next interval',async t=>{
  const f=await fixture(t);
  t.mock.timers.enable({apis:['Date','setTimeout','setInterval']});
  f.updater.start();
  t.mock.timers.tick(10000);
  await f.updater.ready();
  assert.equal(f.status().phase,'available');
  assert.deepEqual(f.calls,['latest','1']);
  f.tasks.active=true;
  await f.act('preferences',{automatic:true});
  await f.act('cancel-install');
  f.tasks.active=false;
  t.mock.timers.tick(60000);
  assert.equal(f.status().phase,'cancelled');
  t.mock.timers.tick(12*3600000);
  await f.updater.ready();
  assert.deepEqual(f.applied,[manifest.sha256]);
});
test('no automatic retry loop after rollback and successful startup clears pending marker',async t=>{
  const f=await fixture(t,{desktopAutomatic:true,desktopPending:latest});
  assert.equal(f.status().failure,'install');
  assert.equal((await f.act('check')).failure,'install');
  assert.deepEqual(f.applied,[]);
  assert.equal((await f.act('install',{version:latest})).phase,'installing');
  const ok=await fixture(t,{desktopPending:version});
  assert.equal(ok.status().phase,'success');
  assert.equal(ok.settings.desktopPending,null);
});
test('a newer release replacing the selected version requires a fresh click and cannot start a parallel check',async t=>{
  const f=await fixture(t);
  await f.act('check');
  const next='990.0.2',asset=setupName(next);
  f.release={...release,tag_name:'v'+next,assets:[release.assets[0],{name:asset,id:2}]};
  f.signature=envelope({...manifest,version:next,asset});
  const checking=f.act('install',{version:latest});
  assert.equal(f.updater.request('check').accepted,false);
  assert.equal((await checking).latest,next);
  assert.equal(f.status().phase,'available');
  assert.deepEqual(f.applied,[]);
  assert.ok(!f.calls.includes('2'));
});
test('desktop control routes require CSRF and do not accept arbitrary install parameters',async t=>{
  const {createApp}=await import('../server/main.js');
  const directory=await mkdtemp(path.join(tmpdir(),'salmon-api-'));
  const app=await createApp({directory,desktopFactory:ctx=>desktopUpdates({...ctx,apply:()=>assert.fail('unexpected install')})});
  t.after(async()=>{await app.close();await rm(directory,{recursive:true,force:true})});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const api=path=>'http://127.0.0.1:'+app.server.address().port+'/api/'+path;
  const {csrf}=await (await fetch(api('status'))).json();
  const post=(action,token,body)=>fetch(api('update/'+action),{method:'POST',headers:{'Content-Type':'application/json','X-Salmon-CSRF':token},body:JSON.stringify(body)});
  assert.equal((await post('preferences','wrong',{automatic:true})).status,403);
  assert.equal((await (await post('install',csrf,{version:latest,url:'http://localhost/',sha256:manifest.sha256})).json()).accepted,false);
  assert.equal((await post('preferences',csrf,{automatic:true})).status,202);
  assert.equal((await (await fetch(api('update/status'))).json()).automatic,true);
  assert.equal(app.store.get('desktopAutomatic'),true);
});
test('altered files, altered signatures, drafts, prereleases and downgrades cannot install',async t=>{
  const f=await fixture(t,{desktopAutomatic:true});
  for(const patch of [{draft:true},{prerelease:true},{tag_name:'v1.0.1-beta'},{assets:[]}]){
    f.release={...release,...patch};
    assert.equal((await f.act('check')).failure,'verification');
  }
  for(const tag_name of ['v0.0.0','v'+version]){
    f.release={...release,tag_name};
    assert.equal((await f.act('check')).phase,'current');
  }
  f.release=release;f.signature={...envelope(manifest),signature:'AA=='};
  assert.equal((await f.act('check')).failure,'verification');
  f.signature=envelope(manifest);
  for(const body of [Buffer.alloc(file.length),file.subarray(1)]){
    f.body=body;
    assert.equal((await f.act('check')).failure,'verification');
    await assert.rejects(stat(f.path),{code:'ENOENT'});
    await assert.rejects(stat(f.path+'.part'),{code:'ENOENT'});
  }
  assert.deepEqual(f.applied,[]);
});
