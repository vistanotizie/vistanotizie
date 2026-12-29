import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {root,categories,escape as e,readSet,validate,wordCount} from './editorial.mjs';
import {demo} from './demo.mjs';
import {domain,categoryDescriptions,seoHead,websiteData,articleData,sitemap} from './seo.mjs';
const types={notizia:'Attualità',guida:'Guida',approfondimento:'Approfondimento'};
const url=a=>'/articolo/'+a.slug+'/';
const date=d=>new Intl.DateTimeFormat('it-IT',{dateStyle:'long',timeZone:'Europe/Rome'}).format(new Date(d+'T12:00:00Z'));
const reading=a=>Math.max(1,Math.ceil(wordCount(a)/200))+' min di lettura';
const isAIImage=a=>a.image&&/generata con IA/i.test(a.image.credit);
const image=(a,eager=false)=>a.image?'<img src="'+e(a.image.src)+'" alt="'+e(a.image.alt)+'" decoding="async" loading="'+(eager?'eager':'lazy')+'"'+(eager?' fetchpriority="high"':'')+'>':'';
function cardImage(a,kind){
 if(!a.image)return '';
 return '<a class="story-img" href="'+url(a)+'" aria-label="Leggi '+e(a.title)+'">'+image(a,kind==='lead')+(isAIImage(a)?'<span class="image-note">Illustrazione IA</span>':'')+'</a>';
}
function shell({title,description,body,preview,canonical,indexable=false,article:articleMeta,structured,nav=true}){
 return '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+seoHead({title,description,canonical,indexable:!preview&&indexable,article:articleMeta,structured})+'<link rel="stylesheet" href="/assets/site.css"><script src="/assets/site.js" defer></script></head><body><a class="skip" href="#main">Salta al contenuto</a><header class="mast"><div class="mast-inner"><div class="brand-area"><a class="brand" href="/" aria-label="VistaNotizie homepage">vista<span>notizie</span><b>.</b></a><span class="tagline">Il mondo, in prospettiva.</span></div><div class="tools">'+(preview?'<a class="studio-link" href="/studio">Redazione</a>':'')+'<button id="theme" type="button" aria-label="Attiva tema scuro">◐ <span>Tema</span></button></div></div>'+(nav?'<nav aria-label="Sezioni" class="nav"><a href="/">In primo piano</a>'+Object.entries(categories).map(([k,v])=>'<a href="/categoria/'+k+'/">'+e(v)+'</a>').join('')+'<a href="/archivio/">Archivio</a></nav>':'')+'</header>'+(preview?'<div class="preview-notice">Anteprima locale · contenuti di prova e articoli approvati sul PC. Nessuna pubblicazione online.</div>':'')+'<main id="main" class="wrap">'+body+'</main><footer><div><a class="brand footer-brand" href="/">vista<span>notizie</span><b>.</b></a><p>Le notizie spiegate, confrontate e approfondite.</p></div><nav><a href="/archivio/">Archivio</a><a href="/metodo/">Metodo editoriale</a>'+(!preview?'<a href="/redazione/">Redazione</a>':'')+'</nav></footer></body></html>';
}
function meta(a){return '<div class="meta"><span class="category">'+e(categories[a.category])+'</span><span class="dot">·</span><span>'+e(reading(a))+'</span></div>';}
function card(a,kind=''){
 return '<article class="story '+kind+(a.image?' has-image':'')+'">'+cardImage(a,kind)+'<div class="story-copy">'+meta(a)+'<h2><a href="'+url(a)+'">'+e(a.title)+'</a></h2><p>'+e(a.summary)+'</p><div class="story-foot"><time datetime="'+e(a.date)+'">'+e(date(a.date))+'</time><a href="'+url(a)+'" aria-label="Leggi '+e(a.title)+'">Leggi <span aria-hidden="true">→</span></a></div></div></article>';
}
const empty='<div class="empty"><h2>Gli articoli arriveranno qui.</h2><p>La redazione sta preparando nuovi contenuti.</p></div>';
function home(articles,preview,indexable){
 const featured=articles.slice(0,4);
 const hero=featured.length?'<section class="lead-grid'+(featured.length===1?' single-lead':'')+'">'+card(featured[0],'lead')+(featured.length>1?'<div class="side"><h2 class="small-header">Da leggere</h2>'+featured.slice(1).map(a=>card(a,'compact')).join('')+'</div>':'')+'</section>':empty;
 const cats=Object.entries(categories).map(([k,v])=>{const list=articles.filter(a=>a.category===k&&!featured.some(f=>f.slug===a.slug)).slice(0,3);return list.length?'<section class="section"><div class="section-head"><h2>'+e(v)+'</h2><a href="/categoria/'+k+'/">Tutti gli articoli →</a></div><div class="cards">'+list.map(a=>card(a)).join('')+'</div></section>':''}).join('');
 return shell({title:'VistaNotizie — Il mondo, in prospettiva',description:'Notizie di attualità, economia, tecnologia e territorio, spiegate con fonti consultabili, guide pratiche e approfondimenti.',canonical:'/',preview,indexable,structured:websiteData(),body:'<div class="edition"><h1>In primo piano</h1><span>'+e(articles.length?('Ultima edizione · '+date(articles[0].date)):'In preparazione')+'</span></div>'+hero+cats});
}
function article(a,articles,preview,indexable=false,draft=false){
 const related=articles.filter(x=>x.slug!==a.slug).sort((x,y)=>Number(y.category===a.category)-Number(x.category===a.category)).slice(0,3);
 const references=a.sources.map((s,i)=>'<li id="fonte-'+(i+1)+'"><a href="'+e(s.url)+'" target="_blank" rel="noopener noreferrer">'+e(s.name)+' ↗</a><p>'+e(s.note)+'</p></li>').join('');
 const copy=a.sections.map(s=>'<section class="article-section"><h2>'+e(s.heading)+'</h2>'+s.paragraphs.map(p=>'<p>'+e(p)+'</p>').join('')+'<p class="references">Fonti: '+s.refs.map(i=>'<a href="#fonte-'+i+'">['+i+']</a>').join(' ')+'</p></section>').join('');
 const visual=a.image?'<figure class="article-image">'+image(a,true)+'<figcaption>'+e(a.image.credit)+' · '+e(a.image.license)+'</figcaption></figure>':'';
 return shell({title:a.title+' | VistaNotizie',description:a.summary,preview,canonical:url(a),indexable,article:a,structured:articleData(a,url(a)),body:'<div class="crumb"><a href="/">Home</a> / <a href="/categoria/'+e(a.category)+'/">'+e(categories[a.category])+'</a></div><article class="article"><header class="article-head">'+meta(a)+'<span class="article-type">'+e(draft?'Bozza da revisionare':types[a.type])+'</span><h1>'+e(a.title)+'</h1><p class="dek">'+e(a.summary)+'</p><div class="article-info"><span>Redazione VistaNotizie · assistita da AI</span><time datetime="'+e(a.date)+'">'+e(date(a.date))+'</time><button id="copy-link" type="button">Copia link</button><span id="copy-status" role="status"></span></div></header>'+visual+'<div class="reading-grid'+(!related.length?' solo':'')+'"><div class="article-text">'+copy+'<section class="sources"><h2>Fonti consultate</h2><ol>'+references+'</ol></section><a class="return" href="/archivio/">← Torna all’archivio</a></div>'+(related.length?'<aside class="related"><h2>Leggi anche</h2>'+related.map(x=>'<a href="'+url(x)+'"><span class="category">'+e(categories[x.category])+'</span><strong>'+e(x.title)+'</strong></a>').join('')+'</aside>':'')+'</div></article>'});
}
function listing(title,items,preview,canonical,indexable,description,search=false){
 return shell({title:title+' | VistaNotizie',description,preview,canonical,indexable,body:'<div class="edition"><h1>'+e(title)+'</h1><span>'+items.length+' articoli</span></div>'+(search?'<label class="search-label" for="search">Cerca nell’archivio</label><input id="search" type="search" placeholder="Titolo, argomento o categoria"><p id="search-count" role="status"></p>':'')+(items.length?'<div class="archive cards" id="archive">'+items.map(a=>'<div data-search="'+e(a.title+' '+a.summary+' '+categories[a.category])+'">'+card(a)+'</div>').join('')+'</div>':empty)});
}
export async function build({preview=false}={}){
 const out=path.join(root,preview?'.preview':'dist');
 const published=await readSet('published');
 const articles=preview&&!published.length?demo:published;
 const drafts=preview?await readSet('drafts'):[];
 // Vercel Preview deployments contain only approved articles, never local drafts.
 const environment=process.env.VERCEL_ENV||process.env.VERCEL_TARGET_ENV;
 const indexable=!preview&&published.length>0&&(environment?environment==='production':!process.env.VERCEL);
 for(const a of [...articles,...drafts]){const errors=validate(a);if(errors.length)throw Error(a.slug+': '+errors.join(' '))}
 await fs.rm(out,{recursive:true,force:true});
 await fs.mkdir(path.join(out,'assets'),{recursive:true});
 for(const name of ['site.css','site.js','redazione.css']) await fs.copyFile(path.join(root,'assets',name),path.join(out,'assets',name));
 for(const a of [...articles,...drafts]) if(a.image) await fs.copyFile(path.join(root,a.image.src.slice(1)),path.join(out,a.image.src.slice(1)));
 async function write(name,content){const f=path.join(out,name);await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f,content)}
 await write('index.html',home(articles,preview,indexable));
 for(const a of articles)await write('articolo/'+a.slug+'/index.html',article(a,articles,preview,indexable));
 for(const a of drafts)await write('bozza/'+a.slug+'/index.html',article(a,articles,true,false,true));
 for(const [k,v] of Object.entries(categories)){
  const items=articles.filter(a=>a.category===k);
  await write('categoria/'+k+'/index.html',listing(v,items,preview,'/categoria/'+k+'/',indexable&&items.length>0,categoryDescriptions[k]));
 }
 await write('archivio/index.html',listing('Archivio',articles,preview,'/archivio/',indexable,'Consulta e cerca tutti gli articoli, le guide e gli approfondimenti pubblicati da VistaNotizie.',true));
 await write('metodo/index.html',shell({title:'Metodo editoriale | VistaNotizie',description:'Le regole editoriali di VistaNotizie',preview,canonical:'/metodo/',indexable,body:'<div class="policy"><h1>Metodo editoriale</h1><p>VistaNotizie propone notizie e approfondimenti assistiti da intelligenza artificiale. L’obiettivo è spiegare i fatti e le loro implicazioni, indicando le fonti e distinguendo le informazioni confermate dalle incertezze.</p><h2>Verifica</h2><p>Ogni articolo è accompagnato da riferimenti consultabili e richiede una revisione prima di entrare nell’archivio pubblico. Non copiamo integralmente articoli di altri editori. Le immagini, quando presenti, richiedono crediti e licenza. Il numero di fonti da solo non garantisce attendibilità.</p><h2>Limiti</h2><p>Le informazioni possono essere incomplete o cambiare. Per decisioni mediche, legali, finanziarie o di sicurezza, consulta le fonti ufficiali e professionisti qualificati. Il portale non è un servizio di emergenza.</p></div>'}));
 await write('404.html',shell({title:'Pagina non trovata | VistaNotizie',description:'Pagina non trovata',preview,indexable:false,body:'<div class="empty"><h1>Pagina non trovata</h1><a href="/">Torna alla home →</a></div>'}));
 const paths=indexable?['/','/archivio/','/metodo/',...Object.keys(categories).filter(k=>published.some(a=>a.category===k)).map(k=>'/categoria/'+k+'/'),...published.map(url)]:[];
 // Local drafts stay local; on public non-production builds allow crawlers to read noindex.
 await write('robots.txt',preview?'User-agent: *\nDisallow: /\n':'User-agent: *\nAllow: /\n'+(indexable?'Sitemap: '+domain+'/sitemap.xml\n':''));
 await write('sitemap.xml',sitemap(paths));
 return {out,articleCount:articles.length,draftCount:drafts.length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const r=await build();console.log('Build statica:',r.articleCount,'articoli approvati ·',r.out)}
