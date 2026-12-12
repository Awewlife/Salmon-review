import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile,mkdir,symlink,stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {validateManifest,compareVersions,repository,downloadImage,githubFetch,verifyAccess,releaseClient,manifestFor,latestRelease} from '../server/updater/release.js';
import {candidateConfig,sameProjectApp} from '../server/updater/docker.js';
import {Updater} from '../server/updater/service.js';
import {updateJobCounts} from '../server/update-client.js';
import {backupData,treeHash,inspectTree} from '../server/updater/files.js';
import {runtimePlatform,manifestAsset} from '../server/updater/platform.js';
const platform=runtimePlatform(),arch=platform.split('/')[1];
const manifest={format:1,updaterProtocol:1,dataFormat:1,repository,version:'0.3.6',platform,image:'salmon-review:0.3.6',commit:'a'.repeat(40),asset:`salmon-review-0.3.6-linux-${arch}.tar.gz`,bytes:100,sha256:'b'.repeat(64),imageIds:['sha256:'+'c'.repeat(64)]};
test('only authentic compatible manifests and fixed release URLs are accepted',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const envelope=m=>{const b=Buffer.from(JSON.stringify(m));return {payload:b.toString('base64'),signature:sign(null,b,privateKey).toString('base64')}};
  assert.equal(validateManifest(envelope(manifest),publicKey,'0.3.6').version,'0.3.6');
  assert.equal(validateManifest(envelope({...manifest,updaterProtocol:2}),publicKey,'0.3.6').updaterProtocol,2);
  assert.throws(()=>validateManifest({...envelope(manifest),payload:Buffer.from('{}').toString('base64')},publicKey,'0.3.6'),/invalid_signature/);
  for(const patch of [{version:'9.0.0'},{dataFormat:2},{updaterProtocol:3},{asset:'../../evil'},{image:'other:latest'},{repository:'attacker/repo'},{bytes:3*1024**3}])assert.throws(()=>validateManifest(envelope({...manifest,...patch}),publicKey,'0.3.6'));
  assert.equal(compareVersions('0.3.10','0.3.9'),1);assert.throws(()=>compareVersions('latest','0.3.5'));
});
test('both architectures require their own signed manifest and exact image asset name',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const envelope=m=>{const b=Buffer.from(JSON.stringify(m));return {payload:b.toString('base64'),signature:sign(null,b,privateKey).toString('base64')}};
  for(const arch of ['amd64','arm64']){
    const platform=`linux/${arch}`,m={...manifest,platform,asset:`salmon-review-0.3.6-linux-${arch}.tar.gz`};
    assert.equal(validateManifest(envelope(m),publicKey,m.version,platform).platform,platform);
    const other=arch==='amd64'?'linux/arm64':'linux/amd64';
    assert.throws(()=>validateManifest(envelope(m),publicKey,m.version,other),/invalid_manifest/);
    assert.throws(()=>validateManifest(envelope({...m,asset:manifest.asset+'-wrong'}),publicKey,m.version,platform),/invalid_manifest/);
  }
  assert.equal(manifestAsset(runtimePlatform('x64')),'update.json');
  assert.equal(manifestAsset(runtimePlatform('arm64')),'update-arm64.json');
  assert.throws(()=>runtimePlatform('ia32'),/invalid_manifest/);
});
test('release discovery selects only the matching architecture and never falls back to another CPU',async()=>{
  for(const platform of ['linux/amd64','linux/arm64']){
    const name=manifestAsset(platform),other=manifestAsset(platform==='linux/amd64'?'linux/arm64':'linux/amd64');
    const releases=[{tag_name:'v9.0.0',assets:[{id:90,name:other}]},{tag_name:'v0.3.6',assets:[{id:36,name}]}];
    const requests=[];
    const transport=async url=>{
      const u=String(url);requests.push(u);
      if(u.includes('/releases?'))return Response.json(releases);
      if(u.includes('/tags/'))return Response.json({draft:false,assets:[{id:36,name}]});
      return Response.json({payload:'e30=',signature:'invalid'});
    };
    await assert.rejects(latestRelease({platform,transport}),/invalid_signature/);
    assert.ok(requests.some(u=>u.endsWith('/tags/v0.3.6')));
    assert.ok(requests.some(u=>u.endsWith('/assets/36')));
    assert.ok(!requests.some(u=>u.includes('v9.0.0')));
    await assert.rejects(latestRelease({platform,transport:async()=>Response.json([releases[0]])}),/release_missing/);
  }
});
const old=()=>({Id:'old',Name:'/sample-app-1',Config:{Image:'salmon-review:0.3.5',User:'node',Env:['UPDATE_DIR=/updates'],Labels:{'org.opencontainers.image.version':'0.3.5','com.docker.compose.project':'sample','com.docker.compose.service':'app'}},Mounts:[{Type:'volume',Name:'sample_salmon-data',Destination:'/data'}],HostConfig:{PortBindings:{'8787/tcp':[{HostIp:'127.0.0.1',HostPort:'8787'}]}},NetworkSettings:{Networks:{sample_default:{Aliases:['app'],IPAddress:'172.0.0.2'}}},State:{Running:true,Status:'running'}});
test('container replacement preserves data volume, ports and isolation; rejects a different project',()=>{
  const app=old(),self={Config:{Labels:{'com.docker.compose.project':'sample'}},Mounts:app.Mounts};
  assert.equal(sameProjectApp(self,app),'sample');
  const config=candidateConfig(app,manifest,'tx');assert.deepEqual(config.HostConfig,app.HostConfig);assert.equal(config.User,'node');assert.ok(config.Env.includes('SALMON_UPDATE_TRIAL=1'));
  app.Mounts[0].Name='different';assert.throws(()=>sameProjectApp({...self,Mounts:[{Type:'volume',Name:'sample_salmon-data',Destination:'/data'}]},app));
  app.HostConfig.PortBindings['8787/tcp'][0].HostIp='0.0.0.0';assert.throws(()=>sameProjectApp(self,app));
});
async function fixture(t,{corrupt=false,failCreate=false,imageArch=arch}={}){
  const directory=await mkdtemp(path.join(os.tmpdir(),'salmon-updater-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const trace=[],app=old();let candidate=null;
  const docker={
    load:async()=>trace.push('load'),image:async()=>({Id:corrupt?'bad':manifest.imageIds[0],Os:'linux',Architecture:imageArch,Config:{Labels:{'org.opencontainers.image.revision':manifest.commit,'org.opencontainers.image.version':manifest.version}}}),
    stop:async id=>{trace.push('stop:'+id);(id==='old'?app:candidate).State.Running=false},
    rename:async(id,name)=>{trace.push('rename:'+id);app.Name='/'+name},
    create:async(name,config)=>{trace.push('create');if(failCreate)throw new Error('docker_failed');candidate={...old(),Id:'new',Config:config,Name:'/'+name};return {Id:'new'}},
    start:async id=>{trace.push('start:'+id);(id==='old'?app:candidate).State.Running=true},
    inspect:async id=>id==='old'?app:candidate,
    list:async()=>candidate?[candidate]:[],remove:async id=>trace.push('remove:'+id)
  };
  const u=new Updater({directory,docker,manifest:async()=>manifest,download:async()=>trace.push('download'),backup:async()=>trace.push('backup'),restore:async()=>trace.push('restore')});
  u.discover=async()=>app;u.appCall=async(target,endpoint)=>{trace.push(endpoint+':'+target.Id);return {version:'0.3.6',records:199,fingerprint:'same',connected:true}};
  u.info={phase:'available',available:true,latest:'0.3.6'};
  return {u,trace,directory};
}
test('Big Run and Eggstra Work preserve legacy updater counts and subsequent updates must retain both',async t=>{
  const counts=updateJobCounts([{rule:'REGULAR'},{rule:'BIG_RUN'},{rule:'BIG_RUN'},{rule:'TEAM_CONTEST'}]);
  assert.deepEqual(counts,{jobs:1,bigRunJobs:2,contestJobs:1});
  for(const [before,after,expected] of [[{jobs:1},counts,'success'],[{jobs:1,bigRunJobs:2},counts,'success'],[counts,counts,'success'],[counts,{...counts,bigRunJobs:1},'failed'],[counts,{...counts,contestJobs:0},'failed']]){
    const {u,trace}=await fixture(t),call=u.appCall;
    u.attempts=1;
    u.appCall=async(target,endpoint)=>({...await call(target,endpoint),...(target.Id==='old'?before:after)});
    await u.install(manifest.version);await u.completion;
    assert.equal(u.info.phase,expected);assert.equal(trace.includes('restore'),expected==='failed');
  }
});
test('download/image validation failure never stops old app or writes its data',async t=>{
  const {u,trace}=await fixture(t,{corrupt:true});await u.install('0.3.6');await u.completion;
  assert.deepEqual(trace,['download','load']);assert.equal(u.info.phase,'failed');
});
test('foreign CPU manifests fail before download and foreign images fail before stopping the app',async t=>{
  const other=arch==='amd64'?'arm64':'amd64';
  const first=await fixture(t);first.u.manifest=async()=>({...manifest,platform:`linux/${other}`});
  await first.u.install(manifest.version);await first.u.completion;
  assert.deepEqual(first.trace,[]);assert.equal(first.u.info.phase,'failed');
  const second=await fixture(t,{imageArch:other});await second.u.install(manifest.version);await second.u.completion;
  assert.deepEqual(second.trace,['download','load']);assert.equal(second.u.info.phase,'failed');
});
test('failed replacement restores backup and old app; no volume is removed',async t=>{
  const {u,trace,directory}=await fixture(t,{failCreate:true});await u.install('0.3.6');await u.completion;
  assert.ok(trace.indexOf('backup')<trace.indexOf('create'));assert.ok(trace.includes('restore'));assert.ok(trace.includes('start:old'));assert.equal(u.info.phase,'failed');
  await assert.rejects(readFile(path.join(directory,'transaction.json')),/ENOENT/);
});
test('a concurrent install and an unselected version cannot enqueue an update',async t=>{
  const {u}=await fixture(t);await assert.rejects(u.install('9.0.0'),/no_update/);u.busy=true;await assert.rejects(u.install('0.3.6'),/busy/);
});
test('offline backup preserves all bytes and rejects linked files outside the data directory',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'salmon-backup-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const data=path.join(root,'data'),backup=path.join(root,'backup');await mkdir(data);await mkdir(path.join(data,'nested'));
  await writeFile(path.join(data,'nested','secret'),'fixture-only');await backupData(data,backup);assert.equal(await treeHash(data),await treeHash(backup));
  await writeFile(path.join(backup,'nested','secret'),'changed-byte');assert.notEqual(await treeHash(data),await treeHash(backup));
  if(process.platform!=='win32'){await symlink('/etc/passwd',path.join(data,'link'));await assert.rejects(inspectTree(data),/unsafe_data_file/)}
});
test('download must match signed byte count and hash; partial or altered files never become installable',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'salmon-download-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const file=path.join(root,'image.tar.gz'),bytes=Buffer.from('test-image');
  const m={...manifest,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  await downloadImage(m,file,()=>{},async()=>new Response(bytes));assert.deepEqual(await readFile(file),bytes);
  await rm(file);
  await assert.rejects(downloadImage(m,file,()=>{},async()=>new Response('bad-image!')),/invalid_download/);
  await assert.rejects(readFile(file),/ENOENT/);await assert.rejects(readFile(file+'.part'),/ENOENT/);
});

const fixtureToken='ghp_'+'x'.repeat(36);
test('public client ignores a saved stale token and verifies the signed manifest anonymously',async()=>{
  const requests=[];
  const transport=async(url,options)=>{
    requests.push({url:String(url),...options});
    if(String(url).endsWith(repository))return Response.json({full_name:repository,private:false});
    if(String(url).includes('/tags/'))return Response.json({draft:false,assets:[{id:42,name:manifestAsset(platform)}]});
    return Response.json({payload:'e30=',signature:'invalid'});
  };
  await assert.rejects(releaseClient(()=>fixtureToken,{transport}).manifest('0.3.6'),/invalid_signature/);
  assert.equal(requests.length,3);assert.ok(requests.every(r=>!r.headers.Authorization));
});
test('private access and late anonymous rate limits can use explicitly saved credentials',async()=>{
  for(const privateRepo of [true,false]){
    const requests=[];
    const transport=async(url,options)=>{
      const u=String(url),authorized=!!options.headers.Authorization;
      requests.push({url:u,authorized});
      if(u.endsWith('/user'))return Response.json({login:'tester'});
      if(u.endsWith(repository))return privateRepo&&!authorized?new Response(null,{status:404}):Response.json({full_name:repository,private:privateRepo,permissions:{pull:true}});
      if(!authorized)return new Response(null,{status:429});
      if(u.includes('/tags/'))return Response.json({draft:false,assets:[{id:42,name:manifestAsset(platform)}]});
      if(u.includes('/assets/'))return Response.json({payload:'e30=',signature:'invalid'});
      return Response.json([]);
    };
    await assert.rejects(releaseClient(()=>fixtureToken,{transport}).manifest('0.3.6'),/invalid_signature/);
    assert.equal(requests[0].authorized,false);
    assert.ok(requests.some(r=>r.url.endsWith('/user')&&r.authorized));
    assert.ok(requests.at(-1).authorized);
  }
});
test('anonymous download follows the fixed asset API and validates image bytes',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'salmon-public-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const bytes=Buffer.from('public image'),file=path.join(root,'image');
  const m={...manifest,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const transport=async(url,options)=>{
    assert.equal(options.headers.Authorization,undefined);
    if(String(url).endsWith(repository))return Response.json({full_name:repository,private:false});
    if(String(url).includes('/tags/'))return Response.json({draft:false,assets:[{id:11,name:m.asset}]});
    if(String(url).includes('/assets/'))return new Response(null,{status:302,headers:{location:'https://release-assets.githubusercontent.com/public-image'}});
    return new Response(bytes);
  };
  await releaseClient(()=>null,{transport}).download(m,file);
  assert.deepEqual(await readFile(file),bytes);
});
test('downloads support anonymous access and strip credentials from CDN redirects',async()=>{
  let requests=[];
  const transport=async(url,options)=>{requests.push({url:String(url),...options});return requests.length===1?new Response(null,{status:302,headers:{location:'https://release-assets.githubusercontent.com/fixture'}}):new Response('image')};
  await githubFetch(`https://api.github.com/repos/${repository}/releases/assets/1`,{asset:true,transport});
  assert.ok(requests.every(r=>!r.headers.Authorization));requests=[];
  await githubFetch(`https://api.github.com/repos/${repository}/releases/assets/1`,{token:fixtureToken,asset:true,transport});
  assert.equal(requests[0].headers.Authorization,'Bearer '+fixtureToken);assert.equal(requests[0].headers.Accept,'application/octet-stream');assert.equal(requests[1].headers.Authorization,undefined);
  for(const url of ['http://api.github.com/user','https://evil.example/file','https://api.github.com/repos/other/repo/releases','https://release-assets.githubusercontent.com/direct'])await assert.rejects(githubFetch(url,{token:fixtureToken,transport}),/invalid_source/);
  const redirected=async()=>new Response(null,{status:302,headers:{location:'https://evil.example/file'}});
  await assert.rejects(githubFetch('https://api.github.com/user',{token:fixtureToken,transport:redirected}),/invalid_source/);
});
test('invalid or revoked access is distinct from rate limits and missing signed releases',async()=>{
  for(const [status,headers,error] of [[401,{},'auth_invalid'],[403,{},'access_denied'],[404,{},'access_denied'],[403,{'x-ratelimit-remaining':'0'},'release_limited'],[429,{},'release_limited']])await assert.rejects(githubFetch('https://api.github.com/user',{token:fixtureToken,transport:async()=>new Response(null,{status,headers})}),new RegExp(error));
  const transport=async url=>Response.json(String(url).endsWith('/user')?{login:'tester'}:String(url).includes('/releases')?[]:{full_name:repository,private:true,permissions:{pull:true}});
  assert.deepEqual(await verifyAccess(fixtureToken,transport),{login:'tester'});
  assert.deepEqual(await verifyAccess(fixtureToken,async url=>Response.json(String(url).endsWith('/user')?{login:'tester'}:String(url).includes('/releases')?[]:{full_name:repository,private:false})),{login:'tester'});
  await assert.rejects(verifyAccess(fixtureToken,async()=>Response.json({full_name:repository,private:true,permissions:{pull:false}})),/access_denied/);
});
test('credentials are local, private, absent from status, and removable without affecting data',async t=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'salmon-auth-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const u=new Updater({directory,verify:async token=>{if(token!==fixtureToken)throw new Error('auth_invalid');return {login:'tester'}}});
  await u.authorize(fixtureToken);
  assert.equal(JSON.parse(await readFile(path.join(directory,'github.json'),'utf8')).token,fixtureToken);
  if(process.platform!=='win32')assert.equal((await stat(path.join(directory,'github.json'))).mode&0o777,0o600);
  assert.equal(u.status().auth.login,'tester');assert.ok(!JSON.stringify(u.status()).includes(fixtureToken));assert.ok(!(await readFile(path.join(directory,'status.json'),'utf8')).includes(fixtureToken));
  await assert.rejects(u.authorize('wrong_'+'a'.repeat(30)),/auth_invalid/);assert.equal(u.credential.token,fixtureToken);
  u.busy=true;await assert.rejects(u.disconnect(),/busy/);u.busy=false;
  await u.disconnect();assert.equal(u.status().auth.connected,false);assert.equal(u.status().available,false);await assert.rejects(readFile(path.join(directory,'github.json')),/ENOENT/);
});
test('cached availability cannot bypass revoked authorization before installation',async t=>{
  const {u,trace}=await fixture(t);u.manifest=async()=>{throw new Error('access_denied')};
  await u.install('0.3.6');await u.completion;
  assert.deepEqual(trace,[]);assert.equal(u.status().auth.required,true);assert.equal(u.status().phase,'failed');assert.equal(u.status().available,false);
  await assert.rejects(releaseClient(()=>null,{transport:async()=>new Response(null,{status:404})}).manifest('0.3.6'),/auth_required/);
});

test('private manifest resolves numeric asset ID through API with octet-stream negotiation',async()=>{
  const requests=[];
  const transport=async(url,options)=>{requests.push({url:String(url),headers:options.headers});return String(url).endsWith('/releases/tags/v0.3.6')?Response.json({draft:false,assets:[{id:42,name:manifestAsset(platform),browser_download_url:'https://evil.example/ignored'}]}):Response.json({payload:'e30=',signature:'invalid'})};
  await assert.rejects(manifestFor('0.3.6',{token:fixtureToken,transport}),/invalid_signature/);
  assert.equal(requests.length,2);assert.equal(requests[0].headers.Accept,'application/vnd.github+json');assert.equal(requests[1].url,`https://api.github.com/repos/${repository}/releases/assets/42`);assert.equal(requests[1].headers.Accept,'application/octet-stream');
});

const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
test('cancel during manifest request aborts it, leaves old app untouched and permits immediate retry',async t=>{
  const {u,trace,directory}=await fixture(t),entered=deferred();
  u.manifest=async(version,{signal})=>{entered.resolve();return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))};
  await u.install('0.3.6');await entered.promise;
  assert.equal(u.status().canCancel,true);
  await u.cancelInstall();await u.completion;
  assert.equal(u.status().phase,'cancelled');assert.equal(u.status().busy,false);assert.equal(u.status().available,true);
  assert.deepEqual(trace,[]);await assert.rejects(readFile(path.join(directory,'transaction.json')),/ENOENT/);
  u.manifest=async()=>manifest;
  await u.install('0.3.6');await u.completion;
  assert.equal(u.status().phase,'success');assert.ok(trace.includes('start:new'));
});
test('cancel aborts stalled HTTP body and removes partial file before retry becomes available',async t=>{
  const {u,trace,directory}=await fixture(t),started=deferred();
  u.download=(m,file,progress,{signal})=>downloadImage(m,file,progress,async()=>githubFetch('https://api.github.com/user',{
    token:fixtureToken,signal,transport:async(url,options)=>new Response(new ReadableStream({start(controller){
      controller.enqueue(new Uint8Array([1]));options.signal.addEventListener('abort',()=>controller.error(options.signal.reason),{once:true});started.resolve();
    }}))
  }),{signal});
  await u.install('0.3.6');await started.promise;await u.cancelInstall();await u.completion;
  assert.deepEqual(trace,[]);assert.equal(u.status().phase,'cancelled');assert.equal(u.status().busy,false);
  for(const name of ['download.tar.gz','download.tar.gz.part','transaction.json'])await assert.rejects(readFile(path.join(directory,name)),/ENOENT/);
  assert.equal(JSON.parse(await readFile(path.join(directory,'status.json'),'utf8')).phase,'cancelled');
});
test('cancel at the end of download wins over image load, but installation cannot be interrupted',async t=>{
  const {u,trace}=await fixture(t),finished=deferred(),release=deferred();
  u.download=async()=>{finished.resolve();await release.promise};
  await u.install('0.3.6');await finished.promise;await u.cancelInstall();release.resolve();await u.completion;
  assert.deepEqual(trace,[]);assert.equal(u.status().phase,'cancelled');
  const loading=deferred(),loaded=deferred();u.download=async()=>{};
  u.docker.load=async()=>{loading.resolve();await loaded.promise};
  await u.install('0.3.6');await loading.promise;
  assert.equal(u.status().canCancel,false);await assert.rejects(u.cancelInstall(),/cannot_cancel/);
  loaded.resolve();await u.completion;assert.equal(u.status().phase,'success');
});

test('maintenance failure never rolls back a successful update and persists a retry warning',async t=>{
  const {u,trace}=await fixture(t);
  let calls=0;u.retention.record=async()=>{calls++};u.retention.cleanup=async()=>{throw new Error('docker unavailable')};
  await u.install('0.3.6');await u.completion;
  assert.equal(u.info.phase,'success');assert.equal(u.status().cleanup.pending,true);assert.ok(!trace.includes('restore'));
  u.retention.cleanup=async()=>({pending:false,message:''});u.releases=async()=>({manifest,notes:'',url:''});
  await u.check();assert.equal(u.status().cleanup.pending,false);assert.equal(calls,1);
});


test('repeated rollback never restores a backup after the old app has reopened for writes',async t=>{
  const {u,trace,directory}=await fixture(t);
  const journal={id:'rollbackfixture',oldId:'old',name:'sample-app-1',backupComplete:true,dataRestored:true,backup:'/updates/backups/fixture'};
  await u.recover(journal);
  assert.ok(!trace.includes('restore'));assert.ok(!trace.includes('stop:old'));assert.ok(trace.includes('cancel:old'));
  await assert.rejects(readFile(path.join(directory,'transaction.json')),/ENOENT/);
});
