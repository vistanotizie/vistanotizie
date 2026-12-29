import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {validate,normalize,slugOK,duplicate} from './editorial.mjs';
import {photoFormat} from './photos.mjs';

export const SCHEMA='vistanotizie-draft-v1';
export const SITE='vistanotizie/vistanotizie';
export const PRIVATE='vistanotizie/vistanotizie-redazione';
export const MAX_IMAGE=400*1024;
const shaOK=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const queuePath=s=>'inbox/'+s+'.json';
const pathSlug=(p,folder)=>p.startsWith(folder+'/')&&/^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(p.slice(folder.length+1))?p.slice(folder.length+1,-5):null;
const json=r=>JSON.stringify(r,null,2)+'\n';
const hash=b=>createHash('sha256').update(b).digest('hex');
const gitHash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
export function draftRecord(raw,expectedSlug){
 if(raw?.schema!==SCHEMA||!['draft','approved','publishing','published','discarded'].includes(raw.status))throw Error('Formato bozza non valido.');
 const a=raw.article, errors=validate(a);
 if(errors.length||!slugOK(expectedSlug)||a?.slug!==expectedSlug)throw Error('Articolo non valido: '+errors.join(' '));
 let imageBase64;
 if(a.image){
   const b=Buffer.from(raw.imageBase64||'','base64');
   if(typeof raw.imageBase64!=='string'||b.length>MAX_IMAGE||!b.length||b.toString('base64')!==raw.imageBase64)throw Error('Immagine mancante o troppo grande.');
   const ext=photoFormat(b), expected='/assets/redazione-'+hash(b).slice(0,32)+'.'+ext;
   if(a.image.src!==expected)throw Error('Nome immagine non valido.');
   imageBase64=b.toString('base64');
 }
 return {schema:SCHEMA,status:raw.status,article:normalize(a),...(imageBase64?{imageBase64}:{}),...(typeof raw.reviewedAt==='string'?{reviewedAt:raw.reviewedAt}:{}),...(typeof raw.approvalSig==='string'&&/^[a-f0-9]{64}$/.test(raw.approvalSig)?{approvalSig:raw.approvalSig}:{}),...(typeof raw.sentAt==='string'?{sentAt:raw.sentAt}:{}),...(shaOK(raw.targetCommit)?{targetCommit:raw.targetCommit}:{})};
}
export function attachImage(article,base64,{alt,credit,license}){
 const bytes=Buffer.from(base64||'','base64');
 if(bytes.length>MAX_IMAGE||!bytes.length||bytes.toString('base64')!==base64)throw Error('Immagine non valida (massimo 400 KiB).');
 return {...article,image:{src:'/assets/redazione-'+hash(bytes).slice(0,32)+'.'+photoFormat(bytes),alt,credit,license}};
}
export class GitHubStore{
 constructor({token,approvalKey,fetcher=fetch}){this.token=token;this.fetcher=fetcher;this.approvalKey=approvalKey}
 signApproval(r){if(!/^[a-f0-9]{64}$/.test(this.approvalKey||''))throw Error('Firma approvazione non configurata.');return createHmac('sha256',this.approvalKey).update('vista-approvazione-v1:'+json({article:normalize(r.article),imageBase64:r.imageBase64||null,reviewedAt:r.reviewedAt})).digest('hex')}
 verified(r){return typeof r.approvalSig==='string'&&/^[a-f0-9]{64}$/.test(r.approvalSig)&&!!r.reviewedAt&&timingSafeEqual(Buffer.from(r.approvalSig,'hex'),Buffer.from(this.signApproval(r),'hex'))}
 async call(repo,path,method='GET',body){
  const res=await this.fetcher('https://api.github.com/repos/'+repo+path,{method,headers:{'Authorization':'Bearer '+this.token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('GitHub: operazione non riuscita ('+res.status+'). Riprova o controlla il collegamento.');
  return await res.json();
 }
 async assertPrivate(){const r=await this.call(PRIVATE,'');if(r.private!==true||r.full_name!==PRIVATE)throw Error('Archivio non privato: operazione bloccata.');return r}
 async snapshot(repo,branch){
  const ref=await this.call(repo,'/git/ref/heads/'+encodeURIComponent(branch));
  const head=ref.object.sha;if(!shaOK(head))throw Error('Ramo non valido.');
  const c=await this.call(repo,'/git/commits/'+head);
  const tree=await this.call(repo,'/git/trees/'+c.tree.sha+'?recursive=1');
  if(tree.truncated)throw Error('Archivio troppo grande.');
  return {repo,branch,head,tree:c.tree.sha,files:new Map(tree.tree.filter(x=>x.type==='blob').map(x=>[x.path,x.sha]))};
 }
 async blob(repo,sha){
  if(!shaOK(sha))throw Error('File non valido.');
  const b=await this.call(repo,'/git/blobs/'+sha);
  if(b.encoding!=='base64'||b.size>900000)throw Error('File non valido o troppo grande.');
  return Buffer.from(b.content,'base64');
 }
 async record(snap,slug){
  if(!slugOK(slug))throw Error('Articolo non valido.');
  const sha=snap.files.get(queuePath(slug));if(!sha)throw Error('Articolo non trovato.');
  const raw=JSON.parse((await this.blob(PRIVATE,sha)).toString('utf8'));
  return {sha,record:draftRecord(raw,slug)};
 }
 async commit(snap,entries,message){
  if(!entries.length)return snap.head;
  const tree=[];
  for(const ent of entries){
   if(ent.remove)tree.push({path:ent.path,mode:'100644',type:'blob',sha:null});
   else if(ent.bytes){const b=await this.call(snap.repo,'/git/blobs','POST',{encoding:'base64',content:ent.bytes.toString('base64')});tree.push({path:ent.path,mode:'100644',type:'blob',sha:b.sha})}
   else tree.push({path:ent.path,mode:'100644',type:'blob',content:ent.content});
  }
  const t=await this.call(snap.repo,'/git/trees','POST',{base_tree:snap.tree,tree});
  const c=await this.call(snap.repo,'/git/commits','POST',{message,tree:t.sha,parents:[snap.head]});
  await this.call(snap.repo,'/git/refs/heads/'+encodeURIComponent(snap.branch),'PATCH',{sha:c.sha,force:false});
  return c.sha;
 }
 async privateSnapshot(){const meta=await this.assertPrivate();return this.snapshot(PRIVATE,meta.default_branch)}
 async dashboard(){
  const s=await this.privateSnapshot();
  const slugs=[...s.files.keys()].map(p=>pathSlug(p,'inbox')).filter(Boolean);
  if(slugs.length>50)throw Error('Più di 50 bozze in attesa: archiviare gli articoli prima di proseguire.');
  const entries=[];
  for(let i=0;i<slugs.length;i+=8)entries.push(...await Promise.all(slugs.slice(i,i+8).map(x=>this.record(s,x))));
  entries.sort((a,b)=>b.record.article.date.localeCompare(a.record.article.date)||a.record.article.slug.localeCompare(b.record.article.slug));
  return {entries,issued:[...s.files.keys()].filter(p=>pathSlug(p,'published')).length,discarded:[...s.files.keys()].filter(p=>pathSlug(p,'discarded')).length};
 }
 async change({slug,sha,action,article}){
  const s=await this.privateSnapshot(),item=await this.record(s,slug);
  if(item.sha!==sha)throw Error('La bozza è cambiata. Riaprila prima di procedere.');
  const r=item.record, file=queuePath(slug);
  if(action==='edit'&&r.status==='draft'){
   if(article?.slug!==slug)throw Error('Slug non modificabile.');
   r.article=article;delete r.reviewedAt;delete r.approvalSig;
  }else if(action==='approve'&&r.status==='draft'){r.status='approved';r.reviewedAt=new Date().toISOString();r.approvalSig=this.signApproval(r)}
  else if(action==='reopen'&&r.status==='approved'){r.status='draft';delete r.reviewedAt;delete r.approvalSig}
  else if(action==='discard'&&['draft','approved'].includes(r.status)){
   r.status='discarded';
   const dest='discarded/'+slug+'.json';if(s.files.has(dest))throw Error('Articolo già archiviato.');
   await this.commit(s,[{path:file,remove:true},{path:dest,content:json(r)}],'Archivia bozza scartata');return;
  }else throw Error('Azione non consentita per questo stato.');
  const norm=draftRecord(r,slug);
  await this.commit(s,[{path:file,content:json(norm)}],'Aggiorna redazione: '+action);
 }
 async publish(selection,branch){
  if(!Array.isArray(selection)||!selection.length||selection.length>10||new Set(selection.map(s=>s.slug)).size!==selection.length)throw Error('Seleziona da 1 a 10 articoli.');
  if(!['preview-v2.2','main'].includes(branch))throw Error('Ramo di destinazione non valido.');
  // A prior interrupted publication remains locked and can be retried idempotently.
  let s=await this.privateSnapshot();
  let items=await Promise.all(selection.map(async x=>{const i=await this.record(s,x.slug);if(i.sha!==x.sha||!['approved','publishing'].includes(i.record.status)||!this.verified(i.record))throw Error('Articolo non approvato o modificato.');return i}));
  if(items.some((x,i)=>items.slice(0,i).some(y=>duplicate(x.record.article,[y.record.article]))))throw Error('Articoli duplicati nella selezione.');
  const before=await this.snapshot(SITE,branch);
  if(!before.files.has('scripts/build.mjs')||!before.files.has('scripts/editorial.mjs')||!before.files.has('vercel.json'))throw Error('Il sito di destinazione non è ancora pronto.');
  for(const {record:r} of items){
   const p='content/published/'+r.article.slug+'.json';
   if(before.files.has(p)){
    const existing=JSON.parse((await this.blob(SITE,before.files.get(p))).toString('utf8'));
    if(json(normalize(existing))!==json(r.article))throw Error('Conflitto: esiste già un articolo diverso con lo stesso slug. Non sovrascritto.');
   }
  }
  const lock=items.filter(x=>x.record.status==='approved').map(x=>({path:queuePath(x.record.article.slug),content:json({...x.record,status:'publishing'})}));
  if(lock.length)await this.commit(s,lock,'Blocca revisione per invio al sito');
  s=await this.privateSnapshot();
  items=await Promise.all(selection.map(async x=>{const i=await this.record(s,x.slug);if(i.record.status!=='publishing'||!this.verified(i.record))throw Error('Stato di pubblicazione cambiato.');return i}));
  // Do not write to a branch without the reviewed static site architecture.
  const site=await this.snapshot(SITE,branch);
  if(!site.files.has('scripts/build.mjs')||!site.files.has('scripts/editorial.mjs')||!site.files.has('vercel.json'))throw Error('Il sito di destinazione non è ancora pronto.');
  const entries=new Map();
  for(const {record:r} of items){
   const p='content/published/'+r.article.slug+'.json', b=Buffer.from(json(r.article));
   if(site.files.has(p)&&site.files.get(p)!==gitHash(b)){
     const existing=JSON.parse((await this.blob(SITE,site.files.get(p))).toString('utf8'));
     if(json(normalize(existing))!==json(r.article))throw Error('Conflitto: esiste già un articolo diverso con lo stesso slug. Non sovrascritto.');
   }else if(!site.files.has(p))entries.set(p,{path:p,content:b.toString('utf8')});
   if(r.imageBase64){
    const p=r.article.image.src.slice(1),b=Buffer.from(r.imageBase64,'base64');
    if(site.files.has(p)&&site.files.get(p)!==gitHash(b))throw Error('Conflitto immagine.');
    if(!site.files.has(p))entries.set(p,{path:p,bytes:b});
   }
  }
  const commit=await this.commit(site,[...entries.values()],'Pubblica articoli approvati da VistaNotizie');
  // If the archive write fails, retry: the exact public content is already present and will not be overwritten.
  const latest=await this.privateSnapshot(), archived=[];
  for(const item of items){
   const slug=item.record.article.slug,p=queuePath(slug),dest='published/'+slug+'.json';
   if(!latest.files.has(p)&&latest.files.has(dest))continue;
   if(latest.files.get(p)!==item.sha||latest.files.has(dest))throw Error('Invio effettuato, archivio in attesa di riconciliazione.');
   archived.push({path:p,remove:true},{path:dest,content:json({...item.record,status:'published',sentAt:new Date().toISOString(),targetCommit:commit})});
  }
  if(archived.length)await this.commit(latest,archived,'Archivia articoli inviati al sito');
  return commit;
 }
}
