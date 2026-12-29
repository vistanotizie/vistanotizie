import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const categories = {
  'attualita':'Attualità', 'economia':'Economia e lavoro', 'tecnologia':'Tecnologia e AI',
  'guide':'Guide utili','territorio':'Territorio','approfondimenti':'Approfondimenti'
};
export const escape = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const slugOK = s => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length<=100;
function string(s,min,max){return typeof s==='string' && s.trim().length>=min && s.length<=max}
function safeHTTPS(s){try{let u=new URL(s);return u.protocol==='https:' && !u.username && !u.password && !!u.hostname}catch{return false}}
export function validate(a) {
  const err=[];
  if(!a || typeof a !== 'object' || Array.isArray(a)) return ['L’articolo deve essere un oggetto JSON.'];
  if(!slugOK(a.slug)) err.push('Slug: usa lettere minuscole, numeri e trattini.');
  if(!string(a.title,10,160)) err.push('Titolo: 10–160 caratteri.');
  if(!string(a.summary,25,400)) err.push('Sommario: 25–400 caratteri.');
  if(!Object.hasOwn(categories,a.category)) err.push('Categoria non valida.');
  if(!['notizia','guida','approfondimento'].includes(a.type)) err.push('Tipo non valido.');
  if(typeof a.date!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.date) || !Number.isFinite(Date.parse(a.date)) || new Date(a.date).toISOString().slice(0,10)!==a.date) err.push('Data: AAAA-MM-GG.');
  if(!Array.isArray(a.sources) || a.sources.length<2 || a.sources.length>12) err.push('Indica da 2 a 12 fonti.');
  else {
    let urls=new Set();
    for(const s of a.sources){if(!s||!string(s.name,2,100)||!safeHTTPS(s.url)||!string(s.note,10,350)) err.push('Ogni fonte richiede nome, URL HTTPS e nota di verifica.'); else urls.add(s.url)}
    if(urls.size!==a.sources.length) err.push('Fonti duplicate o non valide.');
  }
  if(!Array.isArray(a.sections)||a.sections.length<2||a.sections.length>10) err.push('Indica da 2 a 10 sezioni.');
  else for(const s of a.sections){
    if(!s||!string(s.heading,3,100)||!Array.isArray(s.paragraphs)||s.paragraphs.length<1||s.paragraphs.length>10||s.paragraphs.some(p=>!string(p,20,2500))) err.push('Ogni sezione richiede titolo e paragrafi testuali.');
    if(!s||!Array.isArray(s.refs)||s.refs.length<1||s.refs.some(r=>!Number.isInteger(r)||r<1||r>(a.sources?.length||0))) err.push('Ogni sezione richiede riferimenti numerici alle fonti.');
  }
  if(a.image!==undefined && a.image!==null){
    const i=a.image;
    if(!i||typeof i!=='object'||!/^\/assets\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(i.src||'')||!string(i.alt,5,160)||!string(i.credit,5,220)||!string(i.license,3,120)) err.push('Immagine facoltativa: percorso locale /assets/nome.webp (jpg/png ammessi), alt, credito e licenza obbligatori.');
  }
  return err;
}
export async function readSet(folder) {
  const dir=path.join(root,'content',folder);
  const items=[];
  for(const name of (await fs.readdir(dir)).filter(n=>n.endsWith('.json')).sort()){
    const item=JSON.parse(await fs.readFile(path.join(dir,name),'utf8'));
    const issues=validate(item);
    if(issues.length) throw Error(name+': '+issues.join(' '));
    if(name!==item.slug+'.json') throw Error('Nome file non corrispondente allo slug: '+name);
    if(item.image){await fs.access(path.join(root,item.image.src.slice(1)))}
    items.push(item);
  }
  return items.sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug));
}
export function normalize(a){return {slug:a.slug,title:a.title,summary:a.summary,category:a.category,type:a.type,date:a.date,sections:a.sections.map(s=>({heading:s.heading,paragraphs:s.paragraphs,refs:s.refs})),sources:a.sources.map(s=>({name:s.name,url:s.url,note:s.note})),...(a.image?{image:{src:a.image.src,alt:a.image.alt,credit:a.image.credit,license:a.image.license}}:{})}}
export function wordCount(a){return [a.summary,...a.sections.flatMap(s=>s.paragraphs)].join(' ').trim().split(/\s+/).length}
export function canonicalTitle(s){return String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
export function duplicate(a,others){return others.some(b=>a.slug===b.slug||canonicalTitle(a.title)===canonicalTitle(b.title))}
export async function saveDraft(a) {
 const errors=validate(a); if(errors.length) throw Error(errors.join(' '));
 a=normalize(a);
 if(a.image) await fs.access(path.join(root,a.image.src.slice(1)));
 if(duplicate(a,[...await readSet('drafts'),...await readSet('published')])) throw Error('Slug o titolo già presente. Controlla se è una notizia duplicata.');
 await fs.writeFile(path.join(root,'content','drafts',a.slug+'.json'),JSON.stringify(a,null,2)+'\n',{flag:'wx'});
 return a.slug;
}
export async function approveDraft(slug){
 if(!slugOK(slug)) throw Error('Slug non valido.');
 const drafts=await readSet('drafts'), published=await readSet('published');
 const a=drafts.find(x=>x.slug===slug);if(!a)throw Error('Bozza non trovata.');
 if(duplicate(a,published))throw Error('Articolo già presente.');
 const from=path.join(root,'content','drafts',slug+'.json'), to=path.join(root,'content','published',slug+'.json');
 await fs.copyFile(from,to,1); // COPYFILE_EXCL
 await fs.unlink(from);
}

// Importazione singola o multipla: tollera soltanto un eventuale blocco Markdown esterno.
export function parseBatch(raw){
 if(typeof raw!=='string')throw Error('Incolla o carica un file JSON.');
 const text=raw.trim().replace(/^\x60\x60\x60(?:json)?\s*\n([\s\S]*?)\n?\x60\x60\x60$/i,'$1').trim();
 let obj;try{obj=JSON.parse(text)}catch(err){throw Error('JSON non valido: '+err.message)}
 if(obj?.schema==='vistanotizie-release-v1')throw Error('Questo è un pacchetto di articoli approvati: allegalo alla chat per la verifica, non importarlo come bozza.');
 const list=Array.isArray(obj)?obj:(Array.isArray(obj?.articles)?obj.articles:[obj]);
 if(!list.length||list.length>20)throw Error('Importa da 1 a 20 articoli per volta.');
 return list;
}
export async function saveBatch(items){
 if(!Array.isArray(items)||!items.length||items.length>20)throw Error('Importa da 1 a 20 articoli per volta.');
 const existing=[...await readSet('drafts'),...await readSet('published')];
 const archived=await readSet('trash');
 const accepted=[],skipped=[],errors=[];
 for(let i=0;i<items.length;i++){
  const a=items[i],issues=validate(a);
  if(issues.length){errors.push('Articolo '+(i+1)+': '+issues.join(' '));continue}
  if(a.image){try{await fs.access(path.join(root,a.image.src.slice(1)))}catch{errors.push('Articolo '+(i+1)+': immagine locale mancante.');continue}}
  if(duplicate(a,[...existing,...accepted,...archived])){skipped.push(a.title);continue}
  accepted.push(normalize(a));
 }
 if(errors.length)throw Error('Nessuna bozza importata. '+errors.join(' | '));
 const written=[];
 try{
  for(const a of accepted){const f=articlePath('drafts',a.slug);await fs.writeFile(f,JSON.stringify(a,null,2)+'\n',{flag:'wx'});written.push(f)}
 }catch(err){
  await Promise.all(written.map(f=>fs.unlink(f).catch(()=>{})));
  throw err;
 }
 return {saved:accepted.map(a=>a.title),skipped};
}
function articlePath(folder,slug){
 if(!['drafts','published','trash'].includes(folder)||!slugOK(slug))throw Error('Articolo non valido.');
 return path.join(root,'content',folder,slug+'.json');
}
export async function getArticle(folder,slug){
 const f=articlePath(folder,slug);
 try{return JSON.parse(await fs.readFile(f,'utf8'))}catch{throw Error('Articolo non trovato.')}
}
export async function editDraft(slug,a){
 if(a?.slug!==slug)throw Error('Lo slug non può essere modificato.');
 await getArticle('drafts',slug);
 const issues=validate(a);if(issues.length)throw Error(issues.join(' '));
 if(a.image)await fs.access(path.join(root,a.image.src.slice(1)));
 const others=[...await readSet('drafts'),...await readSet('published')].filter(x=>x.slug!==slug);
 if(duplicate(a,others))throw Error('Titolo duplicato.');
 const f=articlePath('drafts',slug),tmp=f+'.tmp';
 await fs.writeFile(tmp,JSON.stringify(normalize(a),null,2)+'\n');
 await fs.rename(tmp,f);
}
export async function moveArticle(from,to,slug){
 if(![['published','drafts'],['drafts','trash'],['published','trash'],['trash','drafts']].some(([f,t])=>f===from&&t===to))throw Error('Spostamento non consentito.');
 const a=await getArticle(from,slug);
 if(to==='drafts'&&duplicate(a,[...await readSet('drafts'),...await readSet('published')].filter(x=>!(from==='published'&&x.slug===slug))))throw Error('Esiste già un articolo con lo stesso slug o titolo.');
 const source=articlePath(from,slug),dest=articlePath(to,slug);
 await fs.copyFile(source,dest,1);
 try{await fs.unlink(source)}catch(err){await fs.unlink(dest).catch(()=>{});throw err}
}
export function similar(a,b){
 if(a.type!=='notizia'||b.type!=='notizia'||a.slug===b.slug)return false;
 const days=Math.abs(Date.parse(a.date)-Date.parse(b.date))/86400000;
 if(days>4)return false;
 const words=s=>new Set(canonicalTitle(s).split(' ').filter(x=>x.length>3));
 const x=words(a.title),y=words(b.title);
 const common=[...x].filter(k=>y.has(k)).length;
 const jaccard=common/(new Set([...x,...y]).size||1);
 const shared=a.sources.some(s=>b.sources.some(t=>s.url===t.url));
 return jaccard>=0.45 || (shared&&jaccard>=0.20);
}
