// Loaded only for the isolated coop dump. nxapi still owns login, renewal and limits.
import {writeSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import SplatNet3Api from 'nxapi/splatnet3';
import {classify} from './errors.js';
import {RETRY_MARKER,retryMetadata} from './rate-limit.js';

const clients=new WeakMap();
const proactiveErrors=new WeakSet();
function observeRenewal(client){
  if(clients.has(client))return clients.get(client);
  const state={retries:2,authFailed:false};
  clients.set(client,state);
  const renew=client.onTokenShouldRenew;
  if(renew)client.onTokenShouldRenew=async function(...args){
    try{return await renew.apply(this,args)}
    catch(error){
      state.authFailed=true;
      if(error instanceof Error)proactiveErrors.add(error);
      throw error;
    }
  };
  return state;
}

// A failed *background* renewal can terminate the CLI after dump-results has
// finished. A rejection awaited by another read is a foreground failure instead.
// The monitor leaves Node's normal failure/exit behavior intact.
process.on('uncaughtExceptionMonitor',(error,origin)=>{
  if(origin!=='unhandledRejection'||!proactiveErrors.has(error))return;
  const metadata=retryMetadata(error);
  if(metadata.retryAt!==undefined)writeSync(2,'\n'+RETRY_MARKER+JSON.stringify(metadata)+'\n');
  else if(classify(error)==='network')writeSync(2,'\nSALMON_RENEWAL_NETWORK\n');
});

for(const method of ['getCoopHistory','getCoopHistoryDetail']){
  const read=SplatNet3Api.prototype[method];
  SplatNet3Api.prototype[method]=async function(...args){
    const state=observeRenewal(this);
    try{return await read.apply(this,args)}
    catch(error){
      // Never repeat the authentication path or replay a rate-limited request.
      if(!state.retries||state.authFailed||this._token_expired||this._renewToken||
        classify(error)!=='network'||retryMetadata(error).retryAt!==undefined)throw error;
      state.retries--;
      await sleep(1000);
      return read.apply(this,args);
    }
  };
}
