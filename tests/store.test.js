import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {Store} from '../server/store.js';
import {safeAssetUrl} from '../server/normalize.js';
import {fixture} from './fixtures.js';
function setup(t){const dir=mkdtempSync(path.join(os.tmpdir(),'salmon-test-'));const store=new Store(dir);t.after(()=>{try{store.close()}catch{};rmSync(dir,{recursive:true,force:true})});return {store,dir}}
const context={window:{}};vm.createContext(context);vm.runInContext(readFileSync(new URL('../dist/metrics.js',import.meta.url),'utf8'),context);const metrics=context.window.SalmonStats;
test('empty store, orphan import, summary arrival, deduplication and restart',t=>{
  const {store,dir}=setup(t),f=fixture();assert.equal(store.snapshot().jobs.length,0);
  store.import([f.record]);assert.equal(store.snapshot().archived,1);assert.equal(store.snapshot().jobs.length,0);
  store.import([f.summary]);let d=store.snapshot();assert.equal(d.jobs.length,1);assert.equal(d.shifts[0].complete,true);assert.equal(d.jobs[0].kills,46);
  assert.equal(store.import([f.record]).skipped,1);store.close();const reopened=new Store(dir);assert.equal(reopened.snapshot().jobs.length,1);reopened.close();
});
test('old shifts persist when a new summary arrives; same day rules have separate identities',t=>{
  const {store}=setup(t),a=fixture(),b=fixture({id:'match-2',start:'2026-09-21T00:00:00Z'});store.import([a.record,a.summary]);store.import([b.record,b.summary]);assert.equal(store.snapshot().shifts.length,2);
  const contest=fixture({id:'contest',rule:'TEAM_CONTEST'});store.import([contest.record,contest.summary]);assert.equal(store.snapshot().jobs.length,3);assert.equal(store.snapshot().shifts.length,3);
});
test('archived Big Run jobs appear in their own shift, with EX-WAVE separate from the three main waves',t=>{
  const {store,dir}=setup(t),regular=fixture(),big=fixture({id:'big',rule:'BIG_RUN'});
  const raw=big.record.result;
  raw.rule='BIG_RUN';raw.coopStage.name='海女美术大学';
  raw.waveResults.push({waveNumber:4,waterLevel:0,deliverNorm:null,teamDeliverCount:null,specialWeapons:[]});
  raw.bossResult={boss:{name:'头目联合'},hasDefeatBoss:false};
  store.import([regular.record,regular.summary,big.record]);
  assert.equal(store.snapshot().jobs.length,1);
  store.import([big.summary]);
  const backup=store.backup();store.close();
  const reopened=new Store(dir);
  try{
    const {shifts,jobs,chartJobs,excluded}=reopened.snapshot();
    assert.equal(shifts.length,2);assert.equal(jobs.length,2);assert.equal(excluded.length,0);
    const s=shifts.find(s=>s.rule==='BIG_RUN'),job=jobs.find(j=>j.shift===s.id);
    assert.equal(s.stage.name,'海女美术大学');assert.equal(s.loaded,1);assert.equal(s.complete,true);
    assert.equal(job.rule,'BIG_RUN');assert.equal(job.clear,true);assert.equal(job.king.clear,false);
    assert.equal(job.waves.length,4);assert.equal(job.eggs,90);assert.equal(metrics.passedWaves(job),3);
    assert.equal(chartJobs.filter(j=>j.shift===s.id).length,1);
    assert.deepEqual(reopened.backup().documents,backup.documents);
  }finally{reopened.close()}
});
test('Eggstra Work scores five waves, supports early failures and keeps interruptions off the scoreboard',t=>{
  const {store}=setup(t);
  const jobs=[0,1,2,3,4,5].map(failedWave=>fixture({id:'contest-'+failedWave,rule:'TEAM_CONTEST',failedWave}));
  const [stop,short,extra,duplicate]=['stop','short','extra','duplicate'].map(id=>fixture({id,rule:'TEAM_CONTEST'}));
  stop.record.result.resultWave=-1;stop.record.result.waveResults=[];
  short.record.result.waveResults.pop();
  extra.record.result.waveResults.push({...extra.record.result.waveResults[4],waveNumber:6});
  duplicate.record.result.waveResults[4].waveNumber=4;
  const all=[...jobs,stop,short,extra,duplicate];
  for(const {record:{result}} of all){result.afterGrade=null;result.afterGradePoint=null}
  const group=jobs[0].summary.result.historyGroups.nodes[0];
  group.historyDetails.nodes=all.map(f=>({id:f.record.result.id}));group.playCount=all.length-1;
  store.import([jobs[0].summary,...all.map(f=>f.record)]);
  const {jobs:valid,chartJobs,shifts,excluded}=store.snapshot(),s=shifts[0];
  assert.deepEqual([shifts.length,s.rule,s.loaded,s.interrupted,s.excluded],[1,'TEAM_CONTEST',6,1,3]);
  assert.equal(chartJobs.length,7);
  assert.equal(chartJobs.filter(j=>j.interrupted&&j.eggs===null).length,1);
  assert.equal(excluded.length,4);
  assert.ok(excluded.every(j=>j.shift===s.id));
  assert.equal(excluded.filter(j=>j.reasons.includes('波次字段不完整')).length,3);
  for(const job of valid){
    const waves=job.clear?5:job.failedWave;
    assert.equal(job.waves.length,waves);
    assert.equal(job.eggs,waves*30);
    assert.equal(metrics.passedWaves(job),job.clear?5:waves-1);
    assert.equal(metrics.unusedSpecials(job,job.players[0]),null);
  }
  assert.equal(valid.filter(j=>j.clear).length,1);
});

test('Big Run keeps interruptions on the timeline and rejects incomplete results and unknown modes',t=>{
  const {store}=setup(t);
  const big=fixture({id:'big-1',rule:'BIG_RUN',failedWave:2}),stop=fixture({id:'big-2'}),bad=fixture({id:'big-3'});
  stop.record.result.resultWave=-1;stop.record.result.waveResults=[];
  delete bad.record.result.dangerRate;
  const group=big.summary.result.historyGroups.nodes[0];
  group.historyDetails.nodes=[bad,stop,big].map(f=>({id:f.record.result.id}));group.playCount=2;
  const other=fixture({id:'other',rule:'UNKNOWN'});
  store.import([big.summary,big.record,stop.record,bad.record,other.summary,other.record]);
  const {jobs,chartJobs,shifts,excluded}=store.snapshot(),s=shifts[0];
  assert.equal(shifts.length,1);assert.equal(jobs.length,1);assert.equal(excluded.length,3);
  assert.deepEqual([s.saved,s.loaded,s.interrupted,s.excluded,s.complete],[2,1,1,1,true]);
  assert.equal(metrics.passedWaves(jobs[0]),1);
  assert.equal(metrics.unusedSpecials(jobs[0],jobs[0].players[0]).remaining,1);
  assert.equal(chartJobs.length,2);assert.equal(chartJobs[1].interrupted,true);
  assert.equal(chartJobs[1].eggs,null);assert.equal(chartJobs[1].continuousWithPrevious,true);
});
test('atomic import rejects mixed accounts, invalid player IDs and credential files',t=>{
  const {store}=setup(t),a=fixture(),b=fixture({id:'another',owner:'other'});assert.throws(()=>store.import([a.record,b.record]),/account_mismatch/);assert.equal(store.snapshot().archived,0);
  store.import([a.record]);assert.throws(()=>store.import([b.record]),/account_mismatch/);
  const broken=fixture({id:'broken'});delete broken.record.result.memberResults[0].player.id;assert.throws(()=>store.import([broken.record]),/invalid_record/);assert.equal(store.snapshot().archived,1);
  assert.throws(()=>store.import([{result:{session_token:'test-secret'}}]),/credentials_in_import/);
});
test('missing statistics are excluded, never treated as zero',t=>{
  const {store}=setup(t),f=fixture();delete f.record.result.myResult.defeatEnemyCount;store.import([f.record,f.summary]);assert.equal(store.snapshot().archived,1);assert.equal(store.snapshot().jobs.length,0);assert.match(store.snapshot().excluded[0].reasons.join(','),/不完整/);
});
test('duplicate waves and missing hazard cannot silently contribute to totals',t=>{
  const {store}=setup(t),a=fixture({id:'bad-wave'}),b=fixture({id:'bad-hazard'});a.record.result.waveResults.push(a.record.result.waveResults[0]);delete b.record.result.dangerRate;store.import([a.record,a.summary,b.record,b.summary]);assert.equal(store.snapshot().archived,2);assert.equal(store.snapshot().jobs.length,0);
});
test('backup roundtrip preserves raw fields, no credentials, idempotent restore',t=>{
  const {store}=setup(t),f=fixture();store.import([f.record,f.summary]);const backup=store.backup();const other=setup(t).store;other.restore(backup);assert.deepEqual(other.backup().documents,backup.documents);assert.equal(other.restore(backup).added,0);assert.equal(JSON.stringify(backup).includes('session_token'),false);
});
test('failed waves and remaining specials; clear including failed king never tagged',t=>{
  const {store}=setup(t);for(const wave of [1,2,3]){const f=fixture({id:'wave-'+wave,failedWave:wave});store.import([f.record,f.summary])}
  const jobs=store.snapshot().jobs;for(const j of jobs){assert.equal(metrics.passedWaves(j),j.failedWave-1);assert.equal(metrics.unusedSpecials(j,j.players[0]).remaining,1)}
  const j=structuredClone(jobs[0]);j.clear=true;assert.equal(metrics.unusedSpecials(j,j.players[0]),null);j.clear=false;j.waves.push({number:4,specials:[j.players[0].special]});assert.equal(metrics.unusedSpecials(j,j.players[0]).remaining,1);
  j.waves[0].specials.push(j.players[0].special);assert.equal(metrics.unusedSpecials(j,j.players[0]),null);
  j.players[1].special.weaponId=j.players[0].special.weaponId;assert.equal(metrics.unusedSpecials(j,j.players[0]),null);
});
test('same nicknames remain distinct; rename retains identity; absent matches break lines',()=>{
  const jobs=[['a','b'],['a'],['a','b']].map((ids,i)=>({time:String(i),continuousWithPrevious:i>0,players:ids.map(key=>({key,name:i===2?'新名字':'同名',me:false,kills:1}))}));
  assert.equal(metrics.suspectedTeammates(jobs).length,1);assert.equal(metrics.suspectedTeammates(jobs)[0].key,'a');assert.equal(metrics.segments(jobs,'b','kills').length,2);assert.equal(metrics.killAverage([],true).value,null);
});
test('asset URL allowlist',()=>{
  assert.equal(safeAssetUrl('http://127.0.0.1/test'),null);assert.equal(safeAssetUrl('https://cdn.nintendo.net.attacker.com/test'),null);assert.equal(safeAssetUrl('https://cdn.nintendo.net:444/test'),null);assert.equal(safeAssetUrl('https://cdn.nintendo.net/test'),'https://cdn.nintendo.net/test');
});

test('199-match snapshots deduplicate image writes and unchanged reads stay read-only across restart',t=>{
  const {store,dir}=setup(t),documents=[];
  const addImages=value=>{if(!value||typeof value!=='object')return;for(const child of Object.values(value))addImages(child);if(typeof value.name==='string')value.image={url:'https://cdn.nintendo.net/shared-test.png'}};
  for(let i=0;i<199;i++){const f=fixture({id:'images-'+i});addImages(f.record);documents.push(f.record,f.summary)}
  store.import(documents);const original=store.backup().documents;
  const changes=()=>store.db.prepare('SELECT total_changes() AS n').get().n;
  let before=changes();const first=store.snapshot();
  assert.equal(first.jobs.length,199);assert.equal(changes()-before,1);
  const image=first.jobs[0].stage.image;assert.match(image,/^\/assets\/[a-f0-9]{64}$/);
  assert.equal(store.db.prepare('SELECT url FROM assets WHERE id=?').get(image.split('/').at(-1)).url,'https://cdn.nintendo.net/shared-test.png');
  before=changes();const second=store.snapshot();assert.equal(changes()-before,0);
  assert.deepEqual({...second,generated:null},{...first,generated:null});
  assert.deepEqual(store.backup().documents,original);
  store.close();const reopened=new Store(dir);
  try{const n=reopened.db.prepare('SELECT total_changes() AS n').get().n;assert.equal(reopened.snapshot().jobs.length,199);assert.equal(reopened.db.prepare('SELECT total_changes() AS n').get().n,n)}finally{reopened.close()}
});

test('asset URL refresh keeps stable image paths and batch failure rolls back all changes',t=>{
  const {store}=setup(t),first=fixture(),second=fixture({id:'newer-image'});
  first.record.result.coopStage.image={url:'https://cdn.nintendo.net/stage.png?v=1'};
  second.record.result.playedTime='2026-09-19T02:00:00Z';
  second.record.result.coopStage.image={url:'https://cdn.nintendo.net/stage.png?v=2'};
  store.import([first.record,first.summary]);const image=store.snapshot().jobs[0].stage.image;
  store.import([second.record,second.summary]);const data=store.snapshot();
  assert.equal(data.jobs[1].stage.image,image);
  assert.equal(store.db.prepare('SELECT url FROM assets WHERE id=?').get(image.split('/').at(-1)).url,'https://cdn.nintendo.net/stage.png?v=2');
  const before=store.db.prepare('SELECT * FROM assets').all();
  store.db.exec("CREATE TRIGGER fail_asset BEFORE INSERT ON assets WHEN NEW.id='reject' BEGIN SELECT RAISE(ABORT,'fixture_failure'); END");
  assert.throws(()=>store.saveAssets(new Map([['first','https://cdn.nintendo.net/new.png'],['reject','https://cdn.nintendo.net/reject.png']])),/fixture_failure/);
  assert.deepEqual(store.db.prepare('SELECT * FROM assets').all(),before);
  store.db.exec('DROP TRIGGER fail_asset');assert.equal(store.snapshot().jobs.length,2);
});
