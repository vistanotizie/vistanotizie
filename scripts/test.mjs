import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {root,validate,escape,duplicate,slugOK,parseBatch,similar} from './editorial.mjs';
import {photoFormat} from './photos.mjs';
import {demo} from './demo.mjs';
const exec=promisify(execFile);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR00AAAAASUVORK5CYII=','base64');
test('guide demo valide',()=>{for(const a of demo)assert.deepEqual(validate(a),[])});
test('input non valido rifiutato',()=>{assert.ok(validate({...demo[0],slug:'../x',date:'2026-02-31',sources:[]}).length>=3);assert.ok(validate({...demo[0],sources:[{name:'a',url:'javascript:alert(1)',note:'nota lunga'},demo[0].sources[0]]}).length);assert.equal(slugOK('../a'),false)});
test('escape HTML, duplicati e somiglianza',()=>{assert.equal(escape('<script>'), '&lt;script&gt;');assert.ok(duplicate({...demo[0],slug:'altro'},[demo[0]]));assert.ok(similar({...demo[0],type:'notizia'},{...demo[0],slug:'altro',type:'notizia'}))});
test('JSON singolo, lotto, contenitore e blocco di codice',()=>{
 assert.equal(parseBatch(JSON.stringify(demo[0])).length,1);assert.equal(parseBatch(JSON.stringify(demo)).length,3);assert.equal(parseBatch(JSON.stringify({articles:demo})).length,3);
 assert.equal(parseBatch('\x60\x60\x60json\n'+JSON.stringify(demo)+'\n\x60\x60\x60').length,3);
 assert.throws(()=>parseBatch('[]'));assert.throws(()=>parseBatch('testo '+JSON.stringify(demo)));
});
test('foto: formati ammessi, no SVG',()=>{assert.equal(photoFormat(png),'png');assert.throws(()=>photoFormat(Buffer.from('<svg></svg>')));assert.throws(()=>photoFormat(Buffer.from('not an image')));});
async function fixture(t){
 const location=await fs.mkdtemp(path.join(os.tmpdir(),'vista22-test-'));
 t.after(()=>fs.rm(location,{recursive:true,force:true}));
 for(const name of ['scripts','assets','package.json'])await fs.cp(path.join(root,name),path.join(location,name),{recursive:true});
 for(const name of ['drafts','published','trash'])await fs.mkdir(path.join(location,'content',name),{recursive:true});return location;
}
async function availablePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));return port}
test('workflow HTTP completo e build pubblica',async t=>{
 const location=await fixture(t);const port=await availablePort(),base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['scripts/dev.mjs'],{cwd:location,env:{...process.env,PORT:String(port)},stdio:'ignore'});t.after(()=>{child.kill()});
 for(let i=0;i<80;i++){try{await fetch(base);break}catch{if(i===79)throw Error('Anteprima non avviata');await new Promise(r=>setTimeout(r,50))}}
 const get=async p=>{let r=await fetch(base+p);assert.equal(r.status,200);return await r.text()};
 const studio=await fetch(base+'/studio');assert.equal(studio.headers.get('referrer-policy'),'same-origin');
 const html=await studio.text();const token=html.match(/name="token" value="([^"]+)"/)[1];
 assert.match(html,/Importa articoli/);assert.match(await get('/'),/Bolletta/);
 const post=async(p,fields,origin=base)=>{let r=await fetch(base+'/studio/'+p,{method:'POST',headers:{origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token,...fields})});return [r.status,await r.text()]};
 const a={...demo[0],slug:'qa-one',title:'Articolo di collaudo: lettura della prima bolletta'};
 const b={...demo[1],slug:'qa-two',title:'Articolo di collaudo: mappa delle allerte'};
 let r=await post('import',{json:JSON.stringify([a,b])},'https://example.com');assert.equal(r[0],403);
 r=await post('import',{json:JSON.stringify([a,{...b,title:''}])});assert.equal(r[0],400);assert.equal((await fs.readdir(path.join(location,'content','drafts'))).length,0);
 r=await post('import',{json:JSON.stringify([a,b])});assert.equal(r[0],200);assert.match(r[1],/2 bozze importate/);
 r=await post('import',{json:JSON.stringify([a,b])});assert.match(r[1],/0 bozze importate/);
 assert.match(await get('/bozza/qa-one/'),/Fonti consultate/);
 assert.match(await get('/studio/edit?slug=qa-one'),/Modifica bozza/);
 assert.match(await get('/studio.js'),/article-edit/);
 const edit={...a,title:'Titolo modificato durante il collaudo',image:{src:'',alt:'Foto dimostrativa di collaudo',credit:'Immagine di prova',license:'Uso per test'}};
 r=await post('edit',{slug:a.slug,json:JSON.stringify(edit),photo:png.toString('base64')});assert.equal(r[0],400);
 r=await post('edit',{slug:a.slug,json:JSON.stringify(edit),photo:png.toString('base64'),rights:'yes'});assert.equal(r[0],200,r[1]);
 assert.match(await get('/bozza/qa-one/'),/Titolo modificato/);
 const saved=JSON.parse(await fs.readFile(path.join(location,'content','drafts','qa-one.json'),'utf8'));
 assert.match(saved.image.src,/^\/assets\/foto-/);
 r=await post('approve',{slug:a.slug});assert.equal(r[0],400);
 r=await post('approve',{slug:a.slug,reviewed:'yes'});assert.equal(r[0],200);
 assert.match(await get('/articolo/qa-one/'),/Titolo modificato/);
 await exec(process.execPath,['scripts/build.mjs'],{cwd:location});
 assert.ok(await fs.stat(path.join(location,'dist','articolo','qa-one','index.html')));
 assert.ok(await fs.stat(path.join(location,'dist',saved.image.src.slice(1))));
 for(const file of ['bozza','studio','studio.js','assets/studio.js','articolo/qa-two','articolo/leggere-la-bolletta-della-luce'])await assert.rejects(fs.access(path.join(location,'dist',file)));
 r=await post('reopen',{slug:a.slug});assert.equal(r[0],200);
 assert.match(await get('/bozza/qa-one/'),/Titolo modificato/);
 r=await post('trash',{slug:a.slug,from:'drafts'});assert.equal(r[0],200);assert.ok(await fs.stat(path.join(location,'content','trash','qa-one.json')));
 r=await post('restore',{slug:a.slug});assert.equal(r[0],200);
 assert.ok(await fs.stat(path.join(location,'content','drafts','qa-one.json')));
});
test('migrazione: conserva archivio precedente e non sovrascrive conflitti',async t=>{
 const old=await fixture(t),location=await fixture(t);
 const a={...demo[0],slug:'archivio-esistente',title:'Articolo già presente nella versione precedente'};
 const f=path.join(old,'content','published',a.slug+'.json');const bytes=JSON.stringify(a,null,2);await fs.writeFile(f,bytes);
 const result=await exec(process.execPath,['scripts/migrate.mjs',old],{cwd:location});assert.match(result.stdout,/1 articoli rilevati/);
 const dest=path.join(location,'content','published',a.slug+'.json');assert.equal(await fs.readFile(dest,'utf8'),bytes);assert.equal(await fs.readFile(f,'utf8'),bytes);
 await exec(process.execPath,['scripts/migrate.mjs',old],{cwd:location});
 await fs.writeFile(dest,JSON.stringify({...a,summary:'Questa versione è stata modificata localmente.'}));
 await assert.rejects(exec(process.execPath,['scripts/migrate.mjs',old],{cwd:location}));assert.equal(await fs.readFile(f,'utf8'),bytes);
});
