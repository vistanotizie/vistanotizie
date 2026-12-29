(()=>{const root=document.documentElement;
try{root.dataset.theme=localStorage.getItem('vista-theme')|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}
const toggle=document.querySelector('#theme');function label(){toggle?.setAttribute('aria-label',root.dataset.theme==='dark'?'Attiva tema chiaro':'Attiva tema scuro')}; label();
toggle?.addEventListener('click',()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('vista-theme',root.dataset.theme)}catch{}label()});
document.querySelector('#copy-link')?.addEventListener('click',async()=>{const info=document.querySelector('#copy-status');try{await navigator.clipboard.writeText(location.href);info.textContent='Link copiato'}catch{info.textContent='Copia l’indirizzo dalla barra del browser.'}});
const search=document.querySelector('#search');const entries=[...document.querySelectorAll('[data-search]')];search?.addEventListener('input',()=>{let q=search.value.toLocaleLowerCase('it').trim(),n=0;for(let node of entries){node.hidden=!node.dataset.search.toLocaleLowerCase('it').includes(q);if(!node.hidden)n++}document.querySelector('#search-count').textContent=n+' risultati'});
})();
