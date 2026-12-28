/* GSMO/BUS — Boutique publique, lecture catalogue et partage social */
(function(){
'use strict';
const URL='https://nsaliuphpysibgostgrh.supabase.co';
const KEY='sb_publishable_hz2KrMEyXpxBX0h1nQQ8mA_aRGdDsh9';
const sb=window.supabase?.createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page=location.href.split('#')[0];
const shareText='Découvrez la boutique publique GSMO/BUS : '+page;
$('shareWhatsApp').href='https://wa.me/?text='+encodeURIComponent(shareText);
$('shareFacebook').href='https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(page);
$('shareViber').href='viber://forward?text='+encodeURIComponent(shareText);
$('shareNative').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'Boutique GSMO/BUS',text:'Découvrez nos publicités, produits et disponibilités.',url:page});else await navigator.clipboard.writeText(page);}catch(e){}};
$('copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(page);$('shareStatus').textContent='Lien public copié.';}catch(e){$('shareStatus').textContent='Copiez ce lien : '+page;}};
function money(v){return Number(v||0).toLocaleString('fr-FR',{maximumFractionDigits:2})+' CDF';}
function cardAd(a){return '<article class="ad">'+(a.image_url?'<img src="'+esc(a.image_url)+'" alt="'+esc(a.titre)+'" loading="lazy">':'')+'<div class="ad-body"><h3>'+esc(a.titre)+'</h3><p>'+esc(a.description||'')+'</p><div class="actions">'+(a.bouton_catalogue?'<a class="btn alt" href="#catalogue">VISITER LA BOUTIQUE</a>':'')+(a.bouton_commander?'<a class="btn" href="./?commande='+encodeURIComponent(a.id)+'">COMMANDER</a>':'')+(a.lien_externe?'<a class="btn alt" href="'+esc(a.lien_externe)+'" target="_blank" rel="noopener">EN SAVOIR PLUS</a>':'')+'</div></div></article>';}
function cardProduct(p){const qty=Number(p.quantite||0);return '<article class="product">'+(p.photo_url?'<img src="'+esc(p.photo_url)+'" alt="'+esc(p.nom)+'" loading="lazy">':'')+'<div class="product-body"><h3>'+esc(p.nom)+'</h3><div class="price">'+money(p.prix_vente)+'</div><p class="stock"><span class="pill '+(qty>0?'':'out')+'">'+(qty>0?'Disponible':'Rupture de stock')+'</span> '+(qty>0?'Quantité disponible : '+qty:'')+'</p><a class="btn pink" href="./?commande='+encodeURIComponent(p.id)+'">COMMANDER</a></div></article>';}
async function load(){
 if(!sb){$('ads').textContent='Connexion au catalogue indisponible.';$('products').textContent='Rechargez la page lorsque votre connexion Internet est disponible.';return;}
 const [ads,products]=await Promise.all([
  sb.from('marketing_publications').select('id,titre,description,image_url,bouton_commander,bouton_catalogue,lien_externe,statut,date_debut,date_fin,ordre').eq('statut','publie').order('ordre').order('created_at',{ascending:false}),
  sb.from('products').select('id,nom,prix_vente,quantite,photo_url,code_barres').order('nom')
 ]);
 if(ads.error)$('ads').innerHTML='<p class="muted">Publicités temporairement indisponibles : '+esc(ads.error.message)+'</p>';
 else $('ads').innerHTML=(ads.data||[]).filter(a=>(!a.date_debut||new Date(a.date_debut)<=new Date())&&(!a.date_fin||new Date(a.date_fin)>=new Date())).map(cardAd).join('')||'<p class="muted">Aucune publicité en cours. Revenez bientôt découvrir nos offres.</p>';
 if(products.error)$('products').innerHTML='<p class="muted">Catalogue temporairement indisponible : '+esc(products.error.message)+'</p>';
 else $('products').innerHTML=(products.data||[]).map(cardProduct).join('')||'<p class="muted">Le catalogue sera bientôt disponible.</p>';
}
load().catch(e=>{console.error(e);$('ads').textContent='Erreur de chargement.';$('products').textContent='Erreur de chargement.';});
if(sb){sb.channel('gsmo-public-store-live').on('postgres_changes',{event:'*',schema:'public',table:'marketing_publications'},load).on('postgres_changes',{event:'*',schema:'public',table:'products'},load).subscribe();}
})();