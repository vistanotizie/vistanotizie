import fs from 'node:fs/promises';
import path from 'node:path';
import {root,parseBatch,saveBatch} from './editorial.mjs';
const arg=process.argv[2];
const target=arg?path.resolve(arg):path.join(root,'inbox');
const stat=await fs.stat(target);
const entries=stat.isDirectory()?(await fs.readdir(target)).filter(n=>n.endsWith('.json')).sort().map(n=>path.join(target,n)):[target];
if(!entries.length)console.log('Nessun file JSON da importare.');
for(const file of entries){try{
 const s=await fs.stat(file);if(s.size>800000)throw Error('File troppo grande.');
 const result=await saveBatch(parseBatch(await fs.readFile(file,'utf8')));
 console.log(path.basename(file)+': '+result.saved.length+' bozze importate, '+result.skipped.length+' duplicati saltati.');
}catch(err){console.error(path.basename(file)+': '+err.message);process.exitCode=1}}
console.log('Controlla la redazione (riavviare il server di anteprima se era già aperto). Nessuna pubblicazione effettuata.');
