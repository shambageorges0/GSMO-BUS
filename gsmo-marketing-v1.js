/* GSMO/BUS — Espace Marketing et publicités partagées V1 */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const sb=()=>window.GSMOSupabase||null;
 const me=()=>window.GSMOCurrentUser||null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let liveChannel=null, refreshTimer=null;
 function manager(){return me()?.role==='marketing'}
 function addNav(){
  const nav=$('nav'),u=me();if(!nav||!u)return;
  const items=u.role==='marketing'?[['marketingCenter','Publicités & Marketing'],['marketingCatalog','Catalogue de la boutique']]:[['marketingCatalog','Catalogue de la boutique']];
  items.forEach(([key,label])=>{let b=nav.querySelector('[data-sec="'+key+'"]');if(!b){b=document.createElement('button');b.type='button';b.dataset.sec=key;b.textContent=label;nav.appendChild(b);}b.onclick=e=>{e.preventDefault();window.show(key);};});
 }
 function adCard(a){
  return '<article style="border:1px solid #d8e4f0;border-radius:13px;overflow:hidden;background:#fff;margin:10px 0;color:#17263b">'+
   (a.image_url?'<img src="'+esc(a.image_url)+'" alt="'+esc(a.titre)+'" style="display:block;width:100%;max-height:210px;object-fit:cover">':'')+
   '<div style="padding:12px"><b style="font-size:16px">'+esc(a.titre)+'</b>'+
   (a.description?'<p style="white-space:pre-wrap;margin:7px 0">'+esc(a.description)+'</p>':'')+
   '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'+
   (a.bouton_commander?'<button class="btn" data-ad-order="'+esc(a.id)+'">COMMANDER</button>':'')+
   (a.bouton_catalogue?'<button class="btn light" data-ad-catalog="'+esc(a.id)+'">VOIR LA BOUTIQUE / LE CATALOGUE</button>':'')+
   (a.lien_externe?'<a class="btn light" href="'+esc(a.lien_externe)+'" target="_blank" rel="noopener">EN SAVOIR PLUS</a>':'')+
   '</div></div></article>';
 }
 async function loadAds(){
  const client=sb();if(!client)return [];
  const {data,error}=await client.from('marketing_publications').select('*').order('ordre',{ascending:true}).order('created_at',{ascending:false});
  if(error)throw error;
  return data||[];
 }
 function attachAdActions(host){
  host.querySelectorAll('[data-ad-order],[data-ad-catalog]').forEach(b=>b.onclick=()=>{
   if(me()?.role==='client'){window.show('catalog');return;}
   window.show('marketingCatalog');
  });
 }
 async function renderPublic(){
  const host=$('gsmoPublicAds'),u=me();if(!host||!u)return;
  try{
   const ads=await loadAds();
   const visible=ads.filter(a=>a.statut==='publie'&&(!a.date_debut||new Date(a.date_debut)<=new Date())&&(!a.date_fin||new Date(a.date_fin)>=new Date()));
   host.innerHTML=visible.length?'<section style="border:2px solid #0b4779;border-radius:15px;padding:10px;background:#f5faff"><h3 style="margin:2px 0 8px;color:#123b63">📢 Actualités & publicités GSMO/BUS</h3>'+visible.map(adCard).join('')+'</section>':'';
   attachAdActions(host);
  }catch(e){console.warn('GSMO publicités:',e.message);host.innerHTML='<p class="muted">Les publicités seront affichées dès que la connexion sera rétablie.</p>';}
 }
 async function marketingScreen(host){
  if(!manager()){host.innerHTML='<p class="error">Accès réservé au chargé de marketing.</p>';return;}
  const client=sb();if(!client){host.innerHTML='<p class="error">Connexion Supabase indisponible.</p>';return;}
  host.innerHTML='<h3>Centre de marketing GSMO/BUS</h3><p class="muted">Publiez des annonces visibles publiquement par tous, même sans compte ni installation de l’application.</p><p><a class="btn light" href="./boutique.html" target="_blank" rel="noopener">OUVRIR LA PAGE PUBLIQUE GSMO/BUS</a></p>'+
   '<div class="box" style="padding:12px"><h4 id="mktFormTitle">Créer une publication</h4><input id="mktId" type="hidden">'+
   '<label>Titre de la publicité</label><input id="mktTitle" maxlength="140" placeholder="Ex. Promotion spéciale GSMO">'+
   '<label>Texte / description</label><textarea id="mktDesc" rows="4" maxlength="2500" placeholder="Présentez l’offre, les détails et les conditions…"></textarea>'+
   '<label>Image de la publicité (JPG, PNG, WEBP ou GIF, 10 Mo maximum)</label><input id="mktImage" type="file" accept="image/jpeg,image/png,image/webp,image/gif">'+
   '<label>Ou URL de l’image</label><input id="mktImageUrl" type="url" placeholder="https://…">'+
   '<label>Lien externe (facultatif)</label><input id="mktLink" type="url" placeholder="https://…">'+
   '<div style="display:flex;gap:12px;flex-wrap:wrap"><label><input id="mktOrder" type="checkbox" checked> Afficher le bouton COMMANDER</label><label><input id="mktCatalog" type="checkbox" checked> Afficher le bouton BOUTIQUE / CATALOGUE</label></div>'+
   '<div class="row"><div><label>Début d’affichage</label><input id="mktStart" type="datetime-local"></div><div><label>Fin d’affichage</label><input id="mktEnd" type="datetime-local"></div></div>'+
   '<label>État</label><select id="mktStatus"><option value="brouillon">Brouillon (non visible)</option><option value="publie">Publier immédiatement</option><option value="archive">Archiver</option></select>'+
   '<label>Ordre d’affichage (plus petit = prioritaire)</label><input id="mktOrderNum" type="number" value="0">'+
   '<div class="actions"><button type="button" class="btn" id="mktSave">ENREGISTRER LA PUBLICATION</button><button type="button" class="btn light" id="mktReset">NOUVELLE PUBLICATION</button></div><p id="mktMsg" class="notice" aria-live="polite"></p></div>'+
   '<h3>Publications existantes</h3><div id="mktList" class="muted">Chargement…</div>';
  const msg=(s,k='notice')=>{const x=$('mktMsg');if(x){x.className=k;x.textContent=s;}};
  function reset(){['mktId','mktTitle','mktDesc','mktImageUrl','mktLink','mktStart','mktEnd'].forEach(id=>$(id).value='');$('mktImage').value='';$('mktOrder').checked=true;$('mktCatalog').checked=true;$('mktStatus').value='brouillon';$('mktOrderNum').value='0';$('mktFormTitle').textContent='Créer une publication';msg('Formulaire prêt.');}
  async function list(){
   const {data,error}=await client.from('marketing_publications').select('*').order('ordre').order('created_at',{ascending:false});
   if(error)throw error;
   $('mktList').innerHTML=(data||[]).map(a=>'<article class="box" style="margin:9px 0;padding:11px"><b>'+esc(a.titre)+'</b> <span class="pill">'+esc(a.statut)+'</span>'+
    (a.image_url?'<img src="'+esc(a.image_url)+'" style="display:block;width:100%;max-height:130px;object-fit:cover;margin-top:7px;border-radius:8px">':'')+
    '<p>'+esc(a.description||'')+'</p><div class="actions"><button type="button" class="btn light" data-edit="'+a.id+'">MODIFIER</button><button type="button" class="btn" data-publish="'+a.id+'">'+(a.statut==='publie'?'METTRE À JOUR':'PUBLIER')+'</button><button type="button" class="btn light" data-archive="'+a.id+'">ARCHIVER</button><button type="button" class="btn danger" data-delete="'+a.id+'">SUPPRIMER</button></div></article>').join('')||'<p>Aucune publicité créée.</p>';
   $('mktList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const a=data.find(x=>x.id===b.dataset.edit);if(!a)return;$('mktId').value=a.id;$('mktTitle').value=a.titre;$('mktDesc').value=a.description||'';$('mktImageUrl').value=a.image_url||'';$('mktLink').value=a.lien_externe||'';$('mktOrder').checked=a.bouton_commander;$('mktCatalog').checked=a.bouton_catalogue;$('mktStart').value=a.date_debut?new Date(a.date_debut).toISOString().slice(0,16):'';$('mktEnd').value=a.date_fin?new Date(a.date_fin).toISOString().slice(0,16):'';$('mktStatus').value=a.statut;$('mktOrderNum').value=a.ordre||0;$('mktFormTitle').textContent='Modifier la publication';window.scrollTo({top:0,behavior:'smooth'});});
   $('mktList').querySelectorAll('[data-publish]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.publish);if(!a||!confirm('Confirmer la publication ou la mise à jour de « '+a.titre+' » ? Elle sera visible par tous les utilisateurs.'))return;try{const {error}=await client.from('marketing_publications').update({statut:'publie',updated_by:me().uid,updated_at:new Date().toISOString()}).eq('id',a.id);if(error)throw error;msg('Publication mise en ligne.','success');await list();await renderPublic();}catch(e){msg('Erreur : '+e.message,'error');}});
   $('mktList').querySelectorAll('[data-archive]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.archive);if(!a||!confirm('Confirmer l’archivage de « '+a.titre+' » ?'))return;try{const {error}=await client.from('marketing_publications').update({statut:'archive',updated_by:me().uid,updated_at:new Date().toISOString()}).eq('id',a.id);if(error)throw error;await list();await renderPublic();}catch(e){msg('Erreur : '+e.message,'error');}});
   $('mktList').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.delete);if(!a||!confirm('Première vérification : supprimer la publicité « '+a.titre+' » ?')||!confirm('Dernière vérification : cette publication sera supprimée définitivement. Confirmer ?'))return;try{const {error}=await client.from('marketing_publications').delete().eq('id',a.id);if(error)throw error;msg('Publication supprimée.','success');await list();await renderPublic();}catch(e){msg('Erreur : '+e.message,'error');}});
  }
  $('mktReset').onclick=reset;
  $('mktSave').onclick=async()=>{
   const title=$('mktTitle').value.trim(),description=$('mktDesc').value.trim();if(!title){msg('Le titre est obligatoire.','error');return;}
   const id=$('mktId').value;const action=id?'modifier':'créer';
   if(!confirm('Confirmer l’action « '+action+' » pour la publication « '+title+' » ?'+($('mktStatus').value==='publie'?' Elle sera visible par tous les utilisateurs.':'')))return;
   const button=$('mktSave');button.disabled=true;
   try{
    let imageUrl=$('mktImageUrl').value.trim();const file=$('mktImage').files?.[0];
    if(file){if(file.size>10*1024*1024)throw Error('Image trop volumineuse (maximum 10 Mo).');if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type))throw Error('Format d’image non accepté.');const path=me().uid+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const {error:upError}=await client.storage.from('gsmo-marketing-media').upload(path,file,{upsert:false,contentType:file.type});if(upError)throw upError;imageUrl=client.storage.from('gsmo-marketing-media').getPublicUrl(path).data.publicUrl;}
    const payload={titre:title,description,image_url:imageUrl||null,bouton_commander:$('mktOrder').checked,bouton_catalogue:$('mktCatalog').checked,lien_externe:$('mktLink').value.trim()||null,statut:$('mktStatus').value,date_debut:$('mktStart').value?new Date($('mktStart').value).toISOString():null,date_fin:$('mktEnd').value?new Date($('mktEnd').value).toISOString():null,ordre:Number($('mktOrderNum').value)||0,updated_by:me().uid,updated_at:new Date().toISOString()};
    if(payload.date_debut&&payload.date_fin&&payload.date_fin<=payload.date_debut)throw Error('La date de fin doit être après la date de début.');
    const result=id?await client.from('marketing_publications').update(payload).eq('id',id):await client.from('marketing_publications').insert({...payload,created_by:me().uid});
    if(result.error)throw result.error;
    msg(payload.statut==='publie'?'Publication mise en ligne.':'Publication enregistrée.','success');reset();await list();await renderPublic();
   }catch(e){msg('Échec : '+e.message,'error');}
   finally{button.disabled=false;}
  };
  try{await list();}catch(e){msg('Impossible de charger les publications : '+e.message,'error');}
 }
 async function catalogScreen(host){
  const client=sb();host.innerHTML='<h3>Boutique GSMO/BUS — Catalogue</h3><p class="muted">Catalogue consultable par les utilisateurs connectés.</p><div id="mktCatalogList">Chargement du catalogue…</div>';
  if(!client)return;
  const {data,error}=await client.from('products').select('id,nom,prix_vente,quantite,photo_url,code_barres').order('nom');
  if(error){$('mktCatalogList').textContent='Catalogue indisponible : '+error.message;return;}
  $('mktCatalogList').innerHTML=(data||[]).map(p=>'<article class="box" style="margin:9px 0;padding:11px;display:flex;gap:10px;align-items:center">'+(p.photo_url?'<img src="'+esc(p.photo_url)+'" style="width:90px;height:90px;object-fit:cover;border-radius:9px">':'')+'<div style="flex:1"><b>'+esc(p.nom)+'</b><p>Prix : '+Number(p.prix_vente||0).toLocaleString('fr-FR')+' CDF</p><small>Disponibilité : '+Number(p.quantite||0)+'</small>'+(me()?.role==='client'?'<p><button type="button" class="btn" data-order-product="'+p.id+'">COMMANDER</button></p>':'')+'</div></article>').join('')||'<p>Aucun produit disponible.</p>';
  host.querySelectorAll('[data-order-product]').forEach(b=>b.onclick=()=>window.show('catalog'));
 }
 const previousShow=window.show;
 window.show=function(s){
  const host=$('view');
  if(s==='marketingCenter')return marketingScreen(host);
  if(s==='marketingCatalog')return catalogScreen(host);
  const result=typeof previousShow==='function'?previousShow.apply(this,arguments):undefined;
  setTimeout(renderPublic,100);
  return result;
 };
 const previousBuild=window.buildNav;
 window.buildNav=function(){if(typeof previousBuild==='function')previousBuild.apply(this,arguments);addNav();};
 function startLive(){
  const client=sb();if(!client||liveChannel)return;
  liveChannel=client.channel('gsmo-marketing-publications-live').on('postgres_changes',{event:'*',schema:'public',table:'marketing_publications'},()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{renderPublic();if(manager()&&document.getElementById('mktList'))window.show('marketingCenter');},250);}).subscribe();
 }
 window.addEventListener('gsmo:session',()=>{addNav();renderPublic();startLive();});
 window.addEventListener('focus',()=>{if(me())renderPublic();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me())renderPublic();});
 window.GSMOMarketingV1={renderPublic,marketingScreen,catalogScreen};
})();
