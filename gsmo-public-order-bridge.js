/* GSMO/BUS — liaison commande publique vers l’espace sécurisé */
(function(){
'use strict';
const params=new URLSearchParams(location.search);
const productId=params.get('commande');
const sb=()=>window.GSMOSupabase;
const user=()=>window.GSMOCurrentUser;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let product=null,loading=false;
function homeNotice(){
 const home=document.getElementById('home');if(!home)return;
 if(document.getElementById('gsmoPublicOrderNotice'))return;
 const box=document.createElement('div');box.id='gsmoPublicOrderNotice';box.className='notice';box.style.marginTop='12px';
 box.innerHTML=(productId?'<b>Vous avez choisi un produit dans la boutique publique.</b><br>Connectez-vous si vous avez déjà un compte Client, ou créez gratuitement votre compte pour envoyer votre demande au Patron.':'<b>Découvrez la boutique publique GSMO/BUS.</b><br>Consultez librement les publicités, produits, prix et disponibilités du stock.')+'<div style="display:grid;gap:8px;margin-top:9px"><a class="btn magenta" href="./inscription-client.html'+(productId?'?commande='+encodeURIComponent(productId):'')+'">CRÉER UN COMPTE CLIENT / COMMANDER</a><a class="btn light" href="./boutique.html">VISITER LA BOUTIQUE PUBLIQUE</a></div>';
 home.appendChild(box);
}
async function showOrder(){
 const u=user(),view=document.getElementById('view');if(!u||!view)return;
 if(u.role!=='client'){
  view.innerHTML='<h3>Commande depuis la boutique publique</h3><div class="notice">Votre compte est connecté dans l’espace '+esc(u.role)+'. Pour enregistrer une commande en votre nom, connectez-vous avec un compte Client. Vos accès actuels restent inchangés.</div><button class="btn light" id="gsmoPublicOrderBack">RETOURNER AU TABLEAU DE BORD</button>';
  document.getElementById('gsmoPublicOrderBack').onclick=()=>window.show('dashboard');
  return;
 }
 view.innerHTML='<h3>Confirmer votre commande</h3><p>Chargement du produit…</p>';
 const {data,error}=await sb().from('products').select('id,nom,prix_vente,quantite,photo_url').eq('id',productId).maybeSingle();
 if(error||!data){view.innerHTML='<h3>Produit indisponible</h3><p class="error">'+esc(error?.message||'Ce produit n’est plus disponible.')+'</p>';return;}
 product=data;
 view.innerHTML='<h3>Confirmer votre commande</h3><div class="box" style="padding:12px">'+(data.photo_url?'<img src="'+esc(data.photo_url)+'" alt="'+esc(data.nom)+'" style="width:100%;max-height:190px;object-fit:contain">':'')+'<h3>'+esc(data.nom)+'</h3><p>Prix unitaire : <b>'+Number(data.prix_vente||0).toLocaleString('fr-FR')+' CDF</b></p><p>Disponibilité : '+Number(data.quantite||0)+'</p><label>Quantité souhaitée</label><input id="gsmoPublicOrderQty" type="number" min="1" max="'+Math.max(0,Number(data.quantite||0))+'" value="1" style="width:100%"><p id="gsmoPublicOrderTotal" class="notice"></p><button class="btn full" id="gsmoPublicOrderSubmit" type="button">ENVOYER MA COMMANDE</button><p id="gsmoPublicOrderStatus" class="muted" aria-live="polite"></p></div>';
 const qty=document.getElementById('gsmoPublicOrderQty'),total=document.getElementById('gsmoPublicOrderTotal'),button=document.getElementById('gsmoPublicOrderSubmit'),status=document.getElementById('gsmoPublicOrderStatus');
 function update(){const n=Number(qty.value||0);total.textContent='Total estimé : '+(n*Number(data.prix_vente||0)).toLocaleString('fr-FR')+' CDF';}
 qty.oninput=update;update();
 button.onclick=async()=>{
  const n=Number(qty.value);
  if(!Number.isFinite(n)||n<=0||n>Number(data.quantite||0)){status.textContent='Quantité invalide ou stock insuffisant.';return;}
  if(!confirm('Confirmer la commande de '+n+' × '+data.nom+' ? Le montant estimé est '+(n*Number(data.prix_vente||0)).toLocaleString('fr-FR')+' CDF.'))return;
  if(loading)return;loading=true;button.disabled=true;status.textContent='Enregistrement de votre commande…';
  try{
   const requestId=crypto.randomUUID();
   const {data:result,error:rpcError}=await sb().rpc('gsmo_public_place_order_v1',{p_product_id:productId,p_quantity:n,p_request_id:requestId});
   if(rpcError)throw rpcError;
   const order=Array.isArray(result)?result[0]:result;
   status.innerHTML='Commande enregistrée. Référence : <b>'+esc(order.order_id||'GSMO')+'</b>. Le Patron pourra la consulter et la traiter.';
   button.textContent='COMMANDE ENREGISTRÉE';button.disabled=true;history.replaceState({},'',location.pathname);
  }catch(e){status.textContent='Commande non enregistrée : '+(e.message||e);}
  finally{loading=false;if(!status.textContent.includes('Commande enregistrée'))button.disabled=false;}
 };
}
window.addEventListener('DOMContentLoaded',homeNotice);
if(productId)window.addEventListener('gsmo:session',()=>setTimeout(showOrder,250));
window.GSMOPublicOrderBridge={open:showOrder};
})();