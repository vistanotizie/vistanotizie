import {categories,escape as e} from './editorial.mjs';

export const domain='https://vistanotizie.it';
export const categoryDescriptions={
  attualita:'Notizie di attualità spiegate con fonti consultabili: fatti, contesto e conseguenze per i lettori.',
  economia:'Economia, lavoro, consumi e risparmio: notizie e approfondimenti per comprendere i cambiamenti.',
  tecnologia:'Tecnologia, intelligenza artificiale e sicurezza digitale: notizie spiegate e approfondimenti pratici.',
  guide:'Guide utili per orientarsi fra servizi, consumi, strumenti digitali e informazioni di uso quotidiano.',
  territorio:'Notizie e approfondimenti sul territorio, con attenzione alla Romagna e a San Marino.',
  approfondimenti:'Approfondimenti per capire meglio temi di attualità, tecnologia, economia e vita quotidiana.'
};
const publisher=()=>({'@type':'Organization','@id':domain+'/#editore',name:'VistaNotizie',url:domain+'/'});
const author=()=>({'@type':'Organization','@id':domain+'/metodo/#redazione',name:'Redazione VistaNotizie',url:domain+'/metodo/'});
const property=(key,value)=>'<meta property="'+e(key)+'" content="'+e(value)+'">';
const named=(key,value)=>'<meta name="'+e(key)+'" content="'+e(value)+'">';

// Escape raw HTML script delimiters without corrupting the JSON data.
export function jsonLd(data){
 return '<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')+'</script>';
}
export function websiteData(){
 return {'@context':'https://schema.org','@graph':[
  {'@type':'WebSite','@id':domain+'/#sito',url:domain+'/',name:'VistaNotizie',inLanguage:'it',publisher:{'@id':domain+'/#editore'}},
  publisher()
 ]};
}
export function articleData(a,canonical){
 const full=domain+canonical;
 const item={
  '@type':a.type==='notizia'?'NewsArticle':'Article',
  '@id':full+'#articolo',
  url:full,mainEntityOfPage:{'@type':'WebPage','@id':full},
  headline:a.title,description:a.summary,articleSection:categories[a.category],
  inLanguage:'it',datePublished:a.date,author:author(),publisher:publisher(),
  citation:a.sources.map(s=>s.url)
 };
 if(a.image)item.image=[domain+a.image.src];
 const breadcrumbs={'@type':'BreadcrumbList','@id':full+'#percorso',itemListElement:[
  {'@type':'ListItem',position:1,name:'Home',item:domain+'/'},
  {'@type':'ListItem',position:2,name:categories[a.category],item:domain+'/categoria/'+a.category+'/'},
  {'@type':'ListItem',position:3,name:a.title,item:full}
 ]};
 return {'@context':'https://schema.org','@graph':[item,breadcrumbs]};
}

export function seoHead({title,description,canonical,indexable=false,article,structured}){
 let html='<title>'+e(title)+'</title>'+named('description',description)
  +named('robots',indexable?'index,follow,max-image-preview:large':'noindex,nofollow');
 // Protected/local/empty pages have no canonical pointing at a different version.
 if(!indexable||!canonical)return html;
 const full=domain+canonical;
 html+='<link rel="canonical" href="'+e(full)+'">'
  +property('og:site_name','VistaNotizie')+property('og:locale','it_IT')
  +property('og:type',article?'article':'website')+property('og:url',full)
  +property('og:title',article?.title||title)+property('og:description',description)
  +named('twitter:card',article?.image?'summary_large_image':'summary')
  +named('twitter:title',article?.title||title)+named('twitter:description',description);
 if(article){
  html+=property('article:section',categories[article.category]);
  if(article.image){
   const imageUrl=domain+article.image.src;
   html+=property('og:image',imageUrl)+property('og:image:alt',article.image.alt)
    +named('twitter:image',imageUrl)+named('twitter:image:alt',article.image.alt);
  }
 }
 if(structured)html+=jsonLd(structured);
 return html;
}

export function sitemap(paths){
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  +paths.map(p=>'  <url><loc>'+e(domain+p)+'</loc></url>').join('\n')+'\n</urlset>\n';
}
