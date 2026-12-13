// SPDX-License-Identifier: AGPL-3.0-or-later
// Run in a clean git archive with the Windows x64 production dependencies.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Expected Windows x64');
const root = fileURLToPath(new URL('../', import.meta.url));
const build = path.dirname(path.resolve(root));
const payload = path.join(build, 'payload');
fs.mkdirSync(payload);
const include = ['server','dist','node_modules','packages','third-party','licenses','docs','package.json','package-lock.json',
  'README.md','CHANGELOG.md','LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','THIRD_PARTY_PACKAGES.json',
  'SECURITY.md','BETA_TESTING.md','UPDATING.md','VALIDATION.md'];
for (const entry of include) {
  fs.cpSync(path.join(root,entry),path.join(payload,entry),{
    recursive:true, dereference:true, filter:file=>{
      const name = path.relative(root,file).replaceAll('\\','/');
      if (/^dist\/(assets|data\.js)$|(^|\/)\.bin$|^node_modules\/node-notifier\/vendor(\/|$)/.test(name)) return false;
      if (/^node_modules\/@img\/sharp-/.test(name) && !name.startsWith('node_modules/@img/sharp-win32-x64')) return false;
      if (fs.lstatSync(file).isSymbolicLink() && !fs.realpathSync(file).startsWith(root)) throw Error('External link '+name);
      return true;
    }
  });
}
fs.copyFileSync(process.execPath,path.join(payload,'node.exe'));
fs.copyFileSync(path.join(path.dirname(process.execPath),'LICENSE'),path.join(payload,'NODE-LICENSE.txt'));

// Keep the product mark crisp at the small sizes used by the Windows tray.
// ICO contains 32-bit BGRA DIBs with a separate transparent mask.
const mark = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256"><g transform="rotate(-7 32 32)"><rect x="5" y="3" width="54" height="58" rx="12" fill="#ff7958"/><path d="M43 18 C37 13 22 14 22 23 C22 34 43 28 43 40 C43 50 27 51 20 45" fill="none" stroke="#181c1e" stroke-width="8" stroke-linecap="round"/></g></svg>');
const sizes = [16,24,32,48,64,128,256];
const directory = Buffer.alloc(6 + 16*sizes.length);
directory.writeUInt16LE(1,2);
directory.writeUInt16LE(sizes.length,4);
let offset = directory.length;
const images=[];
for (const [index,size] of sizes.entries()) {
  const rgba = await sharp(mark).resize(size).ensureAlpha().raw().toBuffer();
  const stride = Math.ceil(size/32)*4;
  const dib = Buffer.alloc(40+rgba.length+stride*size);
  dib.writeUInt32LE(40,0);
  dib.writeUInt32LE(size,4);
  dib.writeUInt32LE(size*2,8);
  dib.writeUInt16LE(1,12);
  dib.writeUInt16LE(32,14);
  dib.writeUInt32LE(rgba.length,20);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const p=((size-y-1)*size+x)*4,q=40+(y*size+x)*4;
    dib[q]=rgba[p+2];dib[q+1]=rgba[p+1];dib[q+2]=rgba[p];dib[q+3]=rgba[p+3];
    if (!rgba[p+3]) dib[40+rgba.length+y*stride+(x>>3)]|=128>>(x%8);
  }
  const pos=6+index*16;
  directory[pos]=directory[pos+1]=size%256;
  directory.writeUInt16LE(1,pos+4);
  directory.writeUInt16LE(32,pos+6);
  directory.writeUInt32LE(dib.length,pos+8);
  directory.writeUInt32LE(offset,pos+12);
  images.push(dib);
  offset+=dib.length;
}
fs.writeFileSync(path.join(build,'salmon.ico'),Buffer.concat([directory,...images]));
