// The desktop host owns the only control channel. No shutdown HTTP endpoint.
import {once} from 'node:events';
import {isAbsolute,join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {desktopUpdates} from './desktop-update.js';

const probe=process.argv[2]==='--probe';
if (process.platform !== 'win32' || (!probe&&!isAbsolute(process.env.DATA_DIR || ''))) {
  throw Error('Launch via the Windows application');
}
delete process.env.UPDATE_DIR;
delete process.env.SALMON_UPDATE_TRIAL;
process.env.SALMON_DESKTOP='1';
const {createApp}=await import('./main.js');
const temp=probe?await mkdtemp(join(tmpdir(),'salmon-probe-')):null;
let apply;
const install=new Promise(resolve=>{apply=resolve});
const app=await createApp(probe?{directory:temp}:{desktopFactory:context=>desktopUpdates({...context,apply})});
const listen=async port=>{
  app.server.listen({host:'127.0.0.1',port,exclusive:true});
  await once(app.server,'listening');
};
let digest;
try {
  if(probe){
    await listen(0);
    app.store.snapshot();
  }else{
    const previous=app.store.get('desktopPort',8791);
    const port=Number.isInteger(previous)&&previous>=1024&&previous<=65535?previous:8791;
    try { await listen(port); }
    catch (error) {
      if (!['EADDRINUSE','EACCES'].includes(error.code)) throw error;
      await listen(0);
    }
    app.store.set('desktopPort',null);
    // Reuse a dynamic port on update so existing tabs can reconnect.
    const disconnected=once(process.stdin,'end').then(()=>null);
    process.stdin.resume();
    process.stdout.write('READY '+app.server.address().port+'\n');
    app.desktop.start();
    digest=await Promise.race([disconnected,install]);
    if(digest)app.store.set('desktopPort',app.server.address().port);
  }
} finally {
  await app.close();
  if(temp)await rm(temp,{recursive:true,force:true});
}
if(digest)await new Promise(resolve=>process.stdout.write('INSTALL '+digest+'\n',resolve));
process.exit(digest?42:0);
