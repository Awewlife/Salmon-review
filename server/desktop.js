// The desktop host owns the only control channel. No shutdown HTTP endpoint.
import {once} from 'node:events';
import {isAbsolute} from 'node:path';

if (process.platform !== 'win32' || !isAbsolute(process.env.DATA_DIR || '')) {
  throw Error('Launch via the Windows application');
}
delete process.env.UPDATE_DIR;
delete process.env.SALMON_UPDATE_TRIAL;
process.env.SALMON_DESKTOP='1';
const {createApp}=await import('./main.js');
const app=await createApp();
const listen=async port=>{
  app.server.listen({host:'127.0.0.1',port,exclusive:true});
  await once(app.server,'listening');
};
try {
  try { await listen(8791); }
  catch (error) {
    if (!['EADDRINUSE','EACCES'].includes(error.code)) throw error;
    await listen(0);
  }
  // The browser is opened only after this process successfully binds.
  const disconnected=once(process.stdin,'end');
  process.stdin.resume();
  process.stdout.write('READY '+app.server.address().port+'\n');
  await disconnected;
} finally {
  await app.close();
}
process.exit(0);
