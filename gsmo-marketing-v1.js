/* GSMO/BUS — Centre marketing multiformat V2 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const sb=()=>window.GSMOSupabase||null;
const me=()=>window.GSMOCurrentUser||null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=s=>{if(!s)return '';try{const u=new URL(String(s),location.href);return /^https?:$/.test(u.protocol)?u.href:''}catch(_){return ''}};
let liveChannel=null,refreshTimer=null;
function manager(){return String(me()?.role||'').toLowerCase()==='marketing'}
function publicPage(){window.open('./boutique.html','_blank','noopener')}
function addNav(){
 const nav=$('nav'),u=me();if(!nav||!u)return;
 const add=(key,label,fn)=>{let b=nav.querySelector('[data-sec="'+key+'"]');if(!b){b=document.createElement('button');b.type='button';b.dataset.sec=key;b.textContent=label;nav.appendChild(b)}b.onclick=e=>{e.preventDefault();fn()}};
 if(manager())add('marketingCenter','Gérer les publicités',()=>window.show('marketingCenter'));
 add('marketingPublicPage','Voir les publicités publiques',publicPage);
}
function mediaMarkup(a){
 const url=safeUrl(a.media_url||a.image_url),type=a.media_type||'image',title=esc(a.titre),name=esc(a.media_name||a.titre);
 if(type==='text'||type==='animated_text'||type==='page'){
  const cls=type==='animated_text'&&a.animation_style!=='none'?'gsmo-ad-animated':'';
  return '<div class="gsmo-ad-reading '+cls+'"><div class="gsmo-ad-copy">'+esc(a.contenu||a.description||'')+'</div></div>';
 }
 if(!url)return a.image_url?'<img class="gsmo-ad-image" src="'+esc(safeUrl(a.image_url))+'" alt="'+title+'" loading="lazy">':'';
 if(type==='video')return '<video class="gsmo-ad-video" controls playsinline preload="metadata" poster="'+esc(safeUrl(a.image_url))+'"><source src="'+esc(url)+'" type="'+esc(a.media_mime||'video/mp4')+'">Votre navigateur ne peut pas lire cette vidéo.</video>';
 if(type==='audio')return '<div class="gsmo-ad-audio"><div>🎧 '+name+'</div><audio controls preload="metadata"><source src="'+esc(url)+'" type="'+esc(a.media_mime||'audio/mpeg')+'">Audio non pris en charge.</audio></div>';
 if(type==='document'||type==='slide'){
  const pdf=(a.media_mime||'').toLowerCase()==='application/pdf'||url.toLowerCase().split('?')[0].endsWith('.pdf');
  return pdf?'<div class="gsmo-ad-document"><iframe title="'+title+'" src="'+esc(url)+'#toolbar=1&navpanes=0" loading="lazy"></iframe><a class="btn alt" href="'+esc(url)+'" target="_blank" rel="noopener">OUVRIR / TÉLÉCHARGER LE DOCUMENT</a></div>':'<div class="gsmo-ad-document"><p>📄 '+name+'</p><a class="btn alt" href="'+esc(url)+'" target="_blank" rel="noopener">OUVRIR / TÉLÉCHARGER '+(type==='slide'?'LES DIAPOSITIVES':'LE DOCUMENT')+'</a></div>';
 }
 return '<img class="gsmo-ad-image" src="'+esc(url)+'" alt="'+title+'" loading="lazy">';
}
function adCard(a){
 const link=safeUrl(a.lien_externe);
 return '<article class="ad">'+mediaMarkup(a)+'<div class="ad-body"><h3>'+esc(a.titre)+'</h3><p>'+esc(a.description||'')+'</p><div class="actions">'+(a.bouton_catalogue?'<a class="btn alt" href="#catalogue">VISITER LA BOUTIQUE</a>':'')+(a.bouton_commander?'<a class="btn" href="./?commande='+encodeURIComponent(a.id)+'">COMMANDER</a>':'')+(link?'<a class="btn alt" href="'+esc(link)+'" target="_blank" rel="noopener">EN SAVOIR PLUS</a>':'')+'</div></div></article>';
}
async function loadAds(){const client=sb();if(!client)return[];const {data,error}=await client.from('marketing_publications').select('*').order('ordre',{ascending:true}).order('created_at',{ascending:false});if(error)throw error;return data||[]}
function attachAdActions(host){host.querySelectorAll('[data-ad-order],[data-ad-catalog]').forEach(b=>b.onclick=()=>{if(me()?.role==='client'){window.show('catalog');return}window.show('marketingCatalog')})}
async function renderPublic(){
 const host=$('gsmoPublicAds'),u=me();if(!host||!u)return;
 try{const ads=await loadAds(),now=Date.now(),visible=ads.filter(a=>a.statut==='publie'&&(!a.date_debut||new Date(a.date_debut).getTime()<=now)&&(!a.date_fin||new Date(a.date_fin).getTime()>=now));
 host.innerHTML=visible.length?'<section class="gsmo-public-ad-block"><h3>📢 Actualités & publicités GSMO/BUS</h3>'+visible.map(adCard).join('')+'<p><a class="btn alt" href="./boutique.html" target="_blank" rel="noopener">VOIR TOUTES LES PUBLICITÉS</a></p></section>':'<p class="muted">Aucune publicité en cours. Consultez la boutique publique.</p><a class="btn light" href="./boutique.html" target="_blank" rel="noopener">VOIR LES PUBLICITÉS</a>';
 attachAdActions(host);
 }catch(e){console.warn('GSMO publicités:',e.message);host.innerHTML='<p class="muted">Publicités temporairement indisponibles.</p><a class="btn light" href="./boutique.html" target="_blank" rel="noopener">OUVRIR LA PAGE PUBLIQUE</a>'}
}
function styleManager(){
 if(document.getElementById('gsmoMarketingV2Styles'))return;
 const s=document.createElement('style');s.id='gsmoMarketingV2Styles';s.textContent='.gsmo-public-ad-block{border:2px solid #0b4779;border-radius:15px;padding:12px;background:#f5faff}.gsmo-public-ad-block h3{color:#123b63}.gsmo-ad-image,.gsmo-ad-video{display:block;width:100%;max-height:420px;object-fit:contain;background:#eef3f8}.gsmo-ad-audio,.gsmo-ad-document,.gsmo-ad-reading{padding:18px;background:#f1f7fc;border-radius:12px;margin:8px 0}.gsmo-ad-audio audio{width:100%;margin-top:12px}.gsmo-ad-document iframe{width:100%;height:460px;border:0}.gsmo-ad-reading{min-height:90px;white-space:pre-wrap;font-size:17px;line-height:1.6}.gsmo-ad-animated .gsmo-ad-copy{animation:gsmoAdPulse 2.4s ease-in-out infinite alternate}@keyframes gsmoAdPulse{from{transform:translateX(-8px);opacity:.55}to{transform:translateX(8px);opacity:1}}';document.head.appendChild(s);
}
async function marketingScreen(host){
 if(!manager()){host.innerHTML='<p class="error">Accès réservé au chargé de marketing.</p>';return}
 const client=sb();if(!client){host.innerHTML='<p class="error">Connexion Supabase indisponible.</p>';return}
 styleManager();
 host.innerHTML='<h3>Centre de marketing GSMO/BUS</h3><p class="muted">Créez des publicités visuelles, animées, audio, vidéo, des diapositives, des documents ou des pages de lecture. Elles seront visibles publiquement, même sans compte ni installation.</p><p><a class="btn light" href="./boutique.html" target="_blank" rel="noopener">VOIR LES PUBLICITÉS PUBLIQUES</a></p><div class="box" style="padding:12px"><h4 id="mktFormTitle">Créer une publication</h4><input id="mktId" type="hidden"><label>Titre de la publicité</label><input id="mktTitle" maxlength="140" placeholder="Ex. Promotion spéciale GSMO"><label>Format publicitaire</label><select id="mktType"><option value="image">Affiche / image fixe</option><option value="video">Vidéo publicitaire</option><option value="audio">Audio publicitaire</option><option value="slide">Diapositives / slides</option><option value="document">Document PDF / Word</option><option value="text">Publicité en texte fixe</option><option value="animated_text">Publicité en texte animé</option><option value="page">Page publicitaire en lecture</option></select><label>Fichier visuel ou média (image, GIF, vidéo, audio, PDF, PPT/PPTX, DOC/DOCX, TXT — 50 Mo maximum)</label><input id="mktFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"><label>Ou adresse URL du média (facultatif)</label><input id="mktMediaUrl" type="url" placeholder="https://…"><label>Texte / contenu à lire</label><textarea id="mktContent" rows="6" maxlength="12000" placeholder="Écrivez le message publicitaire ou le contenu de la page de lecture…"></textarea><label>Description courte (facultatif)</label><textarea id="mktDesc" rows="3" maxlength="2500" placeholder="Résumé visible sous la publicité…"></textarea><label>Style d’animation du texte</label><select id="mktAnimation"><option value="none">Aucune animation</option><option value="pulse">Animation douce</option></select><label>Image de couverture / miniature (facultatif)</label><input id="mktCover" type="url" placeholder="https://…"><label>Lien externe (facultatif)</label><input id="mktLink" type="url" placeholder="https://…"><div style="display:flex;gap:12px;flex-wrap:wrap"><label><input id="mktOrder" type="checkbox" checked> Afficher le bouton COMMANDER</label><label><input id="mktCatalog" type="checkbox" checked> Afficher le bouton BOUTIQUE / CATALOGUE</label></div><div class="row"><div><label>Début d’affichage</label><input id="mktStart" type="datetime-local"></div><div><label>Fin d’affichage</label><input id="mktEnd" type="datetime-local"></div></div><label>État</label><select id="mktStatus"><option value="brouillon">Brouillon (non visible)</option><option value="publie">Publier immédiatement</option><option value="archive">Archiver</option></select><label>Ordre d’affichage (plus petit = prioritaire)</label><input id="mktOrderNum" type="number" value="0"><div class="actions"><button type="button" class="btn" id="mktSave">ENREGISTRER LA PUBLICATION</button><button type="button" class="btn light" id="mktReset">NOUVELLE PUBLICATION</button></div><p id="mktMsg" class="notice" aria-live="polite"></p></div><h3>Publications existantes</h3><div id="mktList" class="muted">Chargement…</div>';
 const msg=(s,k='notice')=>{const x=$('mktMsg');if(x){x.className=k;x.textContent=s}};
 function reset(){['mktId','mktTitle','mktMediaUrl','mktContent','mktDesc','mktCover','mktLink','mktStart','mktEnd'].forEach(id=>$(id).value='');$('mktFile').value='';$('mktType').value='image';$('mktAnimation').value='none';$('mktOrder').checked=true;$('mktCatalog').checked=true;$('mktStatus').value='brouillon';$('mktOrderNum').value='0';$('mktFormTitle').textContent='Créer une publication';msg('Formulaire prêt.')}
 async function list(){
  const {data,error}=await client.from('marketing_publications').select('*').order('ordre').order('created_at',{ascending:false});if(error)throw error;
  $('mktList').innerHTML=(data||[]).map(a=>'<article class="box" style="margin:9px 0;padding:11px"><b>'+esc(a.titre)+'</b> <span class="pill">'+esc(a.statut)+'</span> <span class="pill">'+esc(a.media_type||'image')+'</span>'+mediaMarkup(a)+'<p>'+esc(a.description||'')+'</p><div class="actions"><button type="button" class="btn light" data-edit="'+a.id+'">MODIFIER</button><button type="button" class="btn" data-publish="'+a.id+'">'+(a.statut==='publie'?'METTRE À JOUR':'PUBLIER')+'</button><button type="button" class="btn light" data-archive="'+a.id+'">ARCHIVER</button><button type="button" class="btn danger" data-delete="'+a.id+'">SUPPRIMER</button></div></article>').join('')||'<p>Aucune publicité créée.</p>';
  $('mktList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const a=data.find(x=>x.id===b.dataset.edit);if(!a)return;$('mktId').value=a.id;$('mktTitle').value=a.titre;$('mktDesc').value=a.description||'';$('mktType').value=a.media_type||'image';$('mktMediaUrl').value=a.media_url||'';$('mktContent').value=a.contenu||'';$('mktAnimation').value=a.animation_style||'none';$('mktCover').value=a.image_url||'';$('mktLink').value=a.lien_externe||'';$('mktOrder').checked=a.bouton_commander;$('mktCatalog').checked=a.bouton_catalogue;$('mktStart').value=a.date_debut?new Date(a.date_debut).toISOString().slice(0,16):'';$('mktEnd').value=a.date_fin?new Date(a.date_fin).toISOString().slice(0,16):'';$('mktStatus').value=a.statut;$('mktOrderNum').value=a.ordre||0;$('mktFormTitle').textContent='Modifier la publication';window.scrollTo({top:0,behavior:'smooth'})});
  $('mktList').querySelectorAll('[data-publish]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.publish);if(!a||!confirm('Confirmer la publication ou la mise à jour de « '+a.titre+' » ? Elle sera visible publiquement.'))return;try{const {error}=await client.from('marketing_publications').update({statut:'publie',updated_by:me().uid,updated_at:new Date().toISOString()}).eq('id',a.id);if(error)throw error;msg('Publicité publiée.','success');await list();await renderPublic()}catch(e){msg('Erreur : '+e.message,'error')}});
  $('mktList').querySelectorAll('[data-archive]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.archive);if(!a||!confirm('Confirmer l’archivage de « '+a.titre+' » ?'))return;try{const {error}=await client.from('marketing_publications').update({statut:'archive',updated_by:me().uid,updated_at:new Date().toISOString()}).eq('id',a.id);if(error)throw error;await list();await renderPublic()}catch(e){msg('Erreur : '+e.message,'error')}});
  $('mktList').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{const a=data.find(x=>x.id===b.dataset.delete);if(!a||!confirm('Première vérification : supprimer « '+a.titre+' » ?')||!confirm('Dernière vérification : suppression définitive. Confirmer ?'))return;try{const {error}=await client.from('marketing_publications').delete().eq('id',a.id);if(error)throw error;msg('Publication supprimée.','success');await list();await renderPublic()}catch(e){msg('Erreur : '+e.message,'error')}});
 }
 $('mktReset').onclick=reset;
 $('mktSave').onclick=async()=>{
  const title=$('mktTitle').value.trim(),description=$('mktDesc').value.trim(),type=$('mktType').value,content=$('mktContent').value.trim();if(!title){msg('Le titre est obligatoire.','error');return}
  const id=$('mktId').value;if(!confirm('Confirmer '+(id?'la modification':'la création')+' de « '+title+' » ?'+($('mktStatus').value==='publie'?' Cette publicité sera visible publiquement.':'')))return;
  const button=$('mktSave');button.disabled=true;
  try{
   let mediaUrl=$('mktMediaUrl').value.trim(),mediaMime='',mediaName='';const file=$('mktFile').files?.[0];
   if(file){if(file.size>50*1024*1024)throw Error('Fichier trop volumineux : maximum 50 Mo.');const allowed=/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|mp4|wav|ogg)|application\/pdf|application\/vnd\.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|text\/plain)$/i;if(!allowed.test(file.type))throw Error('Format non accepté. Utilisez image, GIF, MP4, WebM, audio, PDF, PPT/PPTX, DOC/DOCX ou TXT.');const path=me().uid+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const {error:upError}=await client.storage.from('gsmo-marketing-media').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});if(upError)throw upError;mediaUrl=client.storage.from('gsmo-marketing-media').getPublicUrl(path).data.publicUrl;mediaMime=file.type;mediaName=file.name}
   if(['text','animated_text','page'].includes(type)&&!content)throw Error('Ajoutez le texte ou le contenu de lecture.');
   if(['image','video','audio','slide','document'].includes(type)&&!mediaUrl&&!file)throw Error('Ajoutez le fichier média ou son adresse URL.');
   const payload={titre:title,description,image_url:$('mktCover').value.trim()||null,media_type:type,media_url:mediaUrl||null,media_mime:mediaMime||null,media_name:mediaName||null,contenu:content||null,animation_style:$('mktAnimation').value,bouton_commander:$('mktOrder').checked,bouton_catalogue:$('mktCatalog').checked,lien_externe:$('mktLink').value.trim()||null,statut:$('mktStatus').value,date_debut:$('mktStart').value?new Date($('mktStart').value).toISOString():null,date_fin:$('mktEnd').value?new Date($('mktEnd').value).toISOString():null,ordre:Number($('mktOrderNum').value)||0,updated_by:me().uid,updated_at:new Date().toISOString()};
   if(payload.date_debut&&payload.date_fin&&payload.date_fin<=payload.date_debut)throw Error('La date de fin doit être après la date de début.');
   const result=id?await client.from('marketing_publications').update(payload).eq('id',id):await client.from('marketing_publications').insert({...payload,created_by:me().uid});if(result.error)throw result.error;
   msg(payload.statut==='publie'?'Publicité mise en ligne.':'Publicité enregistrée.','success');reset();await list();await renderPublic();
  }catch(e){msg('Échec : '+e.message,'error')}finally{button.disabled=false}
 };
 try{await list()}catch(e){msg('Impossible de charger les publications : '+e.message,'error')}
}
async function catalogScreen(host){
 const client=sb();host.innerHTML='<h3>Boutique GSMO/BUS — Catalogue</h3><p class="muted">Catalogue consultable par les utilisateurs connectés.</p><p><a class="btn light" href="./boutique.html" target="_blank" rel="noopener">VOIR LES PUBLICITÉS PUBLIQUES</a></p><div id="mktCatalogList">Chargement du catalogue…</div>';if(!client)return;
 const {data,error}=await client.from('products').select('id,nom,prix_vente,quantite,photo_url,code_barres').order('nom');if(error){$('mktCatalogList').textContent='Catalogue indisponible : '+error.message;return}
 $('mktCatalogList').innerHTML=(data||[]).map(p=>'<article class="box" style="margin:9px 0;padding:11px;display:flex;gap:10px;align-items:center">'+(p.photo_url?'<img src="'+esc(p.photo_url)+'" style="width:90px;height:90px;object-fit:cover;border-radius:9px">':'')+'<div style="flex:1"><b>'+esc(p.nom)+'</b><p>Prix : '+Number(p.prix_vente||0).toLocaleString('fr-FR')+' CDF</p><small>Disponibilité : '+Number(p.quantite||0)+'</small></div></article>').join('')||'<p>Aucun produit disponible.</p>';
}
const previousShow=window.show;
window.show=function(s){const host=$('view');if(s==='marketingCenter')return marketingScreen(host);if(s==='marketingCatalog')return catalogScreen(host);const result=typeof previousShow==='function'?previousShow.apply(this,arguments):undefined;setTimeout(renderPublic,100);return result};
const previousBuild=window.buildNav;
window.buildNav=function(){if(typeof previousBuild==='function')previousBuild.apply(this,arguments);addNav()};
function startLive(){const client=sb();if(!client||liveChannel)return;liveChannel=client.channel('gsmo-marketing-publications-live-v2').on('postgres_changes',{event:'*',schema:'public',table:'marketing_publications'},()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{renderPublic();if(manager()&&document.getElementById('mktList'))window.show('marketingCenter')},250)}).subscribe()}
window.addEventListener('gsmo:session',()=>{addNav();renderPublic();startLive()});
window.addEventListener('focus',()=>{if(me())renderPublic()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me())renderPublic()});
window.GSMOMarketingV1={renderPublic,marketingScreen,catalogScreen,openPublicPage:publicPage};
styleManager();
})();
