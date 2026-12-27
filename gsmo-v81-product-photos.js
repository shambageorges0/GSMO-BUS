/* GSMO/BUS V81 — écran photo produit indépendant, accessible depuis la navigation Patron */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function render(){
  const el=$('view'); if(!el)return;
  const list=Array.isArray(products)?products:[];
  el.innerHTML=`<h3>📷 Photos des produits</h3>
   <p class="muted">Choisissez un produit, puis ajoutez sa photo depuis la galerie ou directement avec la caméra.</p>
   <label for="v81Product">Produit concerné</label>
   <select id="v81Product"><option value="">— Sélectionner un produit —</option>${list.map((p,i)=>`<option value="${i}">${esc(p.name||p.nom)}${p.photoUrl?' — photo déjà enregistrée':''}</option>`).join('')}</select>
   <div class="row" style="margin-top:10px">
    <button type="button" class="btn light" id="v81Gallery">🖼️ OUVRIR LA GALERIE</button>
    <button type="button" class="btn light" id="v81Camera">📸 PRENDRE UNE PHOTO</button>
   </div>
   <input id="v81GalleryInput" type="file" accept="image/*" style="display:none">
   <input id="v81CameraInput" type="file" accept="image/*" capture="environment" style="display:none">
   <div id="v81Preview" style="margin-top:12px" class="muted">Aucune photo sélectionnée.</div>
   <div id="v81Status" role="status" class="notice">La photo sera enregistrée dans Supabase et synchronisée avec les autres téléphones.</div>
   <button type="button" class="btn light full" id="v81Back">RETOUR AU STOCK / PRODUITS</button>`;
  const gallery=$('v81GalleryInput'),camera=$('v81CameraInput'),status=$('v81Status'),preview=$('v81Preview');
  $('v81Gallery').onclick=()=>gallery.click();$('v81Camera').onclick=()=>camera.click();
  $('v81Back').onclick=()=>window.show('products');
  async function picked(file){
   if(!file)return;
   const index=$('v81Product').value;
   if(index===''){status.textContent='Sélectionnez d’abord le produit concerné.';return}
   if(!file.type.startsWith('image/')){status.textContent='Choisissez un fichier image.';return}
   if(file.size>5*1024*1024){status.textContent='La photo dépasse 5 Mo. Choisissez une image plus légère.';return}
   const p=list[Number(index)];
   preview.innerHTML='<img src="'+URL.createObjectURL(file)+'" alt="Aperçu" style="width:130px;height:130px;object-fit:cover;border-radius:10px">';
   const btns=[$('v81Gallery'),$('v81Camera')];btns.forEach(b=>b.disabled=true);
   try{
    const sb=window.GSMOSupabase;if(!sb)throw new Error('Connexion Supabase indisponible.');
    const {data:auth,error:ae}=await sb.auth.getUser();if(ae)throw ae;if(!auth?.user)throw new Error('Reconnectez-vous comme Patron.');
    const {data:profile,error:pe}=await sb.from('profiles').select('role').eq('id',auth.user.id).maybeSingle();if(pe)throw pe;
    if(String(profile?.role||'').toLowerCase()!=='patron')throw new Error('Seul le Patron peut modifier les photos.');
    if(!p.id||!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(p.id)))throw new Error('Le produit doit d’abord être synchronisé. Actualisez le stock puis réessayez.');
    const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/heic':'heic','image/heif':'heif'})[file.type]||'jpg';
    const path=p.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const {error:ue}=await sb.storage.from('gsmo-product-photos').upload(path,file,{contentType:file.type,upsert:false});if(ue)throw ue;
    const {data:url}=sb.storage.from('gsmo-product-photos').getPublicUrl(path);if(!url?.publicUrl)throw new Error('URL de photo introuvable.');
    const {error:de}=await sb.from('products').update({photo_url:url.publicUrl}).eq('id',p.id);if(de)throw de;
    p.photoUrl=url.publicUrl;if(typeof save==='function')save();
    preview.innerHTML='<img src="'+esc(url.publicUrl)+'" alt="Photo enregistrée" style="width:130px;height:130px;object-fit:cover;border-radius:10px">';
    status.textContent='Photo enregistrée et synchronisée avec les autres téléphones.';
   }catch(e){status.textContent='Échec de l’enregistrement : '+(e.message||e)}
   finally{btns.forEach(b=>b.disabled=false)}
  }
  gallery.onchange=()=>{const f=gallery.files?.[0];gallery.value='';picked(f)};
  camera.onchange=()=>{const f=camera.files?.[0];camera.value='';picked(f)};
 }
 const oldBuild=window.buildNav;
 window.buildNav=function(){if(typeof oldBuild==='function')oldBuild.apply(this,arguments);const nav=$('nav');if(nav&&window.GSMOCurrentUser?.role==='patron'&&!nav.querySelector('[data-sec="productPhotos81"]')){const b=document.createElement('button');b.type='button';b.dataset.sec='productPhotos81';b.textContent='📷 Photos produits';b.style.background='#dff7ff';b.style.border='2px solid #0891b2';b.onclick=()=>window.show('productPhotos81');nav.appendChild(b)}};
 const oldShow=window.show;
 window.show=function(section){if(section==='productPhotos81'){render();return}return typeof oldShow==='function'?oldShow.apply(this,arguments):undefined};
 window.GSMOProductPhotosV81={render};
 if(document.readyState!=='loading'&&window.GSMOCurrentUser?.role==='patron')window.buildNav();
})();
