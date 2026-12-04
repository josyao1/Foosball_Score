import {readFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const directory=resolve(root,'extensions/tabletalk-live');
const manifest=JSON.parse(readFileSync(resolve(directory,'manifest.json'),'utf8'));
const files=['manifest.json','service-worker.js','monitor.js','INSTALL.txt',...Object.values(manifest.icons)];
for(const file of files)readFileSync(resolve(directory,file));
for(const [size,file] of Object.entries(manifest.icons)){
 const png=readFileSync(resolve(directory,file));
 if(png.toString('hex',0,8)!=='89504e470d0a1a0a'||png.readUInt32BE(16)!==Number(size)||png.readUInt32BE(20)!==Number(size))throw new Error(`Wrong PNG dimensions: ${file}`);
}
// Explicit allowlist: never zip environment files, tests, dependencies or .git.
const output=resolve(root,'public/downloads/tabletalk-live.zip');
mkdirSync(dirname(output),{recursive:true});
// -FS removes entries no longer in the allowlist from a prior archive.
execFileSync('zip',['-q','-FS',output,...files.map(file=>`tabletalk-live/${file}`)],{cwd:resolve(root,'extensions')});
const contents=execFileSync('unzip',['-Z1',output],{encoding:'utf8'}).trim().split('\n');
if(contents.length!==files.length||contents.some(file=>!files.map(f=>`tabletalk-live/${f}`).includes(file)))throw new Error('Unexpected ZIP contents');
console.log(`Packaged Tabletalk Live ${manifest.version}: ${output}`);
