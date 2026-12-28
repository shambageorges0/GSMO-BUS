/* GSMO/BUS — Boutique publique multiformat */
(function(){
'use strict';
const URL='https://nsaliuphpysibgostgrh.supabase.co',KEY='sb_publishable_hz2KrMEyXpxBX0h1nQQ8mA_aRGdDsh9';
const sb=window.supabase?.createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=s=>{if(!s)return '';try{const u=new URL(String(s),location.href);return /^https?:$/.test(u.protocol)?u.href:''}catch(_){return ''}};
const page=location.href.split('#')[0],shareText='Découvrez la boutique publique GSMO/BUS : '+page;
$('shareWhatsApp').href='https://wa.me/?text='+encodeURIComponent(shareText);
$('shareFacebook').href='https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(page);
$('shareViber').href='viber://forward?text='+encodeURIComponent(shareText);
$('shareNative').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'Boutique GSMO/BUS',text:'Découvrez nos publicités, produits et disponibilités.',url:page});else{await navigator.clipboard.writeText(page);$('shareStatus').textContent='Lien copié.'}}catch(e){}};
$('copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(page);$('shareStatus').textContent='Lien public copié.'}catch(e){$('shareStatus').textContent='Copiez ce lien : '+page}};
function money(v){return Number(v||0).toLocaleString('fr-FR',{maximumFractionDigits:2})+' CDF'}
function media(a){
 const type=a.media_type||'image',url=safeUrl(a.media_url||a.image_url),title=esc(a.titre),name=esc(a.media_name||a.titre);
 if(type==='text'||type==='animated_text'||type==='page')return '<div class="ad-reading '+(type==='animated_text'&&a.animation_style!=='none'?'ad-animated':'')+'"><div>'+esc(a.contenu||a.description||'')+'</div></div>';
 if(!url)return a.image_url?'<img src="'+esc(safeUrl(a.image_url))+'" alt="'+title+'" loading="lazy">':'';
 if(type==='video')return '<video class="ad-video" controls playsinline preload="metadata" poster="'+esc(safeUrl(a.image_url))+'"><source src="'+esc(url)+'" type="'+esc(a.media_mime||'video/mp4')+'">Votre navigateur ne peut pas lire cette vidéo.</video>';
 if(type==='audio')return '<div class="ad-audio"><b>🎧 '+name+'</b><audio controls preload="metadata"><source src="'+esc(url)+'" type="'+esc(a.media_mime||'audio/mpeg')+'">Audio non pris en charge.</audio></div>';
 if(type==='slide'){let slides=[];try{slides=JSON.parse(a.media_url||'[]')}catch(_){slides=[]}if(Array.isArray(slides)&&slides.length)return '<div class="ad-slideshow" aria-label="Diaporama publicitaire">'+slides.map((s,i)=>'<figure><img src="'+esc(safeUrl(s.url))+'" alt="Diapositive '+(i+1)+'" loading="lazy"><figcaption>Diapositive '+(i+1)+' / '+slides.length+'</figcaption></figure>').join('')+'</div>'; }\n if(type==='slide'||type==='document'){
  const pdf=(a.media_mime||'').toLowerCase()==='application/pdf'||url.toLowerCase().split('?')[0].endsWith('.pdf');
  return pdf?'<div class="ad-doc"><iframe title="'+title+'" src="'+esc(url)+'#toolbar=1&navpanes=0" loading="lazy"></iframe><a class="btn alt" href="'+esc(url)+'" target="_blank" rel="noopener">OUVRIR / TÉLÉCHARGER LE PDF</a></div>':'<div class="ad-doc"><p>📄 '+name+'</p><a class="btn alt" href="'+esc(url)+'" target="_blank" rel="noopener">OUVRIR / TÉLÉCHARGER '+(type==='slide'?'LES DIAPOSITIVES':'LE DOCUMENT')+'</a></div>';
 }
 return '<img src="'+esc(url)+'" alt="'+title+'" loading="lazy">';
}
function cardAd(a){
 const link=safeUrl(a.lien_externe);
 return '<article class="ad">'+media(a)+'<div class="ad-body"><h3>'+esc(a.titre)+'</h3><p>'+esc(a.description||'')+'</p><div class="actions">'+(a.bouton_catalogue?'<a class="btn alt" href="#catalogue">VISITER LA BOUTIQUE</a>':'')+(a.bouton_commander?'<a class="btn" href="./?commande='+encodeURIComponent(a.id)+'">COMMANDER</a>':'')+(link?'<a class="btn alt" href="'+esc(link)+'" target="_blank" rel="noopener">EN SAVOIR PLUS</a>':'')+'</div></div></article>';
}
function cardProduct(p){const qty=Number(p.quantite||0);return '<article class="product">'+(p.photo_url?'<img src="'+esc(safeUrl(p.photo_url))+'" alt="'+esc(p.nom)+'" loading="lazy">':'')+'<div class="product-body"><h3>'+esc(p.nom)+'</h3><div class="price">'+money(p.prix_vente)+'</div><p class="stock"><span class="pill '+(qty>0?'':'out')+'">'+(qty>0?'Disponible':'Rupture de stock')+'</span> '+(qty>0?'Quantité disponible : '+qty:'')+'</p><a class="btn pink" href="./?commande='+encodeURIComponent(p.id)+'">COMMANDER</a></div></article>'}
async function load(){
 if(!sb){$('ads').textContent='Connexion au catalogue indisponible.';$('products').textContent='Rechargez la page lorsque votre connexion Internet est disponible.';return}
 const [ads,products]=await Promise.all([
  sb.from('marketing_publications').select('id,titre,description,image_url,media_type,media_url,media_mime,media_name,contenu,animation_style,bouton_commander,bouton_catalogue,lien_externe,statut,date_debut,date_fin,ordre').eq('statut','publie').order('ordre').order('created_at',{ascending:false}),
  sb.from('products').select('id,nom,prix_vente,quantite,photo_url,code_barres').order('nom')
 ]);
 if(ads.error)$('ads').innerHTML='<p class="muted">Publicités temporairement indisponibles : '+esc(ads.error.message)+'</p>';
 else $('ads').innerHTML=(ads.data||[]).filter(a=>(!a.date_debut||new Date(a.date_debut)<=new Date())&&(!a.date_fin||new Date(a.date_fin)>=new Date())).map(cardAd).join('')||'<p class="muted">Aucune publicité en cours. Revenez bientôt découvrir nos offres.</p>';
 if(products.error)$('products').innerHTML='<p class="muted">Catalogue temporairement indisponible : '+esc(products.error.message)+'</p>';
 else $('products').innerHTML=(products.data||[]).map(cardProduct).join('')||'<p class="muted">Le catalogue sera bientôt disponible.</p>';
}
load().catch(e=>{console.error(e);$('ads').textContent='Erreur de chargement.';$('products').textContent='Erreur de chargement.'});
if(sb)sb.channel('gsmo-public-store-live-v2').on('postgres_changes',{event:'*',schema:'public',table:'marketing_publications'},load).on('postgres_changes',{event:'*',schema:'public',table:'products'},load).subscribe();
})();
