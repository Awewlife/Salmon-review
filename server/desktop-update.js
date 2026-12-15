import {readFile,mkdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {compareVersions,repository,smallJSON,signedPayload,downloadImage,githubFetch} from './updater/release.js';
import {version} from './version.js';

const api=`https://api.github.com/repos/${repository}/releases`;
const stable=/^v(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
export const manifestName='update-windows-x64.json';
export const setupName=v=>`SalmonReview-v${v}-windows-x64-setup.exe`;
export function validateSetup(envelope,key,expected){
  const m=signedPayload(envelope,key);
  if(m?.format!==1||m.platform!=='windows-x64'||m.repository!==repository||m.dataFormat!==1||
    m.version!==expected||!stable.test('v'+expected)||m.asset!==setupName(expected)||
    !Number.isSafeInteger(m.bytes)||m.bytes<1||m.bytes>256*1024**2||
    typeof m.sha256!=='string'||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('invalid_manifest');
  return m;
}
function asset(release,name){
  const items=release.assets?.filter(a=>a.name===name)??[];
  if(items.length!==1||!Number.isSafeInteger(items[0].id)||items[0].id<1)throw Error('release_missing');
  return api+'/assets/'+items[0].id;
}
export function desktopRelease({transport=fetch,key,current=version}={}){
  return {
    async latest(signal){
      const release=await smallJSON(api+'/latest',{transport,signal});
      if(release.draft!==false||release.prerelease!==false||!stable.test(release.tag_name))throw Error('invalid_manifest');
      const latest=release.tag_name.slice(1);
      if(compareVersions(latest,current)<=0)return null;
      const envelope=await smallJSON(asset(release,manifestName),{asset:true,transport,signal});
      const manifest=validateSetup(envelope,key??await readFile(new URL('./updater/public-key.pem',import.meta.url)),latest);
      return {manifest,url:asset(release,manifest.asset)};
    },
    download({manifest,url},file,progress,signal){
      return downloadImage(manifest,file,progress,(_,options)=>githubFetch(url,{...options,asset:true,transport}),{signal});
    }
  };
}

// Runs in the packaged desktop process only. Paths, keys, URLs and hashes
// come from the installed app and signed release, never from browser input.
export function desktopUpdates({store,tasks,account,apply,writesPending=()=>false,client=desktopRelease()}){
  const folder=path.join(store.directory,'..','updates'),file=path.join(folder,'setup.exe');
  const saved=store.get('desktopPending',null);
  const pending=typeof saved==='string'&&stable.test('v'+saved)?saved:null;
  const blocked=pending&&compareVersions(pending,version)>0?pending:null;
  if(pending&&!blocked)store.set('desktopPending',null);
  let status={desktop:true,enabled:true,current:version,automatic:store.get('desktopAutomatic',false)===true,
    phase:blocked?'failed':pending?'success':'idle',failure:blocked?'install':null,busy:false,available:false};
  let controller,timer,initial,stopped=false,queued=null,completion=Promise.resolve();
  const discard=()=>rm(file,{force:true}).catch(()=>{});
  const idle=()=>!tasks.active&&!tasks.authBusy&&!account.pending&&!tasks.updateLocked&&!writesPending();
  const update=patch=>{status={...status,...patch,updated:Date.now()}};
  const reject=()=>({accepted:false,message:'更新条件已变化，请稍后重新检查。'});
  function scheduleInstall(){
    if(!queued||!idle()||stopped)return;
    const hash=queued;
    queued=null;
    tasks.updateLocked=true;
    try{
      store.set('desktopPending',status.latest);
      update({phase:'installing',canCancel:false});
      apply(hash);
    }catch{
      tasks.updateLocked=false;
      update({phase:'failed',busy:false,canCancel:false,failure:'install'});
    }
  }
  function begin(install=false){
    if(stopped||status.busy)return reject();
    clearTimeout(initial);
    const requested=status.latest;
    controller=new AbortController();
    const {signal}=controller;
    update({phase:'checking',busy:true,failure:null,progress:0,canCancel:true});
    completion=(async()=>{
      try{
        // Always re-discover and verify the stable release at installation time.
        await discard();
        signal.throwIfAborted();
        const release=await client.latest(signal);
        signal.throwIfAborted();
        update({checked:Date.now()});
        if(!release){
          update({phase:'current',busy:false,available:false,latest:null,canCancel:false});
          return;
        }
        const {version:latest,sha256}=release.manifest;
        update({latest,available:true});
        if((install&&requested!==latest)||(!install&&(!status.automatic||blocked===latest))){
          update({phase:blocked===latest?'failed':'available',failure:blocked===latest?'install':null,busy:false,canCancel:false});
          return;
        }
        update({phase:'downloading'});
        await mkdir(folder,{recursive:true});
        await client.download(release,file,progress=>update({progress}),signal);
        signal.throwIfAborted();
        queued=sha256;
        update({phase:'waiting',progress:100});
        scheduleInstall();
      }catch(error){
        if(signal.aborted)await discard();
        const failure=['invalid_signature','invalid_download','invalid_manifest','invalid_source','release_missing'].includes(error.message)||error instanceof SyntaxError
          ?'verification':error.message==='disk_space'||['ENOSPC','EACCES','EPERM'].includes(error.code)?'disk':'network';
        update({phase:signal.aborted?'cancelled':'failed',busy:false,canCancel:false,failure:signal.aborted?null:failure});
      }
    })();
    return {accepted:true};
  }
  function request(action,body={}){
    if(action==='status')return {...status};
    if(stopped)return reject();
    if(action==='check')return begin();
    if(action==='install'&&status.available&&status.latest===body.version)return begin(true);
    if(action==='preferences'&&!status.busy&&typeof body.automatic==='boolean'){
      store.set('desktopAutomatic',body.automatic);
      update({automatic:body.automatic});
      if(body.automatic&&status.available&&blocked!==status.latest)return begin(true);
      return {accepted:true};
    }
    if(action==='cancel-install'&&status.canCancel){
      controller.abort();
      if(queued){
        queued=null;
        update({phase:'cancelling',canCancel:false});
        completion=discard().then(()=>update({phase:'cancelled',busy:false}));
      }
      return {accepted:true};
    }
    return reject();
  }
  return {request,ready:()=>completion, tick:scheduleInstall,
    start(){
      initial=setTimeout(()=>begin(),10000);
      let next=Date.now()+12*3600000;
      timer=setInterval(()=>{
        if(queued)scheduleInstall();
        else if(!status.busy&&Date.now()>=next){next=Date.now()+12*3600000;begin()}
      },2000);
      initial.unref();timer.unref();
    },
    async close(){stopped=true;clearInterval(timer);clearTimeout(initial);controller?.abort();await completion}
  };
}
