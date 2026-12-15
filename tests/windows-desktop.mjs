// SPDX-License-Identifier: AGPL-3.0-or-later
// Run with the packaged node.exe on an isolated Windows test host with no tray app open.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
import {setTimeout as pause} from 'node:timers/promises';
import {fixture} from './fixtures.js';
import {checkEnglishJobSearch} from './search-languages.js';

const app=path.dirname(process.execPath);
const launcher=path.join(app,'SalmonReview.exe');
assert.equal(process.platform,'win32');
assert.ok(fs.existsSync(launcher));
const version=JSON.parse(fs.readFileSync(path.join(app,'package.json'))).version;
const local=fs.mkdtempSync(path.join(os.tmpdir(),'Salmon 测试 '));
const env={...process.env,LOCALAPPDATA:local,UPDATE_DIR:path.join(local,'no-updater')};
const data=path.join(local,'Salmon Review','data');
const options={cwd:app,env,windowsHide:true};
const guard=net.createServer(socket=>socket.destroy());
guard.listen(8791,'127.0.0.1');
await once(guard,'listening');
async function waitExit(child) {
  if(child.exitCode!==null)return child.exitCode;
  const [code]=await once(child,'exit',{signal:AbortSignal.timeout(25000)});
  return code;
}
async function request(port,resource,init={}){
  const reply=await fetch('http://127.0.0.1:'+port+resource,{...init,signal:AbortSignal.timeout(4000)});
  assert.equal(reply.status,200,resource);
  return resource.startsWith('/api/')?reply.json():reply.text();
}
try {
  const probe=spawnSync(process.execPath,['--no-warnings','server/desktop.js','--probe'],{...options,timeout:45000});
  assert.equal(probe.status,0,'Installer startup probe failed');
  assert.equal(fs.existsSync(path.join(data,'salmon.sqlite')),false);
  const {launchCli}=await import(pathToFileURL(path.join(app,'server/nxapi-cli.js')));
  const cli=launchCli(path.join(local,'profile'),['--version']);
  let output='';
  cli.stdout.on('data',chunk=>{output+=chunk;});
  cli.stderr.resume();
  assert.equal(await waitExit(cli),0);
  assert.match(output,/nxapi 1\.6\.1/);
  console.log('Packaged CLI loaded using an isolated profile');
  const child=spawn(process.execPath,['--no-warnings','server/desktop.js'],{
    ...options,env:{...env,DATA_DIR:data},stdio:['pipe','pipe','inherit']
  });
  try{
    const [msg]=await once(child.stdout,'data',{signal:AbortSignal.timeout(20000)});
    const port=Number(String(msg).match(/^READY (\d+)/)?.[1]);
    assert.ok(port>0&&port!==8791);
    const status=await request(port,'/api/status');
    assert.equal(status.version,version);
    assert.equal(status.connected,false);
    assert.equal(status.records,0);
    const update=await request(port,'/api/update/status');
    assert.equal(update.desktop,true);
    assert.equal(update.enabled,true);
    assert.equal(update.automatic,false);
    assert.match(await request(port,'/salmonid-aliases.js'),/SalmonidAliasText/);
    const dictionary=fs.readFileSync(path.join(app,'dist','salmonid-aliases.txt'),'utf8');
    fs.writeFileSync(path.join(data,'salmonid-aliases.txt'),dictionary.replace('垫肩飞鱼 =','垫肩飞鱼 = 测试别名、'));
    assert.match(await request(port,'/salmonid-aliases.js'),/测试别名/);
    const documents=['REGULAR','BIG_RUN','TEAM_CONTEST'].flatMap((rule,index)=>{
      const {record,summary}=fixture({id:'example-'+index,rule,start:'2026-09-'+(11+index*2)+'T00:00:00Z'});
      if(rule==='REGULAR'){
        record.result.coopStage.name="Marooner's Bay";
        record.result.enemyResults=[{enemy:{name:'Flyfish'},defeatCount:4,teamDefeatCount:6,popCount:7}];
        record.result.bossResult={boss:{name:'Cohozuna'},hasDefeatBoss:true};
      }
      return [summary,record];
    });
    const send=(resource,body)=>request(port,resource,{method:'POST',headers:{'Content-Type':'application/json','X-Salmon-CSRF':status.csrf},body:JSON.stringify(body)});
    await send('/api/import',{documents});
    const backup=await request(port,'/api/backup');
    assert.equal(backup.documents.length,6);
    await send('/api/restore',backup);
    const snapshot=await request(port,'/api/data');
    assert.equal(snapshot.jobs.length,3);
    const ctx=vm.createContext({window:{}});
    for(const file of ['salmonid-aliases.js','grade-chart.js','search-engine.js'])vm.runInContext(await request(port,'/'+file),ctx);
    const result=ctx.window.SalmonSearchEngine.search('我杀怪最多的是哪一场',snapshot,snapshot.jobs[0].shift);
    assert.ok(result.groups?.length===2||result.items?.length>0);
    const job=snapshot.jobs.find(j=>j.rule==='REGULAR');
    checkEnglishJobSearch(ctx.window.SalmonSearchEngine,snapshot,job.shift,job.id);
    assert.equal(ctx.window.SalmonSearchEngine.search('杀测试别名最多的一场',snapshot,job.shift).items[0]?.value,4);
    assert.match(await request(port,'/'),/search-dialog/);
    console.log('Port fallback, empty startup, import, restore and three-mode search passed');
  }finally{
    child.stdin.end();
    assert.equal(await waitExit(child),0);
  }
  assert.ok(fs.existsSync(path.join(data,'salmon.sqlite')));
  await new Promise(resolve=>guard.close(resolve));
  const host=spawn(launcher,['--no-browser'],options);
  try{
    let status;
    for(let i=0;i<100 && host.exitCode===null;++i){
      try {status=await request(8791,'/api/status');break;} catch {await pause(200);}
    }
    assert.equal(host.exitCode,null,'Launcher exited before ready');
    assert.equal(status?.records,3);
    assert.equal(status.version,version);
    assert.equal(spawnSync(launcher,['--no-browser'],{...options,timeout:5000}).status,0);
    assert.equal((await request(8791,'/api/status')).csrf,status.csrf);
  }finally{
    if(host.exitCode===null){
      assert.equal(spawnSync(launcher,['--exit'],{...options,timeout:5000}).status,0);
      assert.equal(await waitExit(host),0);
    }
  }
  console.log('Tray launcher, restart, persisted data, single instance and exit passed');
}finally{
  if(guard.listening)guard.close();
  fs.rmSync(local,{recursive:true,force:true,maxRetries:3});
}
