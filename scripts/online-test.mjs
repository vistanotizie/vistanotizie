import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GitHubStore,SCHEMA,SITE,PRIVATE,attachImage,draftRecord} from './online-store.mjs';
import {createPanel} from './online-panel.mjs';
import {demo} from './demo.mjs';
const key='ab'.repeat(32), origin='https://vistanotizie.it';
const env={REDAZIONE_ACCESS_KEY:key,REDAZIONE_ORIGIN:origin,REDAZIONE_PUBLISH_ENABLED:'yes',REDAZIONE_TARGET_BRANCH:'preview-v2.2'};
const sha=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR00AAAAASUVORK5CYII=','base64');
const a={...demo[0],slug:'prova-redazione-online',title:'Articolo di collaudo con fonti'};
const b={...demo[1],slug:'seconda-prova-online',title:'Secondo articolo di collaudo'};
function record(article,status='draft',extra={}){return {schema:SCHEMA,status,article,...extra}}
class FakeStore extends GitHubStore{
 constructor(records=[record(a),record(b)]){
  super({token:'test-only',approvalKey:key});
  this.repos=new Map([[PRIVATE,new Map()],[SITE,new Map()]]);
  this.heads=new Map([[PRIVATE,'1'.repeat(40)],[SITE,'2'.repeat(40)]]);
  this.private=true;this.commits=[];this.archiveFail=false;
  for(const r of records)this.put(PRIVATE,'inbox/'+r.article.slug+'.json',JSON.stringify(r));
  for(const p of ['scripts/build.mjs','scripts/editorial.mjs','vercel.json'])this.put(SITE,p,'test');
 }
 put(repo,p,text){this.repos.get(repo).set(p,Buffer.from(text))}
 async assertPrivate(){if(!this.private)throw Error('Archivio non privato');return {default_branch:'main'}}
 async snapshot(repo,branch){return {repo,branch,head:this.heads.get(repo),files:new Map([...this.repos.get(repo)].map(([p,b])=>[p,sha(b)]))}}
 async blob(repo,id){const b=[...this.repos.get(repo).values()].find(x=>sha(x)===id);if(!b)throw Error('Blob non trovato');return b}
 async commit(snap,entries,message){
  if(!entries.length)return snap.head;
  if(snap.head!==this.heads.get(snap.repo))throw Error('Conflitto');
  if(this.archiveFail&&message.startsWith('Archivia articoli inviati')){this.archiveFail=false;throw Error('Interruzione archivio')}
  for(const ent of entries){if(ent.remove)this.repos.get(snap.repo).delete(ent.path);else this.put(snap.repo,ent.path,ent.bytes??ent.content)}
  const head=createHash('sha1').update(snap.head+message).digest('hex');this.heads.set(snap.repo,head);this.commits.push([snap.repo,message,entries.map(x=>x.path)]);return head;
 }
}
const req=(method='GET',fields={},cookie='',overrideOrigin=origin,path='/redazione/')=>new Request(origin+path,{method,headers:{...(cookie?{cookie}:{}),...(method==='POST'?{'origin':overrideOrigin,'content-type':'application/x-www-form-urlencoded'}:{})},...(method==='POST'?{body:new URLSearchParams(fields)}:{})});
test('redazione: blocco prima della configurazione, sessione, origine, logout e no-cache',async()=>{
 const store=new FakeStore(), disabled=createPanel({env:{},store});
 assert.equal((await disabled(req())).status,503);
 const panel=createPanel({env,store});let res=await panel(req());assert.equal(res.status,200);assert.doesNotMatch(await res.text(),/Articolo di collaudo/);assert.match(res.headers.get('cache-control'),/no-store/);
 res=await panel(req('POST',{action:'login',key:'errata'}));assert.equal(res.status,401);
 res=await panel(req('POST',{action:'login',key},'','https://evil.example'));assert.equal(res.status,403);
 res=await panel(req('POST',{action:'login',key}));assert.equal(res.status,303);const set=res.headers.get('set-cookie');assert.match(set,/Secure; HttpOnly; SameSite=Strict/);
 const cookie=set.split(';')[0];res=await panel(req('GET',{},cookie));assert.match(await res.text(),/Articolo di collaudo/);
 res=await panel(req('GET',{},cookie+'x'));assert.doesNotMatch(await res.text(),/Articolo di collaudo/);
 const i=await store.record(await store.privateSnapshot(),a.slug);
 res=await panel(req('POST',{action:'approve',slug:a.slug,sha:i.sha,reviewed:'yes'},cookie,'https://evil.example'));assert.equal(res.status,403);
 res=await panel(req('POST',{action:'approve',slug:a.slug,sha:i.sha},cookie));assert.equal(res.status,400);
 res=await panel(req('POST',{action:'approve',slug:a.slug,sha:i.sha,reviewed:'yes'},cookie));assert.equal(res.status,303);
 const approved=await store.record(await store.privateSnapshot(),a.slug);assert.equal(approved.record.status,'approved');assert.ok(store.verified(approved.record));
 const dis=createPanel({env:{...env,REDAZIONE_PUBLISH_ENABLED:'no'},store});
 res=await dis(req('POST',{action:'publish',confirm:'yes',selected:a.slug+':'+approved.sha},cookie));assert.equal(res.status,400);
 res=await panel(req('POST',{action:'publish',confirm:'yes',selected:a.slug+':'+approved.sha},cookie));assert.equal(res.status,200);assert.match(await res.text(),/nessuna pubblicazione online/);
 assert.ok(store.repos.get(SITE).has('content/published/'+a.slug+'.json'));assert.ok(!store.repos.get(SITE).has('content/published/'+b.slug+'.json'));assert.ok(store.repos.get(PRIVATE).has('published/'+a.slug+'.json'));
 res=await panel(req('POST',{action:'logout'},cookie));assert.match(res.headers.get('set-cookie'),/Max-Age=0/);
});
test('redazione: firma approvazione, modifica concorrente, privacy e immagine',async()=>{
 const withPhoto=attachImage(a,png.toString('base64'),{alt:'Illustrazione di prova',credit:'Immagine originale',license:'Uso di prova'});
 const store=new FakeStore([record(withPhoto,'draft',{imageBase64:png.toString('base64')}),record(b,'approved',{reviewedAt:'2026-12-29T19:00:00Z',approvalSig:'f'.repeat(64)})]);
 let i=await store.record(await store.privateSnapshot(),b.slug);
 await assert.rejects(store.publish([{slug:b.slug,sha:i.sha}],'preview-v2.2'),/non approvato/);
 i=await store.record(await store.privateSnapshot(),a.slug);
 await assert.rejects(store.publish([{slug:a.slug,sha:i.sha}],'preview-v2.2'),/non approvato/);
 await store.change({slug:a.slug,sha:i.sha,action:'edit',article:{...withPhoto,title:'Testo corretto e pronto alla revisione'}});
 await assert.rejects(store.change({slug:a.slug,sha:i.sha,action:'approve'}),/cambiata/);
 i=await store.record(await store.privateSnapshot(),a.slug);
 await store.change({slug:a.slug,sha:i.sha,action:'approve'});i=await store.record(await store.privateSnapshot(),a.slug);
 store.archiveFail=true;await assert.rejects(store.publish([{slug:a.slug,sha:i.sha}],'preview-v2.2'),/Interruzione archivio/);
 assert.equal(sha(store.repos.get(SITE).get(withPhoto.image.src.slice(1))),sha(png));
 i=await store.record(await store.privateSnapshot(),a.slug);assert.equal(i.record.status,'publishing');
 await store.publish([{slug:a.slug,sha:i.sha}],'preview-v2.2');
 assert.equal(store.commits.filter(x=>x[0]===SITE).length,1);assert.ok(store.repos.get(PRIVATE).has('published/'+a.slug+'.json'));
 store.private=false;await assert.rejects(store.dashboard(),/Archivio non privato/);
 assert.throws(()=>draftRecord(record({...withPhoto,image:{...withPhoto.image,src:'/assets/altro.png'}},'draft',{imageBase64:png.toString('base64')}),a.slug),/Nome immagine/);
});
test('redazione: destinazione vecchia o conflitto non bloccano né sovrascrivono',async()=>{
 const store=new FakeStore([record(a)]);
 let i=await store.record(await store.privateSnapshot(),a.slug);await store.change({slug:a.slug,sha:i.sha,action:'approve'});i=await store.record(await store.privateSnapshot(),a.slug);
 store.repos.get(SITE).delete('scripts/build.mjs');
 await assert.rejects(store.publish([{slug:a.slug,sha:i.sha}],'main'),/non è ancora pronto/);
 store.put(SITE,'scripts/build.mjs','test');
 store.put(SITE,'content/published/'+a.slug+'.json',JSON.stringify({...a,title:'Un altro articolo con stesso slug'}));
 await assert.rejects(store.publish([{slug:a.slug,sha:i.sha}],'main'),/Conflitto/);
 assert.equal((await store.record(await store.privateSnapshot(),a.slug)).record.status,'approved');
});
