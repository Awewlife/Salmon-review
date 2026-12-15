import path from 'node:path';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {classify,messages} from './errors.js';
import {retryDeadline} from './rate-limit.js';
const RETRY_MINUTES=[5,15,30];
const CAREER_MAX_AGE=24*60*60*1000;
const temporary=code=>code==='network'||code==='interrupted';
export function workerCall(input,onEvent=()=>{},timeoutMs=15*60*1000){
  return new Promise((resolve,reject)=>{
    const child=fork(fileURLToPath(new URL('./worker.js',import.meta.url)),[],{execArgv:[],stdio:['ignore','ignore','ignore','ipc'],env:{...process.env,DEBUG:'',NODE_OPTIONS:''}});
    let finished=false;
    const finish=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);child.kill();error?reject(error):resolve(value)};
    const timer=setTimeout(()=>finish(new Error('interrupted')),timeoutMs);
    child.on('message',async message=>{
      if(message.type==='result')return finish(null,message.value);
      if(message.type==='error')return finish(Object.assign(new Error(message.value.code),message.value));
      try{await onEvent(message.type,message.value);if(child.connected)child.send({type:'ack',seq:message.seq})}
      catch(error){finish(error)}
    });
    child.on('error',()=>finish(new Error('internal')));
    child.on('exit',()=>finish(new Error('interrupted')));
    child.send({type:'start',value:input});
  });
}
export class Tasks{
  constructor(store,account,runner=workerCall){this.store=store;this.account=account;this.runner=runner;this.active=false;this.authBusy=false;this.timer=null}
  retryTimes(last=this.store.db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 1').get()){
    const nextAttempt=this.store.get('nextAttempt',0);
    // Older installations have only nextAttempt; keep explicit rate limits,
    // but let an already-failed network request use the new manual policy.
    const rateLimitedUntil=this.store.get('rateLimitedUntil',last?.error==='rate_limited'?nextAttempt:0);
    const legacyManual=temporary(last?.error)&&last?.finished?Date.parse(last.finished)+5000:nextAttempt;
    return {nextAttempt:Math.max(nextAttempt,rateLimitedUntil),manualNextAttempt:Math.max(this.store.get('manualNextAttempt',legacyManual),rateLimitedUntil),rateLimitedUntil};
  }
  reconnected(){
    const {rateLimitedUntil}=this.retryTimes();
    this.store.set('rateLimitedUntil',rateLimitedUntil);this.store.set('paused',null);this.store.set('failures',0);
    this.store.set('renewalFailedRun',null);
    this.store.set('nextAttempt',rateLimitedUntil);this.store.set('manualNextAttempt',rateLimitedUntil);
  }
  status(){
    const last=this.store.db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 1').get()??null;
    const autoMinutes=this.store.get('autoMinutes',0),paused=this.store.get('paused',null);
    const retry=this.retryTimes(last);
    if(last?.state==='success'&&this.store.get('renewalFailedRun')===last.id)last.renewalFailed=true;
    // The first three recovery attempts use their own deadlines, even on a
    // two-hour schedule. A prolonged outage returns to the configured cadence.
    const recovering=temporary(last?.error)&&this.store.get('failures',0)<=RETRY_MINUTES.length;
    const scheduled=last&&!recovering?Date.parse(last.started)+autoMinutes*60000:0;
    const automaticAt=autoMinutes&&!paused?Math.max(scheduled,retry.nextAttempt):null;
    return {active:this.active,last,lastSuccess:this.store.get('lastSuccess'),...retry,autoMinutes,paused,automaticAt};
  }
  deferRateLimit(error){
    const until=Math.max(this.retryTimes().rateLimitedUntil,retryDeadline(error));
    for(const key of ['rateLimitedUntil','nextAttempt','manualNextAttempt','careerNextAttempt'])this.store.set(key,until);
    return until;
  }
  start({automatic=false}={}){
    if(this.active||this.authBusy||this.updateLocked)throw new Error('busy');
    if(!this.account.read()||this.store.get('paused')==='auth_required')throw new Error('auth_required');
    if(automatic&&this.store.get('paused'))throw new Error(this.store.get('paused'));
    const retry=this.retryTimes();
    if(Date.now()<(automatic?retry.nextAttempt:retry.manualNextAttempt))throw new Error('cooldown');
    this.store.set('rateLimitedUntil',retry.rateLimitedUntil);
    this.active=true;
    const id=Number(this.store.db.prepare("INSERT INTO runs(kind,state,started) VALUES('sync','running',?)").run(new Date().toISOString()).lastInsertRowid);
    this.store.set('nextAttempt',Date.now()+60000);this.store.set('manualNextAttempt',Date.now()+5000);this.store.set('paused',null);
    this.completion=this.run(id);return {id};
  }
  async run(id){
    let summary=null,added=false;
    try{
      const result=await this.runner({action:'sync',credentials:this.account.read(),exportDirectory:path.join(this.store.directory,'exports'),known:this.store.db.prepare('SELECT id FROM records').all().map(r=>r.id)},(type,value)=>{
        if(type==='summary')summary=value;
        if(type==='record'){
          const result=this.store.import(summary?[summary,value]:[value]);
          // A partial download can add jobs before a failed run. Do not lose
          // the pending refresh if the resumed sync itself adds nothing.
          if(result.added&&!added){this.store.set('careerPending',true);added=true}
          this.store.db.prepare('UPDATE runs SET added=added+? WHERE id=?').run(result.added,id);
        }
        if(type==='progress')this.store.db.prepare('UPDATE runs SET done=?,total=? WHERE id=?').run(value.done,value.total,id);
      });
      if(summary)this.store.import([summary]);
      if(result?.renewalFailed){
        const ids=summary?.result.historyGroups.nodes.flatMap(group=>group.historyDetails.nodes.map(job=>job.id));
        if(!ids?.length||!ids.every(job=>this.store.has(job)))throw new Error('network');
        this.store.set('renewalFailedRun',id);
      }else if(result?.total!==0&&this.careerDue())await this.updateCareer().catch(()=>{});
      this.store.db.prepare("UPDATE runs SET state='success',finished=? WHERE id=?").run(new Date().toISOString(),id);
      this.store.set('lastSuccess',new Date().toISOString());this.store.set('failures',0);
      this.store.set('manualNextAttempt',Date.now()+5000);
    }catch(error){
      const code=classify(error),failures=temporary(code)?this.store.get('failures',0)+1:0;
      this.store.set('failures',failures);
      this.store.db.prepare("UPDATE runs SET state='failed',finished=?,error=? WHERE id=?").run(new Date().toISOString(),code,id);
      if(code==='rate_limited')this.deferRateLimit(error);
      else{
        const regular=failures>RETRY_MINUTES.length?this.store.get('autoMinutes',0):0;
        const wait=(RETRY_MINUTES[failures-1]??(regular||5))*60000;
        this.store.set('nextAttempt',Date.now()+wait);
        this.store.set('manualNextAttempt',Date.now()+(temporary(code)||code==='auth_required'?5000:wait));
      }
      if(!temporary(code)&&code!=='rate_limited')this.store.set('paused',code);
      console.warn(JSON.stringify({event:'sync_failed',id,code,message:messages[code]}));
    }finally{this.active=false}
  }
  careerDue(){
    if(Date.now()<this.store.get('careerNextAttempt',0))return false;
    const updated=Date.parse(this.store.get('career')?.updatedAt);
    return this.store.get('careerPending',false)||!Number.isFinite(updated)||Date.now()-updated>=CAREER_MAX_AGE;
  }
  async updateCareer(){
    try{
      const value=await this.runner({action:'career',credentials:this.account.read()},()=>{},90000);
      // Older injected sync runners do not implement this action.
      if(!value?.format)throw new Error('upstream');
      this.store.saveCareer(value);this.store.set('careerPending',false);return this.store.career();
    }catch(error){const code=classify(error);this.store.set('careerError',{code,message:code==='upstream'?'官方生涯纪录获取失败，请稍后重试。':messages[code],at:new Date().toISOString()});if(code==='rate_limited')this.deferRateLimit(error);throw error}
  }
  async refreshCareer(){
    if(this.active||this.authBusy||this.updateLocked||this.account.pending)throw new Error('busy');
    if(!this.account.read())throw new Error('auth_required');
    if(Date.now()<Math.max(this.store.get('careerNextAttempt',0),this.retryTimes().rateLimitedUntil))throw new Error('cooldown');
    this.active=true;this.store.set('careerNextAttempt',Date.now()+30000);
    this.completion=this.updateCareer();
    try{return await this.completion}finally{this.active=false}
  }
  tick(){
    if(this.active||this.authBusy||this.updateLocked||this.account.pending)return;
    const {automaticAt}=this.status();
    if(automaticAt!==null&&Date.now()>=automaticAt){
      try{this.start({automatic:true})}catch(error){if(['auth_required'].includes(classify(error)))this.store.set('paused',classify(error))}
    }
  }
  schedule(){this.timer=setInterval(()=>this.tick(),15000);this.timer.unref()}
  stop(){clearInterval(this.timer)}
}
