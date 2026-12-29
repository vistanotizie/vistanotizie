import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {root,escape as e,readSet,parseBatch,saveBatch,approveDraft,getArticle,editDraft,moveArticle,validate} from './editorial.mjs';
import {storePhoto} from './photos.mjs';
import {makeRelease,italyDate} from './edition.mjs';
import {studioPage,editPage} from './studio.mjs';
import {build} from './build.mjs';
const port=Number(process.env.PORT||3000), host='127.0.0.1';
const token=randomBytes(32).toString('hex');
const preview=path.join(root,'.preview');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
function send(res,status,body,type='text/html; charset=utf-8',extra={}){res.writeHead(status,{...extra,'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});res.end(body)}
function json(res,status,body){return send(res,status,JSON.stringify(body),'application/json; charset=utf-8')}
async function studio(message='',error=false,input=''){return studioPage({token,drafts:await readSet('drafts'),published:await readSet('published'),trash:await readSet('trash'),message,error,input})}
let busy=false;
await build({preview:true});
http.createServer(async(req,res)=>{
 try{
 if(![host+':'+port,'localhost:'+port].includes(req.headers.host))return send(res,403,'Host non consentito');
 const u=new URL(req.url,'http://'+host+':'+port);
 const action=u.pathname.split('/')[2],actions=['import','approve','edit','reopen','trash','restore','export'];
 if(req.method==='POST'&&u.pathname.startsWith('/studio/')&&actions.includes(action)){
   const api=action==='edit';
   const fail=(status,message)=>api?json(res,status,{error:message}):send(res,status,e(message));
   if(!['http://'+host+':'+port,'http://localhost:'+port].includes(req.headers.origin))return fail(403,'Origine non consentita. Apri il pannello direttamente su localhost.');
   if(busy)return fail(409,'Operazione in corso, riprova.');
   busy=true;
   let input='';
   try{
    let data='';for await(const chunk of req){data+=chunk;if(data.length>8_000_000){return fail(413,'Richiesta troppo grande')}}
    const formData=new URLSearchParams(data);
    if(formData.get('token')!==token)return fail(403,'Token non valido. Ricarica la redazione.');
    if(action==='export'){
      const pack=await makeRelease(formData.getAll('selected'));
      return send(res,200,JSON.stringify(pack,null,2)+'\n','application/json; charset=utf-8',{'Content-Disposition':'attachment; filename="VistaNotizie-edizione-'+italyDate()+'.json"'});
    }
    let msg;const slug=formData.get('slug');
    if(action==='import'){input=formData.get('json')||'';const result=await saveBatch(parseBatch(input));msg=result.saved.length+' bozze importate. '+(result.skipped.length?'Duplicati saltati: '+result.skipped.join(' · '):'Apri le anteprime e verifica le fonti.')}
    else if(action==='approve'){if(formData.get('reviewed')!=='yes')throw Error('Conferma la revisione prima di approvare.');await approveDraft(slug);msg='Articolo approvato in locale. Non è stato pubblicato su internet.'}
    else if(action==='reopen'){await moveArticle('published','drafts',slug);msg='Articolo riportato tra le bozze.'}
    else if(action==='trash'){await moveArticle(formData.get('from'),'trash',slug);msg='Articolo spostato nel cestino. Puoi ripristinarlo.'}
    else if(action==='restore'){await moveArticle('trash','drafts',slug);msg='Articolo ripristinato come bozza.'}
    else{
      const a=JSON.parse(formData.get('json')||'');
      const old=await getArticle('drafts',slug);
      if(a?.slug!==slug)throw Error('Slug non valido.');
      const photo=formData.get('photo');
      if(photo){if(formData.get('rights')!=='yes')throw Error('Conferma i diritti della fotografia.');if(!a.image)throw Error('Metadati della fotografia mancanti.');a.image.src='/assets/foto-temporanea.jpg';const issues=validate(a);if(issues.length)throw Error(issues.join(' '));a.image.src=await storePhoto(photo)}
      else if(a.image?.src&&a.image.src!==old.image?.src)throw Error('Carica il nuovo file attraverso il selettore della fotografia.');
      await editDraft(slug,a);
    }
    await build({preview:true});
    return api?json(res,200,{ok:true}):send(res,200,await studio(msg));
   }catch(err){return api?json(res,400,{error:err.message}):send(res,400,await studio(err.message,true,input))}finally{busy=false}
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Metodo non consentito');
 if(u.pathname==='/studio'||u.pathname==='/studio/')return send(res,200,await studio(u.searchParams.has('edited')?'Bozza modificata. Verifica e approva quando pronta.':''));
 if(u.pathname==='/studio/edit'){const a=await getArticle('drafts',u.searchParams.get('slug'));return send(res,200,editPage(a,token))}
 if(['/studio.css','/studio.js'].includes(u.pathname)){const file=path.join(root,'assets',u.pathname.slice(1));return send(res,200,await fs.readFile(file),mime[path.extname(file)])}
 let name=decodeURIComponent(u.pathname);if(name.includes('\\')||name.includes('\0'))return send(res,400,'Percorso non valido');
 let f=path.resolve(preview,'.'+name);if(f!==preview&&!f.startsWith(preview+path.sep))return send(res,403,'Percorso non consentito');
 try{if((await fs.stat(f)).isDirectory())f=path.join(f,'index.html');const buf=await fs.readFile(f);return send(res,200,req.method==='HEAD'?'':buf,mime[path.extname(f)]||'application/octet-stream')}catch{return send(res,404,await fs.readFile(path.join(preview,'404.html')))}
 }catch(err){send(res,500,'Errore locale: '+e(err.message))}
}).listen(port,host,()=>console.log('VistaNotizie 2.2: http://localhost:'+port+'\nRedazione locale: http://localhost:'+port+'/studio\nPremi Ctrl+C per arrestare.'));
