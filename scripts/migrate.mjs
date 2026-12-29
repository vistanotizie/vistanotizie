import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import {root,validate,readSet} from './editorial.mjs';

const folders=['drafts','published','trash'];
const rl=readline.createInterface({input:process.stdin,output:process.stdout});
let old=process.argv[2];
if(!old){const candidate=path.join(path.dirname(root),'VistaNotizie-2.1');console.log('La cartella 2.1 non verrà modificata.');old=(await rl.question('Percorso della vecchia cartella (Invio per '+candidate+'): ')).trim()||candidate}
rl.close();
old=path.resolve(old.trim().replace(/^"|"$/g,''));
if(old===root)throw Error('Indica la vecchia cartella, non quella nuova.');
const pkg=JSON.parse(await fs.readFile(path.join(old,'package.json'),'utf8'));
if(pkg.name!=='vistanotizie')throw Error('Non è la cartella di VistaNotizie (package.json).');
await fs.access(path.join(old,'content','published'));
const plan=new Map(), incomingSlugs=new Map();
let number=0;
async function add(src,dest){
 const data=await fs.readFile(src);
 const previous=plan.get(dest);
 if(previous&&!previous.equals(data))throw Error('Conflitto tra file: '+dest);
 if(!previous)plan.set(dest,data);
}
for(const folder of folders){
 let names;try{names=await fs.readdir(path.join(old,'content',folder))}catch(err){if(err.code==='ENOENT'&&folder==='trash')continue;throw err}
 for(const name of names.filter(n=>n.endsWith('.json'))){
  const source=path.join(old,'content',folder,name);
  const a=JSON.parse(await fs.readFile(source,'utf8'));const issues=validate(a);
  if(issues.length||name!==a.slug+'.json')throw Error('Vecchio archivio non valido: '+name+' '+issues.join(' '));
  if(incomingSlugs.has(a.slug))throw Error('Slug duplicato nel vecchio archivio: '+a.slug);
  incomingSlugs.set(a.slug,folder);
  await add(source,path.join(root,'content',folder,name));number++;
  if(a.image){await add(path.join(old,a.image.src.slice(1)),path.join(root,a.image.src.slice(1)))}
 }
}
for(const folder of folders)for(const a of await readSet(folder)){
 if(incomingSlugs.has(a.slug)&&incomingSlugs.get(a.slug)!==folder)throw Error('Conflitto di stato con l’articolo già presente: '+a.slug);
}
const pending=[];let skipped=0;
for(const [dest,data] of plan){
 try{const existing=await fs.readFile(dest);if(!existing.equals(data))throw Error('File già presente e diverso: '+dest+' — nessun file importato.');skipped++}
 catch(err){if(err.code==='ENOENT')pending.push([dest,data]);else throw err}
}
const written=[];
try{for(const [dest,data] of pending){await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data,{flag:'wx'});written.push(dest)}}
catch(err){await Promise.all(written.map(f=>fs.unlink(f).catch(()=>{})));throw err}
console.log('Archivio copiato: '+number+' articoli rilevati, '+written.length+' file nuovi, '+skipped+' identici già presenti.');
console.log('Nessuna modifica alla cartella precedente. Ora puoi avviare VistaNotizie 2.2.');
