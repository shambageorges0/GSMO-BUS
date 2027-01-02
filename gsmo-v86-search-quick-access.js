/* GSMO/BUS V86 — recherche générale, accès rapide et tri explicite */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const client=()=>window.GSMOSupabase||null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 let timer=null,lastQuery='',products=[];
 function installSearch(){
  const app=$('app'),nav=$('nav');if(!app||!nav||$('gsmoGlobalSearch'))return;
  const box=document.createElement('section');box.id='gsmoGlobalSearch';
  box.style.cssText='position:relative;margin:10px 0;padding:12px;border:1px solid #0e7490;border-radius:12px;background:#f0f9ff;z-index:20';
  box.innerHTML='<label for="gsmoGlobalSearchInput" style="font-weight:700">🔎 Recherche rapide — produits, menus et fonctions</label><input id="gsmoGlobalSearchInput" type="search" autocomplete="off" placeholder="Ex. Coca-Cola, stock, enregistrer une vente, comptes…" style="width:100%;box-sizing:border-box;padding:13px;border:1px solid #0891b2;border-radius:9px;font-size:16px"><div id="gsmoGlobalSearchResults" role="listbox" style="display:none;max-height:320px;overflow:auto;margin-top:8px;background:white;border:1px solid #cbd5e1;border-radius:9px"></div>';
  nav.parentElement.insertBefore(box,nav);
  const input=$('gsmoGlobalSearchInput'),results=$('gsmoGlobalSearchResults');
  function menuEntries(q){
   const entries=[...nav.querySelectorAll('button[data-sec]')].map(b=>({type:'menu',label:b.textContent.trim(),section:b.dataset.sec}));
   const extra=[{label:'Enregistrer une vente',section:'newSale'},{label:'Stock / Produits',section:'products'},{label:'Accueil',section:'dashboard'}];
   const role=window.GSMOCurrentUser?.role;
   if(['patron','vendeur','associe'].includes(role))entries.push(...extra);
   const seen=new Set();return entries.filter(x=>{const k=x.section;if(seen.has(k))return false;seen.add(k);return norm(x.label).includes(norm(q));});
  }
  function render(q,found){
   const menus=menuEntries(q);
   const html=[];
   if(menus.length)html.push('<div style="padding:8px 10px;font-weight:700;color:#0e7490">MENUS ET FONCTIONS</div>'+menus.map(x=>'<button type="button" data-gsmo-menu="'+esc(x.section)+'" style="display:block;width:100%;text-align:left;padding:11px;border:0;border-top:1px solid #e2e8f0;background:white;color:#0f172a">'+esc(x.label)+' →</button>').join(''));
   if(found.length)html.push('<div style="padding:8px 10px;font-weight:700;color:#0e7490">PRODUITS EN STOCK</div>'+found.map(p=>'<button type="button" data-gsmo-product="'+esc(p.id)+'" style="display:block;width:100%;text-align:left;padding:11px;border:0;border-top:1px solid #e2e8f0;background:white;color:#0f172a"><b>'+esc(p.nom)+'</b><span style="display:block;font-size:13px;color:#475569">Prix : '+Number(p.prix_vente||0).toLocaleString('fr-FR')+' CDF · Stock : '+Number(p.quantite||0)+'</span></button>').join(''));
   results.innerHTML=html.join('')||'<p style="padding:12px;margin:0">Aucun produit ou menu trouvé.</p>';
   results.style.display='block';
   results.querySelectorAll('[data-gsmo-menu]').forEach(b=>b.onclick=()=>{results.style.display='none';input.value='';window.show(b.dataset.gsmoMenu);});
   results.querySelectorAll('[data-gsmo-product]').forEach(b=>b.onclick=()=>{
    const p=found.find(x=>String(x.id)===b.dataset.gsmoProduct);if(!p)return;
    results.style.display='none';input.value=p.nom;
    const role=window.GSMOCurrentUser?.role;
    if(['patron','vendeur','associe'].includes(role)){
     window.show('newSale');
     const fill=()=>{const sel=$('v84Product');if(!sel)return false;sel.value=p.id;sel.dispatchEvent(new Event('change',{bubbles:true}));return true;};
     if(!fill())setTimeout(fill,180);
    }else{
     window.show('dashboard');
     results.style.display='block';
     results.innerHTML='<p style="padding:12px;margin:0"><b>'+esc(p.nom)+'</b><br>Prix : '+Number(p.prix_vente||0).toLocaleString('fr-FR')+' CDF · Stock : '+Number(p.quantite||0)+'</p>';
    }
   });
  }
  input.addEventListener('input',()=>{
   const q=input.value.trim();clearTimeout(timer);
   if(!q){results.style.display='none';return;}
   timer=setTimeout(async()=>{
    if(q!==input.value.trim())return;lastQuery=q;
    let found=[];
    try{
     const sb=client();
     if(sb){const {data,error}=await sb.from('products').select('id,nom,prix_vente,quantite').ilike('nom','%'+q.replace(/[%_]/g,'')+'%').order('nom',{ascending:true}).limit(20);if(error)throw error;found=data||[];}
     products=found;if(lastQuery===q)render(q,found);
    }catch(e){results.innerHTML='<p style="padding:12px;color:#b91c1c">Recherche momentanément indisponible : '+esc(e.message||e)+'</p>';results.style.display='block';}
   },220);
  });
  input.addEventListener('keydown',e=>{if(e.key==='Escape')results.style.display='none';if(e.key==='Enter'){const first=results.querySelector('button');if(first)first.click();}});
  document.addEventListener('click',e=>{if(!box.contains(e.target))results.style.display='none';});
 }
 function installSortButton(){
  const select=$('v84Sort');if(!select||$('v86ApplySort'))return;
  const btn=document.createElement('button');btn.type='button';btn.id='v86ApplySort';btn.className='btn full';btn.style.marginTop='8px';btn.textContent='APPLIQUER LE CLASSEMENT';
  select.insertAdjacentElement('afterend',btn);
  btn.onclick=()=>{select.dispatchEvent(new Event('change',{bubbles:true}));btn.textContent='CLASSEMENT APPLIQUÉ ✓';setTimeout(()=>{if($('v86ApplySort'))$('v86ApplySort').textContent='APPLIQUER LE CLASSEMENT';},1600);};
 }
 function ensureSellerSale(){
  const nav=$('nav'),role=window.GSMOCurrentUser?.role;if(!nav||!['patron','vendeur','associe'].includes(role))return;
  if(nav.querySelector('[data-sec="newSale"]'))return;
  const b=document.createElement('button');b.type='button';b.dataset.sec='newSale';b.textContent='Enregistrer une vente';b.onclick=()=>window.show('newSale');nav.appendChild(b);
 }
 function install(){
  installSearch();ensureSellerSale();installSortButton();
 }
 const priorShow=window.show;
 if(typeof priorShow==='function')window.show=function(section){
  const result=priorShow.apply(this,arguments);
  setTimeout(install,100);setTimeout(installSortButton,250);
  return result;
 };
 const priorBuild=window.buildNav;
 if(typeof priorBuild==='function')window.buildNav=function(){const result=priorBuild.apply(this,arguments);setTimeout(install,50);return result;};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,400));
 else setTimeout(install,400);
 const observer=new MutationObserver(()=>{if($('nav'))install();if($('v84Sort'))installSortButton();});
 observer.observe(document.documentElement,{childList:true,subtree:true});
 window.GSMOV86={install,installSortButton};
})();