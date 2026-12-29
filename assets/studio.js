(()=>{
 const file=document.querySelector('#jsonfile');
 file?.addEventListener('change',async()=>{const f=file.files[0];if(!f)return;const s=document.querySelector('#file-status');if(f.size>800000){s.textContent='File troppo grande (massimo 800 KB).';return}try{document.querySelector('#json').value=await f.text();s.textContent='File caricato: '+f.name}catch{s.textContent='Impossibile leggere il file.'}});
 const f=document.querySelector('#article-edit');if(!f)return;
 function renumber(){document.querySelectorAll('.edit-source [data-number]').forEach((el,i)=>el.textContent=(i+1))}
 function add(kind){const list=document.querySelector('#'+kind+'s'),max=kind==='section'?10:12;if(list.children.length>=max){alert('Raggiunto il numero massimo.');return}list.append(document.querySelector('#'+kind+'-template').content.cloneNode(true));renumber()}
 document.querySelector('#add-section').addEventListener('click',()=>add('section'));
 document.querySelector('#add-source').addEventListener('click',()=>add('source'));
 f.addEventListener('click',ev=>{if(ev.target.matches('[data-remove]')){const block=ev.target.closest('.edit-block');if(block.parentElement.children.length<=2){alert('Servono almeno due sezioni e due fonti.');return}block.remove();renumber()}});
 renumber();
 const value=(container,name)=>container.querySelector('[name="'+name+'"]').value.trim();
 const status=document.querySelector('#edit-status');const button=f.querySelector('[type=submit]');
 f.addEventListener('submit',async ev=>{
 ev.preventDefault();button.disabled=true;status.textContent='Salvataggio…';
 try{
 const a={slug:value(f,'slug'),title:value(f,'title'),summary:value(f,'summary'),category:value(f,'category'),type:value(f,'type'),date:value(f,'date'),
 sections:[...f.querySelectorAll('.edit-section')].map(s=>({heading:value(s,'heading'),paragraphs:value(s,'paragraphs').split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean),refs:value(s,'refs').split(',').map(x=>Number(x.trim()))})),
 sources:[...f.querySelectorAll('.edit-source')].map(s=>({name:value(s,'sourceName'),url:value(s,'sourceURL'),note:value(s,'sourceNote')}))};
 const file=f.elements.photo.files[0];let photo='';
 if(file&&file.size>2*1024*1024)throw Error('Massimo 2 MB.');
 if(file&&f.elements.removeImage?.checked)throw Error('Scegli una nuova foto oppure rimuovi quella attuale, non entrambe.');
 if(file&&!f.elements.rights.checked)throw Error('Conferma i diritti della fotografia.');
 if(file||(!f.elements.removeImage?.checked&&value(f,'existingImage'))){
  if(!value(f,'alt')||!value(f,'credit')||!value(f,'license'))throw Error('Indica descrizione, credito e licenza.');
  a.image={src:value(f,'existingImage'),alt:value(f,'alt'),credit:value(f,'credit'),license:value(f,'license')};
  if(file)photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Impossibile leggere la foto.'));reader.readAsDataURL(file)});
 }
 const body=new URLSearchParams({token:value(f,'token'),slug:a.slug,json:JSON.stringify(a),photo,rights:f.elements.rights.checked?'yes':''});
 const r=await fetch(f.action,{method:'POST',headers:{Accept:'application/json'},body});const result=await r.json();if(!r.ok)throw Error(result.error||'Errore nel salvataggio.');
 location.assign('/studio?edited=1#drafts');
 }catch(err){status.textContent=err.message;button.disabled=false}
 });
})();
