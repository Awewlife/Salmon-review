// Run the pinned dump implementation in a child. No external network or profile access.
import {MockAgent,setGlobalDispatcher} from 'undici';
import {setTimeout as sleep} from 'node:timers/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {fixture} from './fixtures.js';

const mock=new MockAgent();mock.disableNetConnect();setGlobalDispatcher(mock);
const require=createRequire(import.meta.url),base=path.resolve(path.dirname(require.resolve('nxapi')),'..');
const {dumpCoopResults}=await import(pathToFileURL(path.join(base,'cli/splatnet3/dump-results.js')));
const {default:Api}=await import('nxapi/splatnet3');
const client=Api.createWithSavedToken({bullet_token:{bulletToken:'fake',lang:'zh-CN'},version:'test',country:'HK',useragent:'test'});
const pool=mock.get('https://api.lp1.av5ja.srv.nintendo.net');
const directory=process.argv[4],mode=process.argv.at(-1);
const f=fixture({id:Buffer.from('fixture').toString('base64')});
const respond=(data,ttl)=>pool.intercept({method:'POST',path:'/api/graphql'}).reply(200,{data},{headers:{'x-bullettoken-remaining':String(ttl)}});
const fail=()=>pool.intercept({method:'POST',path:'/api/graphql'}).reply(503,'temporary');
client.onTokenShouldRenew=async()=>{
  await sleep(250);
  if(mode==='limited')throw Object.assign(new Error('rate_limited'),{response:{status:429,headers:new Headers({'Retry-After':'42'})}});
  if(mode==='auth')throw new Error('invalid_grant');
  if(mode==='disabled')throw new Error('Remote configuration prevents SplatNet 3 authentication');
  throw new Error('fetch failed SECRET');
};
if(mode==='retry')fail();
respond({coopResult:f.summary.result},mode==='missing'||mode==='cached'?60:7200);
if(mode!=='missing'&&mode!=='cached'){
  if(mode==='retry')fail();
  respond({coopHistoryDetail:f.record.result},mode==='retry'?7200:60);
}
await dumpCoopResults(client,directory);
mock.assertNoPendingInterceptors();
await mock.close();
