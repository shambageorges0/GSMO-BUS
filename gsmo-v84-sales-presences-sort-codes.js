/* GSMO/BUS V84 — vente attribuée, présence Patron, tri visible */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const sb=()=>window.GSMOSupabase||null;
 const me=()=>window.GSMOCurrentUser||null;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const host=()=>$('view');
 const uuid=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
 const dateNow=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const timeNow=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
 function saleScreen(){
  const el=host(),client=sb(),u=me();if(!el)return;
  if(!client||!u){el.innerHTML='<h3>Nouvelle vente</h3><p class="error">Session Supabase indisponible. Reconnectez-vous.</p>';return;}
  const actorId=u.uid||u.id,patron=u.role==='patron';
  el.innerHTML='<h3>Enregistrer une vente</h3>'+
   (patron?'<label>Enregistrer la vente au nom de</label><select id="v84Role"><option value="patron">Patron (moi-même)</option><option value="vendeur">Un vendeur</option><option value="associe">Un associé</option></select><div id="v84TargetBox"></div>':'<p class="notice">Cette vente sera enregistrée sur votre compte et visible en temps réel par le Patron.</p>')+
   '<section id="v84SaleForm" style="display:none"><label>Produit</label><select id="v84Product"><option value="">Chargement des produits…</option></select>'+
   '<div id="v84Stock" class="muted"></div><label>Quantité</label><input id="v84Qty" type="number" min="0.01" step="0.01" value="1">'+
   '<label>Prix unitaire initial du produit (CDF)</label><input id="v84OriginalPrice" type="number" min="0.01" step="0.01" readonly>'+
   '<label>Réduction (%)</label><input id="v84DiscountPercent" type="number" min="0" max="100" step="0.01" value="0">'+
   '<label>Montant de la réduction (CDF / unité)</label><input id="v84DiscountAmount" type="number" min="0" step="0.01" value="0">'+
   '<label>Prix unitaire réellement payé après réduction (CDF)</label><input id="v84Price" type="number" min="0.01" step="0.01">'+
   '<label>Nom du client (facultatif)</label><input id="v84Client" maxlength="120" placeholder="Nom du client">'+
   '<p id="v84Total" class="notice">Prix initial : — · Réduction : — · Total à payer : —</p><button type="button" class="btn full" id="v84Save">CONFIRMER ET ENREGISTRER LA VENTE</button><p id="v84Msg" role="status"></p></section>';
  let targetId=patron?null:actorId, targetName=patron?'Patron':(u.nom||'Mon compte'), products=[];
  const form=$('v84SaleForm');
  async function loadProducts(){
   const {data,error}=await client.from('products').select('id,nom,prix_vente,quantite,code_qr,code_barres,photo_url').gt('quantite',0).order('nom',{ascending:true}).limit(500);
   if(error)throw error;products=data||[];
   $('v84Product').innerHTML='<option value="">— Choisir un produit —</option>'+products.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom)+' · stock '+esc(p.quantite)+'</option>').join('');
   if(!products.length)$('v84Stock').textContent='Aucun produit disponible en stock.';
  }
  let discountEditedBy='percent';
  function updateTotal(source){
   if(source)discountEditedBy=source;
   const p=products.find(x=>x.id===$('v84Product').value),q=Number($('v84Qty').value),original=Number($('v84OriginalPrice').value);
   let pct=Math.max(0,Math.min(100,Number($('v84DiscountPercent').value)||0)),amount=Math.max(0,Number($('v84DiscountAmount').value)||0),unitDiscount=0;
   if(original>0){if(discountEditedBy==='amount'){unitDiscount=Math.min(original,amount);pct=unitDiscount/original*100;$('v84DiscountPercent').value=pct.toFixed(2);}else{unitDiscount=original*pct/100;amount=unitDiscount;$('v84DiscountAmount').value=amount.toFixed(2);}$('v84Price').value=Math.max(0,original-unitDiscount).toFixed(2);}
   const price=Number($('v84Price').value),before=q*original,discount=q*unitDiscount,total=q*price;
   $('v84Stock').textContent=p?'Stock disponible : '+p.quantite+' · '+(p.photo_url?'Photo disponible':''):'';
   $('v84Total').textContent=q>0&&original>0&&price>0?'Prix initial : '+before.toLocaleString('fr-FR')+' CDF · Réduction : '+discount.toLocaleString('fr-FR')+' CDF ('+pct.toFixed(2)+' %) · Total à payer : '+total.toLocaleString('fr-FR')+' CDF':'Prix initial : — · Réduction : — · Total à payer : —';
  }
  async function chooseTarget(){
   const role=$('v84Role').value,box=$('v84TargetBox');
   if(role==='patron'){targetId=actorId;targetName=u.nom||'Patron';box.innerHTML='<p class="notice">La vente sera enregistrée au nom du Patron.</p>';form.style.display='block';return;}
   form.style.display='none';box.innerHTML='<p class="muted">Chargement des comptes…</p>';
   try{
    const {data,error}=await client.from('profiles').select('id,nom,role').eq('role',role).order('nom',{ascending:true});
    if(error)throw error;
    const list=data||[];
    if(!list.length){box.innerHTML='<p class="error">Aucun compte '+(role==='vendeur'?'vendeur':'associé')+' trouvé.</p>';return;}
    box.innerHTML='<label>Choisir un seul compte</label><select id="v84Seller"><option value="">— Sélectionner —</option>'+list.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom||role)+' · '+esc(p.id.slice(0,8))+'</option>').join('')+'</select>';
    $('v84Seller').onchange=()=>{const p=list.find(x=>x.id===$('v84Seller').value);targetId=p?.id||null;targetName=p?.nom||role;form.style.display=targetId?'block':'none';};
   }catch(e){box.innerHTML='<p class="error">Chargement des comptes impossible : '+esc(e.message||e)+'</p>';}
  }
  if(patron)$('v84Role').onchange=chooseTarget;
  $('v84Product').onchange=()=>{const p=products.find(x=>x.id===$('v84Product').value);if(p){$('v84OriginalPrice').value=Number(p.prix_vente||0);$('v84DiscountPercent').value='0';$('v84DiscountAmount').value='0';discountEditedBy='percent';}updateTotal();};
  $('v84Qty').oninput=()=>updateTotal();$('v84DiscountPercent').oninput=()=>updateTotal('percent');$('v84DiscountAmount').oninput=()=>updateTotal('amount');
  $('v84Save').onclick=async()=>{
   const p=products.find(x=>x.id===$('v84Product').value),qty=Number($('v84Qty').value),price=Number($('v84Price').value),originalPrice=Number($('v84OriginalPrice').value),discountPercent=Number($('v84DiscountPercent').value)||0,discountAmount=Number($('v84DiscountAmount').value)||0,clientName=$('v84Client').value.trim();
   if(!targetId){alert('Sélectionnez le compte qui doit recevoir cette vente.');return;}
   if(!p||!Number.isFinite(qty)||qty<=0||qty>Number(p.quantite)||!Number.isFinite(price)||price<=0||!Number.isFinite(originalPrice)||originalPrice<=0||price>originalPrice||discountPercent<0||discountPercent>100){alert('Vérifiez le produit, la quantité, le stock, le prix initial et la réduction.');return;}
   const total=qty*price,before=qty*originalPrice,discount=before-total,actualPct=before?discount*100/before:0;if(!confirm('Confirmer la vente ?\nCompte : '+targetName+'\nProduit : '+p.nom+'\nQuantité : '+qty+'\nPrix initial total : '+before.toLocaleString('fr-FR')+' CDF\nRéduction : '+discount.toLocaleString('fr-FR')+' CDF ('+actualPct.toFixed(2)+' %)\nTotal réellement payé : '+total.toLocaleString('fr-FR')+' CDF\nLa vente, la caisse et le salaire éventuel seront recalculés dans Supabase.'))return;
   const btn=$('v84Save'),msg=$('v84Msg'),requestId=uuid();btn.disabled=true;msg.className='notice';msg.textContent='Enregistrement sécurisé…';
   try{
    const args={p_request_id:requestId,p_seller_id:targetId,p_product_id:p.id,p_quantity:qty,p_unit_price:price,p_client_name:clientName||null,p_confirm_similar:false,p_original_unit_price:originalPrice,p_discount_percent:actualPct,p_discount_amount:discount/qty};
    let result=await client.rpc('gsmo_record_sale_v84',args);if(result.error)throw result.error;
    if(result.data?.review_required){msg.className='notice';msg.textContent=result.data.message+' Le Patron doit décider dans « Ventes à confirmer ».';return;}
    if(result.data?.duplicate){
     if(!confirm(result.data.message+'\n\nConfirmez-vous qu’il s’agit réellement d’une nouvelle vente ?')){msg.className='notice';msg.textContent='Vente annulée : aucun doublon créé.';return;}
     result=await client.rpc('gsmo_record_sale_v84',{...args,p_confirm_similar:true});if(result.error)throw result.error;
    }
    if(!result.data?.succes||!result.data?.sale_id)throw new Error(result.data?.message||'La vente n’a pas été confirmée.');
    msg.className='success';msg.textContent='Vente enregistrée. Référence : '+result.data.sale_id+'. Le vendeur et le Patron voient la vente dans leurs comptes. Le stock, la caisse et le calcul de paie ont été actualisés par Supabase.';
    $('v84Qty').value='1';$('v84Client').value='';await loadProducts();$('v84Product').value='';$('v84OriginalPrice').value='';$('v84Price').value='';$('v84DiscountPercent').value='0';$('v84DiscountAmount').value='0';updateTotal();
   }catch(e){msg.className='error';msg.textContent='Vente non enregistrée : '+(e.message||e);}
   finally{btn.disabled=false;}
  };
  loadProducts().then(()=>{if(!patron){form.style.display='block';updateTotal();}else chooseTarget();}).catch(e=>{$('v84Stock').textContent='Catalogue indisponible : '+(e.message||e);});
 }
 async function attendanceScreen(){
  const el=host(),client=sb();if(!el)return;
  if(!client){el.innerHTML='<h3>Présence des vendeurs</h3><p class="error">Supabase indisponible.</p>';return;}
  el.innerHTML='<h3>Enregistrer la présence d’un vendeur</h3><p class="muted">Choisissez d’abord un vendeur. Le pointage enregistré par le Patron est validé immédiatement, transmis au vendeur et pris en compte dans le calcul de paie.</p>'+
   '<label>Vendeur</label><select id="v84AttSeller"><option value="">Chargement des vendeurs…</option></select>'+
   '<section id="v84AttForm" style="display:none"><label>Date</label><input id="v84AttDate" type="date" value="'+dateNow()+'"><label>Situation</label><select id="v84AttStatus"><option value="present">Présent</option><option value="retard">En retard</option><option value="absent">Absent</option></select>'+
   '<div id="v84AttTimes"><label>Heure d’arrivée</label><input id="v84AttIn" type="time" value="'+timeNow()+'"><label>Heure de départ (facultatif)</label><input id="v84AttOut" type="time"></div>'+
   '<label>Motif / observation</label><input id="v84AttReason" maxlength="240" placeholder="Motif d’absence, retard ou observation…">'+
   '<button type="button" class="btn full" id="v84AttSave">ENREGISTRER ET VALIDER</button><p id="v84AttMsg" role="status"></p></section>'+
   '<h4>Historique des pointages</h4><label>Classement</label><select id="v84AttSort"><option value="date_desc">Date — récent d’abord</option><option value="date_asc">Date — ancien d’abord</option><option value="name">Vendeur — A à Z</option><option value="status">Statut — A à Z</option></select><div id="v84AttHistory" class="muted">Chargement…</div>';
  let sellers=[],rows=[];
  const select=$('v84AttSeller');
  const status=$('v84AttStatus');
  status.onchange=()=>{$('v84AttTimes').style.display=status.value==='absent'?'none':'block';};
  async function refresh(){
   const {data,error}=await client.from('attendance').select('*').order('date_presence',{ascending:false}).limit(1500);if(error)throw error;rows=data||[];renderHistory();
  }
  function renderHistory(){
   const mode=$('v84AttSort').value;
   const ordered=rows.slice().sort((a,b)=>{
    if(mode==='date_asc')return String(a.date_presence).localeCompare(String(b.date_presence));
    if(mode==='name')return norm(sellers.find(x=>x.id===a.vendeur_id)?.nom).localeCompare(norm(sellers.find(x=>x.id===b.vendeur_id)?.nom),'fr');
    if(mode==='status')return norm(a.statut).localeCompare(norm(b.statut),'fr');
    return String(b.date_presence).localeCompare(String(a.date_presence));
   });
   $('v84AttHistory').innerHTML=ordered.length?'<div class="tablewrap"><table><thead><tr><th>Date</th><th>Vendeur</th><th>Situation</th><th>Arrivée</th><th>Départ</th><th>Motif</th><th>Validation</th></tr></thead><tbody>'+ordered.map(r=>'<tr><td>'+esc(r.date_presence)+'</td><td>'+esc(sellers.find(x=>x.id===r.vendeur_id)?.nom||r.vendeur_id)+'</td><td>'+esc(r.statut)+'</td><td>'+esc(r.heure_arrivee?new Date(r.heure_arrivee).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'—')+'</td><td>'+esc(r.heure_depart?new Date(r.heure_depart).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'—')+'</td><td>'+esc(r.motif||'—')+'</td><td>'+esc(r.validation_statut||'en_attente')+'</td></tr>').join('')+'</tbody></table></div>':'Aucun pointage enregistré.';
  }
  try{
   const {data,error}=await client.from('profiles').select('id,nom,role').eq('role','vendeur').order('nom',{ascending:true});if(error)throw error;sellers=data||[];
   select.innerHTML='<option value="">— Sélectionner un vendeur —</option>'+sellers.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom||'Vendeur')+'</option>').join('');
   select.onchange=()=>{$('v84AttForm').style.display=select.value?'block':'none';};
   $('v84AttSort').onchange=renderHistory;
   $('v84AttSave').onclick=async()=>{
    const id=select.value,date=$('v84AttDate').value,st=status.value,arr=$('v84AttIn').value,dep=$('v84AttOut').value,reason=$('v84AttReason').value.trim(),name=sellers.find(x=>x.id===id)?.nom||'ce vendeur',msg=$('v84AttMsg');
    if(!id||!date){msg.className='error';msg.textContent='Choisissez un vendeur et une date.';return;}
    if(st!=='absent'&&!arr){msg.className='error';msg.textContent='Indiquez l’heure d’arrivée.';return;}
    if(dep&&!arr){msg.className='error';msg.textContent='Indiquez l’heure d’arrivée avant le départ.';return;}
    if(!confirm('Confirmer '+(st==='absent'?'l’absence':st==='retard'?'le retard':'la présence')+' de '+name+' le '+date+' ?'))return;
    const btn=$('v84AttSave');btn.disabled=true;msg.className='notice';msg.textContent='Enregistrement…';
    try{
     const iso=t=>t?new Date(date+'T'+t+':00').toISOString():null;
     const {data,error}=await client.rpc('gsmo_patron_set_attendance_v83',{p_vendeur_id:id,p_date_presence:date,p_statut:st,p_heure_arrivee:st==='absent'?null:iso(arr),p_heure_depart:st==='absent'?null:iso(dep),p_motif:reason||null});
     if(error)throw error;if(!data?.succes)throw new Error(data?.message||'Enregistrement refusé.');
     msg.className='success';msg.textContent=data.message+' Notification envoyée au vendeur. Paie recalculée automatiquement.';$('v84AttReason').value='';await refresh();
    }catch(e){msg.className='error';msg.textContent='Échec : '+(e.message||e);}
    finally{btn.disabled=false;}
   };
   await refresh();
  }catch(e){$('v84AttHistory').innerHTML='<p class="error">Chargement impossible : '+esc(e.message||e)+'</p>';}
 }

 async function saleReviewsScreen(){
  const el=host(),client=sb();if(!el||!client)return;
  el.innerHTML='<h3>Ventes à confirmer</h3><p class="muted">Lorsqu’un vendeur tente d’enregistrer une vente qui ressemble à une vente déjà enregistrée par le Patron, elle reste en attente. Le Patron vérifie puis confirme ou refuse.</p><div id="v84ReviewRows">Chargement…</div><button type="button" class="btn light full" id="v84ReviewRefresh">ACTUALISER</button>';
  async function load(){
   const box=$('v84ReviewRows');box.textContent='Chargement…';
   try{
    const {data,error}=await client.from('gsmo_sale_review_v84').select('*').eq('status','pending').order('created_at',{ascending:false});
    if(error)throw error;const rows=data||[];
    const ids=[...new Set(rows.map(x=>x.seller_id))],pids=[...new Set(rows.map(x=>x.product_id))];
    const [pr,prod]=await Promise.all([
     ids.length?client.from('profiles').select('id,nom').in('id',ids):Promise.resolve({data:[],error:null}),
     pids.length?client.from('products').select('id,nom').in('id',pids):Promise.resolve({data:[],error:null})
    ]);
    if(pr.error)throw pr.error;if(prod.error)throw prod.error;
    const names=new Map((pr.data||[]).map(x=>[x.id,x.nom])),products=new Map((prod.data||[]).map(x=>[x.id,x.nom]));
    box.innerHTML=rows.length?rows.map(r=>'<article style="border:1px solid #c8dced;border-radius:10px;padding:12px;margin:9px 0;background:white"><b>'+esc(names.get(r.seller_id)||'Vendeur')+'</b><p>Produit : '+esc(products.get(r.product_id)||r.product_id)+'</p><p>Quantité : '+esc(r.quantity)+' · Prix unitaire net : '+Number(r.unit_price).toLocaleString('fr-FR')+' CDF</p><p>Réduction : '+Number(r.montant_reduction||0).toLocaleString('fr-FR')+' CDF ('+Number(r.reduction_pourcentage||0).toFixed(2)+' %)</p><p>Client : '+esc(r.client_name||'—')+'</p><p class="muted">Demande : '+new Date(r.created_at).toLocaleString('fr-FR')+'</p><button type="button" class="btn" data-v84-approve="'+r.id+'">CONFIRMER LA NOUVELLE VENTE</button> <button type="button" class="btn danger" data-v84-reject="'+r.id+'">REFUSER — DOUBLON</button></article>').join(''):'<p class="notice">Aucune vente en attente de confirmation.</p>';
    box.querySelectorAll('[data-v84-approve]').forEach(b=>b.onclick=()=>decide(b.dataset.v84Approve,'approve',b));
    box.querySelectorAll('[data-v84-reject]').forEach(b=>b.onclick=()=>decide(b.dataset.v84Reject,'reject',b));
   }catch(e){box.innerHTML='<p class="error">Impossible de charger les demandes : '+esc(e.message||e)+'</p>';}
  }
  async function decide(id,decision,button){
   const yes=decision==='approve'?'Confirmer cette nouvelle vente ? Elle sera ajoutée au stock vendu, à la caisse et au calcul de paie.':'Confirmer le refus ? Aucun stock ni caisse ne sera modifié.';
   if(!confirm(yes))return;button.disabled=true;
   try{const {data,error}=await client.rpc('gsmo_review_sale_v84',{p_review_id:id,p_decision:decision});if(error)throw error;if(!data?.succes)throw new Error(data?.message||'Décision non confirmée.');await load();}
   catch(e){alert('Décision impossible : '+(e.message||e));button.disabled=false;}
  }
  $('v84ReviewRefresh').onclick=load;await load();
 }

 function installProductSort(){
  const table=$('gsmoStockTable'),el=host();if(!table||!el||$('v84ProductSort'))return;
  const box=document.createElement('div');box.id='v84ProductSort';box.style.cssText='margin:12px 0;padding:10px;border:1px solid #c8dced;border-radius:10px;background:#f8fbff';
  box.innerHTML='<label for="v84Sort">Trier les produits</label><select id="v84Sort" style="width:100%"><option value="name_asc">Nom — A à Z</option><option value="name_desc">Nom — Z à A</option><option value="category">Catégorie — A à Z</option><option value="date_desc">Date d’enregistrement — récent d’abord</option><option value="date_asc">Date d’enregistrement — ancien d’abord</option><option value="rate_desc">Taux d’écoulement — élevé d’abord</option><option value="rate_asc">Taux d’écoulement — faible d’abord</option><option value="qty_desc">Quantité — élevée d’abord</option><option value="qty_asc">Quantité — faible d’abord</option></select>';
  table.parentElement.insertBefore(box,table);
  const select=$('v84Sort');try{select.value=localStorage.getItem('gsmobus_sort_v84')||'name_asc';}catch(_){}
  let metadata=[];
  const sort=()=>{
   const mode=select.value,body=table.querySelector('tbody');if(!body)return;
   const rows=[...body.querySelectorAll('tr')];
   rows.sort((ra,rb)=>{
    const nameA=ra.cells[1]?.textContent.trim()||'',nameB=rb.cells[1]?.textContent.trim()||'';
    const a=metadata.find(x=>norm(x.nom)===norm(nameA))||{},b=metadata.find(x=>norm(x.nom)===norm(nameB))||{};
    if(mode==='name_asc')return norm(nameA).localeCompare(norm(nameB),'fr');
    if(mode==='name_desc')return norm(nameB).localeCompare(norm(nameA),'fr');
    if(mode==='category')return norm(ra.cells[2]?.textContent).localeCompare(norm(rb.cells[2]?.textContent),'fr')||norm(nameA).localeCompare(norm(nameB),'fr');
    if(mode==='date_asc'||mode==='date_desc'){const d=(Date.parse(a.created_at||'')||0)-(Date.parse(b.created_at||'')||0);return mode==='date_asc'?d:-d;}
    if(mode==='rate_asc'||mode==='rate_desc'){const d=Number(a.taux_ecoulement||0)-Number(b.taux_ecoulement||0);return mode==='rate_asc'?d:-d;}
    const d=Number(a.quantite||0)-Number(b.quantite||0);return mode==='qty_asc'?d:-d;
   });
   rows.forEach(r=>body.appendChild(r));
  };
  select.onchange=()=>{try{localStorage.setItem('gsmobus_sort_v84',select.value);}catch(_){}sort();};
  const client=sb();if(client)client.from('products').select('nom,quantite,taux_ecoulement,created_at').then(({data})=>{metadata=data||[];sort();});
  sort();
 }
 const priorShow=window.show;
 window.show=function(section){
  if(section==='newSale'&&['patron','vendeur','associe'].includes(me()?.role)){saleScreen();return;}
  if(section==='teamAttendance'&&me()?.role==='patron'){attendanceScreen();return;}
  if(section==='salesReview'&&me()?.role==='patron'){saleReviewsScreen();return;}
  const r=priorShow.apply(this,arguments);
  if(section==='products')setTimeout(installProductSort,80);
  return r;
 };
 const priorBuild=window.buildNav;
 window.buildNav=function(){
  const r=typeof priorBuild==='function'?priorBuild.apply(this,arguments):undefined;
  const nav=$('nav'),u=me();if(nav&&u?.role==='patron'&&!nav.querySelector('[data-sec="salesReview"]')){const rb=document.createElement('button');rb.type='button';rb.dataset.sec='salesReview';rb.textContent='Ventes à confirmer';rb.onclick=()=>window.show('salesReview');nav.appendChild(rb);}
  if(nav&&['patron','associe'].includes(u?.role)&&!nav.querySelector('[data-sec="newSale"]')){
   const b=document.createElement('button');b.type='button';b.dataset.sec='newSale';b.textContent='Enregistrer une vente';b.onclick=()=>window.show('newSale');nav.appendChild(b);
  }
  if(nav)[...nav.querySelectorAll('button')].sort((a,b)=>norm(a.textContent).localeCompare(norm(b.textContent),'fr')).forEach(b=>nav.appendChild(b));
  return r;
 };
 window.GSMOV84={saleScreen,attendanceScreen,saleReviewsScreen,installProductSort};
})();