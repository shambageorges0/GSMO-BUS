/* GSMO/BUS V83 — présences Patron et tri multicritère */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const sb=()=>window.GSMOSupabase;
 const user=()=>window.GSMOCurrentUser||null;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const localTime=()=>{const d=new Date();return [String(d.getHours()).padStart(2,'0'),String(d.getMinutes()).padStart(2,'0')].join(':')};
 const fmtDate=x=>{if(!x)return '—';const d=String(x).slice(0,10).split('-');return d.length===3?d[2]+'/'+d[1]+'/'+d[0]:String(x)};
 const fmtTime=x=>x?new Date(x).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'—';
 async function patronAttendance(){
  const el=$('view'),client=sb();
  if(!el)return;
  if(!client){el.innerHTML='<h3>Présence des vendeurs</h3><p class="error">Connexion Supabase indisponible. Reconnectez-vous.</p>';return;}
  el.innerHTML=`<h3>Présence et absence des vendeurs</h3>
   <p class="muted">Le Patron peut enregistrer ou corriger la présence, le départ et l’absence. Chaque saisie est validée et conservée dans l’historique.</p>
   <section class="g9card">
    <h4>Enregistrer une présence ou une absence</h4>
    <label>Vendeur</label><select id="v83Seller"><option value="">Chargement des vendeurs…</option></select>
    <label>Date</label><input id="v83Date" type="date" value="${today()}">
    <label>Situation</label><select id="v83Status"><option value="present">Présent</option><option value="absent">Absent</option></select>
    <div id="v83Times"><label>Heure d’arrivée</label><input id="v83In" type="time" value="${localTime()}"><label>Heure de départ (facultatif)</label><input id="v83Out" type="time"></div>
    <label>Motif / observation (facultatif)</label><input id="v83Reason" maxlength="240" placeholder="Ex. absence justifiée, congé, retard…">
    <button type="button" class="btn full" id="v83Save">ENREGISTRER LA PRÉSENCE / ABSENCE</button><p id="v83Msg" role="status" class="notice"></p>
   </section>
   <h4>Pointages de la date</h4><div id="v83Today" class="muted">Chargement…</div>
   <h4>Historique — classement</h4><label>Afficher l’historique</label><select id="v83Order"><option value="new">Date : plus récent d’abord</option><option value="old">Date : plus ancien d’abord</option><option value="seller">Vendeur A–Z</option><option value="status">Statut A–Z</option></select>
   <div id="v83History" class="muted">Chargement…</div>
   <button type="button" class="btn light full" id="v83Refresh">ACTUALISER</button>`;
  const seller=$('v83Seller'),status=$('v83Status'),msg=$('v83Msg');
  let sellers=[],rows=[];
  status.onchange=()=>{$('v83Times').style.display=status.value==='present'?'block':'none'};
  async function load(){
   msg.textContent='';$('v83Today').textContent='Chargement…';$('v83History').textContent='Chargement…';
   try{
    const [pr,ar]=await Promise.all([client.from('profiles').select('id,nom,role').eq('role','vendeur'),client.from('attendance').select('*').order('date_presence',{ascending:false}).limit(1500)]);
    if(pr.error)throw pr.error;if(ar.error)throw ar.error;
    sellers=(pr.data||[]).slice().sort((a,b)=>norm(a.nom).localeCompare(norm(b.nom),'fr'));
    rows=ar.data||[];
    seller.innerHTML='<option value="">— Choisir un vendeur —</option>'+sellers.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nom||'Vendeur')+'</option>').join('');
    render();
   }catch(e){$('v83Today').innerHTML='<p class="error">Chargement impossible : '+esc(e.message)+'</p>';$('v83History').textContent='';}
  }
  function render(){
   const date=$('v83Date').value||today(),dayRows=rows.filter(r=>String(r.date_presence).slice(0,10)===date);
   $('v83Today').innerHTML='<div class="tablewrap"><table><thead><tr><th>Vendeur</th><th>Statut</th><th>Arrivée</th><th>Départ</th><th>Motif</th></tr></thead><tbody>'+
    sellers.map(p=>{const r=dayRows.find(x=>String(x.vendeur_id)===String(p.id));return '<tr><td>'+esc(p.nom||'Vendeur')+'</td><td><b>'+(!r?'Non pointé':String(r.statut).toLowerCase()==='absent'?'Absent':'Présent')+'</b></td><td>'+esc(fmtTime(r?.heure_arrivee))+'</td><td>'+esc(fmtTime(r?.heure_depart))+'</td><td>'+esc(r?.motif||'—')+'</td></tr>'}).join('')+'</tbody></table></div>';
   const order=$('v83Order').value;
   const list=rows.slice().sort((a,b)=>order==='old'?String(a.date_presence).localeCompare(String(b.date_presence)):order==='seller'?norm(sellers.find(p=>p.id===a.vendeur_id)?.nom).localeCompare(norm(sellers.find(p=>p.id===b.vendeur_id)?.nom),'fr'):order==='status'?norm(a.statut).localeCompare(norm(b.statut),'fr'):String(b.date_presence).localeCompare(String(a.date_presence)));
   $('v83History').innerHTML='<div class="tablewrap"><table><thead><tr><th>Date</th><th>Vendeur</th><th>Statut</th><th>Arrivée</th><th>Départ</th><th>Motif</th></tr></thead><tbody>'+list.map(r=>'<tr><td>'+esc(fmtDate(r.date_presence))+'</td><td>'+esc(sellers.find(p=>p.id===r.vendeur_id)?.nom||r.vendeur_id)+'</td><td>'+esc(r.statut)+'</td><td>'+esc(fmtTime(r.heure_arrivee))+'</td><td>'+esc(fmtTime(r.heure_depart))+'</td><td>'+esc(r.motif||'—')+'</td></tr>').join('')+'</tbody></table></div>'+(list.length?'':'<p>Aucun historique.</p>');
  }
  $('v83Date').onchange=render;$('v83Order').onchange=render;$('v83Refresh').onclick=load;
  $('v83Save').onclick=async()=>{
   const id=seller.value,date=$('v83Date').value,st=status.value,arrival=$('v83In').value,departure=$('v83Out').value,reason=$('v83Reason').value.trim();
   if(!id||!date){msg.className='error';msg.textContent='Choisissez un vendeur et une date.';return;}
   if(st==='present'&&!arrival){msg.className='error';msg.textContent='Indiquez l’heure d’arrivée.';return;}
   if(departure&&!arrival){msg.className='error';msg.textContent='Indiquez d’abord l’heure d’arrivée.';return;}
   const label=sellers.find(p=>p.id===id)?.nom||'ce vendeur';
   if(!confirm('Confirmer '+(st==='absent'?'l’absence':'la présence')+' de '+label+' le '+fmtDate(date)+' ?'))return;
   const btn=$('v83Save');btn.disabled=true;msg.className='notice';msg.textContent='Enregistrement sécurisé…';
   try{
    const iso=t=>t?new Date(date+'T'+t+':00').toISOString():null;
    const {data,error}=await client.rpc('gsmo_patron_set_attendance_v83',{p_vendeur_id:id,p_date_presence:date,p_statut:st,p_heure_arrivee:st==='present'?iso(arrival):null,p_heure_depart:st==='present'&&departure?iso(departure):null,p_motif:reason||null});
    if(error)throw error;
    msg.className='success';msg.textContent=data?.message||'Enregistrement effectué.';
    $('v83Reason').value='';await load();
   }catch(e){msg.className='error';msg.textContent='Échec : '+(e.message||e);}
   finally{btn.disabled=false;}
  };
  await load();
 }
 function sortMode(){try{return localStorage.getItem('gsmobus_sort_v83')||'name_asc'}catch(_){return 'name_asc'}}
 function setSortMode(v){try{localStorage.setItem('gsmobus_sort_v83',v)}catch(_){}}
 function productVal(p,key,index){
  if(key==='name_asc'||key==='name_desc')return norm(p.name||p.nom);
  if(key==='cat_asc')return norm(p.cat||p.category||p.categorie);
  if(key==='created_desc'||key==='created_asc')return Date.parse(p.createdAt||p.created_at||p.dateCreation||'')||index;
  if(key==='updated_desc'||key==='updated_asc')return Date.parse(p.updatedAt||p.updated_at||p.modifiedAt||'')||Date.parse(p.createdAt||p.created_at||'')||index;
  if(key==='rate_desc'||key==='rate_asc')return Number(p.taux_ecoulement??p.sellThroughRate??p.ecoulement??p.rate??0)||0;
  if(key==='qty_desc'||key==='qty_asc')return Number(p.qty??p.quantite??0)||0;
  return norm(p.name||p.nom);
 }
 function cmp(a,b,key,ia,ib){
  const av=productVal(a,key,ia),bv=productVal(b,key,ib);
  if(typeof av==='string')return av.localeCompare(bv,'fr',{sensitivity:'base',numeric:true})*(key==='name_desc'?-1:1);
  const desc=key.endsWith('_desc');return (av-bv)*(desc?-1:1);
 }
 function sortProductsArray(){
  if(typeof products==='undefined'||!Array.isArray(products))return;
  const key=sortMode();products.sort((a,b)=>cmp(a,b,key,products.indexOf(a),products.indexOf(b)));
 }
 function sortStockDom(target){
  const body=target?.querySelector('#gsmoStockTable tbody');if(!body)return;
  const key=sortMode(),headers=[...body.querySelectorAll('tr')].filter(r=>r.cells.length===1),groups=[];
  let current=null;
  [...body.querySelectorAll('tr')].forEach(r=>{if(r.cells.length===1){current={head:r,rows:[],cat:String(r.cells[0].textContent||'').replace(/\\s*\\(\\d+\\).*$/,'').trim()};groups.push(current)}else if(current)current.rows.push(r)});
  const all=(typeof products!=='undefined'&&Array.isArray(products))?products:[];
  const lookup=name=>all.find(p=>norm(p.name||p.nom)===norm(name));
  groups.forEach(g=>g.rows.sort((a,b)=>{const pa=lookup(a.cells[1]?.textContent),pb=lookup(b.cells[1]?.textContent);if(!pa||!pb)return 0;return cmp(pa,pb,key,all.indexOf(pa),all.indexOf(pb))}));
  if(key==='cat_asc'||key==='name_asc'||key==='name_desc')groups.sort((a,b)=>norm(a.cat).localeCompare(norm(b.cat),'fr'));
  else groups.sort((a,b)=>{const pa=lookup(a.rows[0]?.cells[1]?.textContent),pb=lookup(b.rows[0]?.cells[1]?.textContent);return pa&&pb?cmp(pa,pb,key,all.indexOf(pa),all.indexOf(pb)):0});
  const frag=document.createDocumentFragment();groups.forEach(g=>{frag.appendChild(g.head);g.rows.forEach(r=>frag.appendChild(r))});body.replaceChildren(frag);
 }
 function addSortControl(target){
  const table=target?.querySelector('#gsmoStockTable');if(!table||target.querySelector('#v83ProductSort'))return;
  const wrap=document.createElement('div');wrap.id='v83ProductSort';wrap.style.margin='14px 0';
  wrap.innerHTML='<label for="v83SortSelect">Trier les produits et catégories</label><select id="v83SortSelect" style="width:100%;padding:10px;border-radius:8px"><option value="name_asc">Nom du produit — A à Z</option><option value="name_desc">Nom du produit — Z à A</option><option value="cat_asc">Catégorie — A à Z</option><option value="created_desc">Date d’enregistrement — récent d’abord</option><option value="created_asc">Date d’enregistrement — ancien d’abord</option><option value="updated_desc">Dernière modification — récente d’abord</option><option value="updated_asc">Dernière modification — ancienne d’abord</option><option value="rate_desc">Taux d’écoulement — élevé d’abord</option><option value="rate_asc">Taux d’écoulement — faible d’abord</option><option value="qty_desc">Quantité en stock — élevée d’abord</option><option value="qty_asc">Quantité en stock — faible d’abord</option></select>';
  table.parentElement.insertBefore(wrap,table);const select=$('v83SortSelect');select.value=sortMode();select.onchange=()=>{setSortMode(select.value);sortProductsArray();sortStockDom(target)};sortStockDom(target);
 }
 const oldRender=window.renderProducts;
 if(typeof oldRender==='function')window.renderProducts=function(target){
  sortProductsArray();const out=oldRender.apply(this,arguments);const host=target||$('view');
  setTimeout(()=>{addSortControl(host);sortStockDom(host);const add=host?.querySelector('#addProduct');if(add&&!add.dataset.v83Bound){add.dataset.v83Bound='1';add.onclick=()=>{
    const name=host.querySelector('#pname')?.value.trim()||'',cat=host.querySelector('#pcat')?.value.trim()||'',buy=Number(host.querySelector('#pbuy')?.value),qty=Number(host.querySelector('#pqty')?.value);
    if(!name||!Number.isFinite(buy)||buy<0||!Number.isFinite(qty)||qty<0){host.querySelector('#productMsg').textContent='Remplissez correctement le nom, le prix et la quantité.';return;}
    const same=products.find(p=>norm(p.name||p.nom)===norm(name)&&norm(p.cat||p.category)===norm(cat)&&Number(p.buy??p.prix_achat)===buy);
    const conflict=products.find(p=>norm(p.name||p.nom)===norm(name)&&p!==same);
    if(conflict&&!same&&!confirm('Un produit portant ce nom existe déjà avec une autre catégorie ou un autre prix. Confirmer la création d’une fiche distincte ?'))return;
    if(same){if(!confirm('Ce produit existe déjà avec les mêmes caractéristiques. Ajouter '+qty+' unité(s) à la fiche existante ?'))return;same.qty=Number(same.qty||0)+qty;same.updatedAt=new Date().toISOString();}
    else{if(!confirm('Confirmer la création du produit '+name+' ?'))return;products.push({name,cat,buy,qty,opening:qty,lost:0,sold:0,transport:0,photoUrl:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});}
    if(typeof save==='function')save();window.renderProducts(host);
  }}},0);return out};
 const oldShow=window.show;
 if(typeof oldShow==='function')window.show=function(section){if(section==='teamAttendance'&&user()?.role==='patron'){patronAttendance();return;}return oldShow.apply(this,arguments)};
 const oldBuild=window.buildNav;
 if(typeof oldBuild==='function')window.buildNav=function(){const r=oldBuild.apply(this,arguments);const nav=$('nav');if(nav)[...nav.querySelectorAll('button')].sort((a,b)=>norm(a.textContent).localeCompare(norm(b.textContent),'fr',{sensitivity:'base'})).forEach(b=>nav.appendChild(b));return r};
 const priorAddQty=window.addQty;
 if(typeof priorAddQty==='function')window.addQty=function(i){
  const p=(typeof products!=='undefined'&&Array.isArray(products))?products[Number(i)]:null;
  const before=Number(p?.qty||0);priorAddQty.apply(this,arguments);
  if(p&&Number(p.qty)!==before){p.updatedAt=new Date().toISOString();if(typeof save==='function')save();}
 };
 window.GSMOV83={patronAttendance,sortProductsArray};
})();
