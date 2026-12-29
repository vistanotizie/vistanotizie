import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {escape as e,categories,validate,slugOK} from './editorial.mjs';
import {GitHubStore} from './online-store.mjs';

const COOKIE='__Host-vista-redazione';
const TTL=8*3600;
const statusLabel={draft:'Da revisionare',approved:'Approvato',publishing:'Invio in sospeso',published:'Inviato al sito',discarded:'Scartato'};
function constant(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function session(key,now){const payload=(Math.floor(now/1000)+TTL)+'.'+randomBytes(24).toString('hex');return payload+'.'+createHmac('sha256',key).update('session:'+payload).digest('hex')}
function checkSession(req,key,now){
 const token=req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!token||!/^\d{10,12}\.[a-f0-9]{48}\.[a-f0-9]{64}$/.test(token))return false;
 const [expires,nonce,mac]=token.split('.');
 const time=Math.floor(now/1000);
 return +expires>time&&+expires<=time+TTL&&constant(mac,createHmac('sha256',key).update('session:'+expires+'.'+nonce).digest('hex'));
}
function response(html,status=200,extra={}){
 return new Response(html,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Vary":"Cookie",...extra}});
}
const cookie=value=>COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(value?TTL:0);
const url='/redazione/';
function layout(body,{signed=false,message='',error=false}={}){
 return '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Redazione | VistaNotizie</title><link rel="stylesheet" href="/assets/site.css"><link rel="stylesheet" href="/assets/redazione.css"></head><body><header class="mast"><div class="mast-inner"><div class="brand-area"><a class="brand" href="/">vista<span>notizie</span><b>.</b></a></div><div class="tools">'+(signed?'<a class="studio-link" href="'+url+'">Redazione</a><form method="post" action="'+url+'"><button name="action" value="logout">Esci</button></form>':'<a class="studio-link" href="/">Vai al sito</a>')+'</div></div></header><main class="wrap online-studio">'+(message?'<p role="status" class="message'+(error?' error':'')+'">'+e(message)+'</p>':'')+body+'</main><footer><p>VistaNotizie · Area riservata</p></footer></body></html>';
}
function login(message=''){return layout('<section class="login-panel"><h1>Redazione</h1><p>Accedi alla tua area riservata.</p><form method="post" action="'+url+'"><label for="key">Chiave di accesso</label><input id="key" name="key" type="password" maxlength="64" required autocomplete="current-password"><button class="primary" name="action" value="login">Accedi</button></form></section>',{message,error:!!message})}
function hidden(name,value){return '<input type="hidden" name="'+e(name)+'" value="'+e(value)+'">'}
function actionForm(slug,sha,action,label,cls=''){return '<form method="post" action="'+url+'">'+hidden('slug',slug)+hidden('sha',sha)+'<button class="'+cls+'" name="action" value="'+action+'">'+label+'</button></form>'}
function dashboard(data,enabled,branch,message=''){
 const entries=data.entries,drafts=entries.filter(x=>x.record.status==='draft'),ready=entries.filter(x=>['approved','publishing'].includes(x.record.status));
 const row=({sha,record:r},select=false)=>'<li class="record">'+(select&&enabled?'<label class="choose"><input type="checkbox" name="selected" value="'+e(r.article.slug+':'+sha)+'" form="publish"><span class="sr-only">Seleziona '+e(r.article.title)+'</span></label>':'')+'<div class="record-content"><span class="kicker">'+e(statusLabel[r.status])+' · '+e(categories[r.article.category])+' · '+e(r.article.date)+'</span><h3>'+e(r.article.title)+'</h3><p>'+e(r.article.summary)+'</p><div class="record-actions"><a class="button-link" href="'+url+'?slug='+encodeURIComponent(r.article.slug)+'">Leggi'+(r.status==='draft'?' e modifica':'')+'</a>'+(r.status==='approved'?actionForm(r.article.slug,sha,'reopen','Riapri'):'')+'</div></div></li>';
 return layout('<div class="studio-heading"><div><h1>Redazione</h1><p>Controlla le fonti e approva gli articoli prima di inviarli al sito.</p></div><a class="button-link" href="'+url+'">Aggiorna elenco</a></div><div class="stats"><div><span>Da revisionare</span><b>'+drafts.length+'</b></div><div><span>Approvati / in sospeso</span><b>'+ready.length+'</b></div><div><span>Inviati al sito</span><b>'+data.issued+'</b></div></div><section><h2>Da revisionare</h2>'+(drafts.length?'<ul>'+drafts.map(x=>row(x)).join('')+'</ul>':'<p>Nessuna bozza in attesa.</p>')+'</section><section><h2>Pronti per l’invio</h2>'+(ready.length?'<ul>'+ready.map(x=>row(x,true)).join('')+'</ul>':'<p>Nessun articolo approvato.</p>')+(enabled?'<form id="publish" method="post" action="'+url+'"><label class="check"><input type="checkbox" name="confirm" value="yes" required> Confermo l’invio degli articoli selezionati '+(branch==='main'?'al portale pubblico.':'al ramo di prova, senza pubblicazione online.')+'</label><button name="action" value="publish" class="primary" '+(!ready.length?'disabled':'')+'>'+(branch==='main'?'Pubblica articoli selezionati':'Invia al ramo di prova')+'</button></form>':'<p class="message">Invio disabilitato fino al completamento della configurazione.</p>')+'</section>',{signed:true,message});
}
const field=(label,name,value,rows=0)=>'<label>'+e(label)+(rows?'<textarea name="'+e(name)+'" rows="'+rows+'">'+e(value)+'</textarea>':'<input name="'+e(name)+'" value="'+e(value)+'" required>')+'</label>';
function articleView({sha,record:r}){
 const a=r.article, editable=r.status==='draft';
 let article='<article class="article-preview"><span class="kicker">'+e(statusLabel[r.status])+' · '+e(categories[a.category])+'</span><h1>'+e(a.title)+'</h1><p class="dek">'+e(a.summary)+'</p>';
 if(r.imageBase64&&a.image)article+='<figure><img alt="'+e(a.image.alt)+'" src="data:image/'+(a.image.src.endsWith('.jpg')?'jpeg':a.image.src.split('.').pop())+';base64,'+e(r.imageBase64)+'"><figcaption>'+e(a.image.credit)+'</figcaption></figure>';
 article+=a.sections.map(s=>'<section><h2>'+e(s.heading)+'</h2>'+s.paragraphs.map(p=>'<p>'+e(p)+'</p>').join('')+'<small>Fonti: '+s.refs.map(x=>'<a href="#fonte-'+x+'">['+x+']</a>').join(' ')+'</small></section>').join('')+'<section><h2>Fonti consultate</h2><ol>'+a.sources.map((s,i)=>'<li id="fonte-'+(i+1)+'"><a href="'+e(s.url)+'" target="_blank" rel="noopener noreferrer">'+e(s.name)+' ↗</a><p>'+e(s.note)+'</p></li>').join('')+'</ol></section></article>';
 let actions='';
 if(editable)actions='<div class="review-actions"><form method="post" action="'+url+'">'+hidden('slug',a.slug)+hidden('sha',sha)+'<label class="check"><input type="checkbox" name="reviewed" value="yes" required> Ho verificato testo, fonti, originalità ed eventuali diritti delle immagini.</label><button name="action" value="approve" class="primary">Approva articolo</button></form>'+actionForm(a.slug,sha,'discard','Scarta articolo')+'</div>';
 else if(r.status==='approved')actions='<div class="review-actions">'+actionForm(a.slug,sha,'reopen','Riapri per modificare')+actionForm(a.slug,sha,'discard','Scarta articolo')+'</div>';
 let edit='';
 if(editable){
 const select=(name,opts,value)=>'<select name="'+name+'">'+opts.map(([key,label])=>'<option value="'+e(key)+'"'+(key===value?' selected':'')+'>'+e(label)+'</option>').join('')+'</select>';
 edit='<details class="edit-panel"><summary>Modifica articolo</summary><form method="post" action="'+url+'">'+hidden('slug',a.slug)+hidden('sha',sha)+field('Titolo','title',a.title)+field('Sommario','summary',a.summary,3)+'<label>Categoria'+select('category',Object.entries(categories),a.category)+'</label><label>Tipo'+select('type',[['notizia','Notizia'],['guida','Guida'],['approfondimento','Approfondimento']],a.type)+'</label>'+a.sections.map((s,i)=>'<fieldset><legend>Sezione '+(i+1)+'</legend>'+field('Intestazione','heading'+i,s.heading)+field('Testo (separa i paragrafi con una riga vuota)','paragraphs'+i,s.paragraphs.join('\n\n'),8)+field('Numeri delle fonti, separati da virgola','refs'+i,s.refs.join(', '))+'</fieldset>').join('')+a.sources.map((s,i)=>'<fieldset><legend>Fonte '+(i+1)+'</legend>'+field('Nome','sourceName'+i,s.name)+field('URL','sourceURL'+i,s.url)+field('Nota','sourceNote'+i,s.note,3)+'</fieldset>').join('')+'<button class="primary" name="action" value="edit">Salva modifiche</button></form></details>';
 }
 return layout('<a class="return" href="'+url+'">← Torna alla redazione</a>'+article+actions+edit,{signed:true});
}
async function params(req){
 const type=req.headers.get('content-type')||'';
 if(!type.startsWith('application/x-www-form-urlencoded'))throw Error('Formato richiesta non valido.');
 const reader=req.body?.getReader();if(!reader)throw Error('Richiesta mancante.');
 let size=0;const bufs=[];
 while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>180000){await reader.cancel();throw Error('Richiesta troppo grande.')}bufs.push(Buffer.from(value))}
 return new URLSearchParams(Buffer.concat(bufs).toString('utf8'));
}
function edited(a,f){
 return {...a,title:f.get('title'),summary:f.get('summary'),category:f.get('category'),type:f.get('type'),
 sections:a.sections.map((s,i)=>({heading:f.get('heading'+i),paragraphs:(f.get('paragraphs'+i)||'').split(/\r?\n\s*\r?\n/).map(x=>x.trim()).filter(Boolean),refs:(f.get('refs'+i)||'').split(',').map(x=>Number(x.trim()))})),
 sources:a.sources.map((s,i)=>({name:f.get('sourceName'+i),url:f.get('sourceURL'+i),note:f.get('sourceNote'+i)}))};
}
export function createPanel({env=process.env,store,clock=()=>Date.now()}={}){
 return async req=>{
 const key=env.REDAZIONE_ACCESS_KEY||'',origin=env.REDAZIONE_ORIGIN||'',branch=env.REDAZIONE_TARGET_BRANCH||'preview-v2.2';
 const enabled=env.REDAZIONE_PUBLISH_ENABLED==='yes'&&['preview-v2.2','main'].includes(branch);
 // The service stays closed until a strong, 256-bit hex key and a specific HTTPS origin are configured.
 let validOrigin=false;try{const u=new URL(origin);validOrigin=u.origin===origin&&u.protocol==='https:'}catch{}
 if(!/^[a-f0-9]{64}$/.test(key)||!validOrigin||(!store&&!env.REDAZIONE_GITHUB_TOKEN))return response(layout('<h1>Redazione non configurata</h1><p>Accesso non disponibile.</p>'),503);
 const address=new URL(req.url);
 if(address.origin!==origin)return response(layout('<h1>Accesso non disponibile</h1>'),403);
 const db=store||new GitHubStore({token:env.REDAZIONE_GITHUB_TOKEN,approvalKey:key});
 const signed=checkSession(req,key,clock());
 if(!['GET','POST'].includes(req.method))return response('Metodo non consentito',405);
 try{
  if(req.method==='GET'){
   if(!signed)return response(login());
   const slug=address.searchParams.get('slug');
   if(slug){if(!slugOK(slug))throw Error('Articolo non valido.');return response(articleView(await db.record(await db.privateSnapshot(),slug)))}
   return response(dashboard(await db.dashboard(),enabled,branch));
  }
  if(req.headers.get('origin')!==origin)return response('Origine non consentita',403);
  const f=await params(req),action=f.get('action');
  if(action==='login'){
   if(!constant(f.get('key'),key))return response(login('Chiave di accesso non valida.'),401);
   return response('',303,{'Location':url,'Set-Cookie':cookie(session(key,clock()))});
  }
  if(!signed)return response(login('Accedi nuovamente.'),401);
  if(action==='logout')return response('',303,{'Location':url,'Set-Cookie':cookie('')});
  if(action==='publish'){
    if(!enabled||f.get('confirm')!=='yes')throw Error('Invio non autorizzato.');
    const selection=f.getAll('selected').map(x=>{const [slug,sha,...rest]=x.split(':');if(rest.length||!slugOK(slug)||!sha||!/^[a-f0-9]{40}$/.test(sha))throw Error('Selezione non valida.');return {slug,sha}});
    const commit=await db.publish(selection,branch);
    return response(dashboard(await db.dashboard(),enabled,branch,'Articoli inviati a GitHub ('+commit.slice(0,7)+'). '+(branch==='main'?'Attendi la conclusione del deployment per vederli online.':'Ramo di prova: nessuna pubblicazione online.')));
  }
  const slug=f.get('slug'),sha=f.get('sha');if(!slugOK(slug)||!sha||!/^[a-f0-9]{40}$/.test(sha))throw Error('Articolo non valido.');
  if(action==='approve'&&f.get('reviewed')!=='yes')throw Error('Conferma la revisione delle fonti.');
  let article;
  if(action==='edit'){const item=await db.record(await db.privateSnapshot(),slug);if(item.sha!==sha)throw Error('La bozza è cambiata.');article=edited(item.record.article,f);const errs=validate(article);if(errs.length)throw Error(errs.join(' '))}
  await db.change({slug,sha,action,article});
  return response('',303,{'Location':url});
 }catch(err){
  // Do not leak infrastructure credentials or raw provider payloads.
  const message=err instanceof Error&&err.message.length<260&&!err.message.includes('https://api.github.com')?err.message:'Operazione non riuscita. Riprova.';
  return response(layout('<h1>Operazione non completata</h1><a class="button-link" href="'+url+'">Torna alla redazione</a>',{signed,message,error:true}),400);
 }
 };
}
