/* GSMO/BUS — Gestion des demandes d'inscription Client par le Patron */
(function(){
'use strict';
const $=id=>document.getElementById(id),sb=()=>window.GSMOSupabase,u=()=>window.GSMOCurrentUser;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('fr-FR',{maximumFractionDigits:2});
function signupLink(){
 const login=$('login'),btn=$('loginBtn');if(!login||!btn||$('gsmoSignupLink'))return;
 const a=document.createElement('a');a.id='gsmoSignupLink';a.className='btn magenta full';a.href='./inscription-client.html';a.textContent='CRÉER UN COMPTE CLIENT';a.hidden=true;
 btn.insertAdjacentElement('afterend',a);
 document.querySelectorAll('[data-role]').forEach(b=>b.addEventListener('click',()=>{setTimeout(()=>{a.hidden=b.dataset.role!=='client';const q=new URLSearchParams(location.search).get('commande');a.href='./inscription-client.html'+(q?'?commande='+encodeURIComponent(q):'')},0)}));
}
async function screen(){
 const host=$('view'),client=sb();if(!host)return;
 if(u()?.role!=='patron'){host.innerHTML='<p class="error">Accès réservé au Patron.</p>';return}
 host.innerHTML='<h3>Demandes d’inscription Client</h3><p class="notice">Vérifiez l’identité du demandeur et les produits/quantités souhaités avant de valider. Le compte Client et sa commande éventuelle ne seront créés qu’après votre approbation.</p><div id="gsmoRegSummary" class="muted">Chargement…</div><div id="gsmoRegRows"></div><button id="gsmoRegRefresh" type="button" class="btn light full">ACTUALISER LES DEMANDES</button>';
 async function load(){
  const box=$('gsmoRegRows'),summary=$('gsmoRegSummary');box.innerHTML='<p>Chargement des demandes…</p>';
  try{
   const {data,error}=await client.from('client_registration_requests').select('id,auth_user_id,nom,email,telephone,adresse,ville,requested_items,statut,motif_refus,order_id,created_at,reviewed_at').order('created_at',{ascending:false}).limit(200);
   if(error)throw error;
   const rows=data||[],pending=rows.filter(x=>x.statut==='en_attente');
   summary.innerHTML='<b>'+pending.length+'</b> demande(s) en attente · '+rows.length+' au total.';
   const ids=[...new Set(rows.flatMap(r=>(Array.isArray(r.requested_items)?r.requested_items:[]).map(x=>x.product_id).filter(Boolean)))];
   let products={};
   if(ids.length){const q=await client.from('products').select('id,nom,prix_vente,quantite').in('id',ids);if(q.error)throw q.error;(q.data||[]).forEach(p=>products[p.id]=p)}
   box.innerHTML=rows.map(r=>{
    const items=Array.isArray(r.requested_items)?r.requested_items:[];
    const qty=items.reduce((n,x)=>n+Number(x.quantity||0),0);
    let total=0;
    const detail=items.map(x=>{const p=products[x.product_id],q=Number(x.quantity||0),price=Number(p?.prix_vente||0);total+=q*price;return '<li><b>'+esc(p?.nom||'Produit indisponible')+'</b> — quantité demandée : <b>'+money(q)+'</b> · prix actuel : '+money(price)+' CDF · stock actuel : '+money(p?.quantite||0)+'</li>'}).join('');
    const state=r.statut==='en_attente'?'En attente':r.statut==='validee'?'Validée':'Refusée';
    return '<article class="box" style="padding:13px;margin:11px 0;border:1px solid #d8e3ee;border-radius:13px;background:white"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h4 style="margin:0">'+esc(r.nom)+'</h4><span class="pill">'+state+'</span></div><p><b>E-mail :</b> '+esc(r.email)+'<br><b>Téléphone :</b> '+esc(r.telephone)+'<br><b>Adresse :</b> '+esc(r.adresse)+', '+esc(r.ville)+'<br><b>Date :</b> '+esc(new Date(r.created_at).toLocaleString('fr-FR'))+'</p><p><b>Produits demandés :</b> '+items.length+' · <b>Quantité totale :</b> '+money(qty)+'</p><ul>'+ (detail||'<li>Inscription sans commande de produit.</li>')+'</ul><p><b>Total indicatif :</b> '+money(total)+' CDF</p><p class="muted">Le prix et le stock seront revérifiés au moment de la validation. Les stocks ne sont pas diminués par une demande.</p>'+(r.statut==='en_attente'?'<div class="actions" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-approve="'+esc(r.id)+'">VALIDER L’INSCRIPTION'+(items.length?' ET LA COMMANDE':'')+'</button><button type="button" class="btn danger" data-reject="'+esc(r.id)+'">REFUSER LA DEMANDE</button></div>':(r.order_id?'<p class="success">Commande créée : '+esc(r.order_id)+'</p>':'')+(r.motif_refus?'<p class="error">Motif : '+esc(r.motif_refus)+'</p>':''))+'</article>';
   }).join('')||'<p class="notice">Aucune demande d’inscription reçue pour le moment.</p>';
   box.querySelectorAll('[data-approve]').forEach(b=>b.onclick=async()=>{
    const r=rows.find(x=>x.id===b.dataset.approve);if(!r)return;
    const items=Array.isArray(r.requested_items)?r.requested_items:[],qty=items.reduce((n,x)=>n+Number(x.quantity||0),0);
    if(!confirm('Confirmer la validation de l’inscription de '+r.nom+' ?'+(items.length?' Une commande de '+items.length+' produit(s), quantité totale '+money(qty)+' sera créée après vérification du stock et des prix.':'')))return;
    b.disabled=true;try{const q=await client.from('client_registration_requests').update({statut:'validee'}).eq('id',r.id).eq('statut','en_attente').select('id,statut,order_id').single();if(q.error)throw q.error;if(!q.data)throw new Error('Cette demande a déjà été traitée.');alert('Inscription validée. '+(q.data.order_id?'La commande a également été créée.':'Le compte Client est activé.'));await load()}catch(e){alert('Validation impossible : '+e.message);b.disabled=false}
   });
   box.querySelectorAll('[data-reject]').forEach(b=>b.onclick=async()=>{
    const r=rows.find(x=>x.id===b.dataset.reject);if(!r||!confirm('Confirmer le refus de la demande d’inscription de '+r.nom+' ? Aucun profil Client ni commande ne sera créé.'))return;
    b.disabled=true;try{const q=await client.from('client_registration_requests').update({statut:'refusee',motif_refus:'Demande refusée par le Patron.'}).eq('id',r.id).eq('statut','en_attente').select('id,statut').single();if(q.error)throw q.error;if(!q.data)throw new Error('Cette demande a déjà été traitée.');alert('Demande refusée.');await load()}catch(e){alert('Refus impossible : '+e.message);b.disabled=false}
   });
  }catch(e){summary.className='error';summary.textContent='Impossible de charger les demandes : '+e.message;box.innerHTML='<button type="button" class="btn light" id="gsmoRegRetry">RÉESSAYER</button>';const retry=$('gsmoRegRetry');if(retry)retry.onclick=load}
 }
 $('gsmoRegRefresh').onclick=load;await load();
}
const oldShow=window.show;
window.show=function(s){if(s==='clientRegistrationRequests')return screen();return typeof oldShow==='function'?oldShow.apply(this,arguments):undefined};
const oldBuild=window.buildNav;
window.buildNav=function(){if(typeof oldBuild==='function')oldBuild.apply(this,arguments);const nav=$('nav');if(!nav||u()?.role!=='patron')return;let b=nav.querySelector('[data-sec="clientRegistrationRequests"]');if(!b){b=document.createElement('button');b.type='button';b.dataset.sec='clientRegistrationRequests';b.textContent='Demandes clients';nav.appendChild(b)}b.onclick=e=>{e.preventDefault();window.show('clientRegistrationRequests')}};
function init(){signupLink();const q=new URLSearchParams(location.search);if(q.get('inscription')==='confirmee'){const msg=$('loginMsg');if(msg)msg.textContent='Adresse e-mail confirmée. Attendez la validation de votre inscription par le Patron avant de vous connecter.'}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('gsmo:session',()=>{if(u()?.role==='patron')setTimeout(()=>{const nav=$('nav');if(nav&&!nav.querySelector('[data-sec="clientRegistrationRequests"]'))window.buildNav()},0)});
window.GSMOClientRegistration={open:screen};
})();
