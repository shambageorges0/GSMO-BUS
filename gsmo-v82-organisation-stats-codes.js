/* GSMO/BUS V82 — classement, statistiques par période, archivage et codes produits */
(function(){
 'use strict';
 const $=id=>document.getElementById(id), sb=()=>window.GSMOSupabase, patron=()=>window.GSMOCurrentUser?.role==='patron';
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=x=>Number.isFinite(Number(x))?Number(x):0, fmt=x=>num(x).toLocaleString('fr-FR',{maximumFractionDigits:2});
 const alpha=(a,b)=>String(a??'').localeCompare(String(b??''),'fr',{sensitivity:'base',numeric:true});
 function sortProducts(){if(Array.isArray(products))products.sort((a,b)=>alpha(a.name||a.nom,b.name||b.nom));}
 function sortNav(){const nav=$('nav');if(!nav)return;[...nav.querySelectorAll('button')].sort((a,b)=>alpha(a.textContent,b.textContent)).forEach(x=>nav.appendChild(x));}
 function groupStock(){
  const table=$('gsmoStockTable'),body=table?.querySelector('tbody');if(!body)return;
  const rows=[...body.querySelectorAll('tr')].filter(r=>r.cells.length===7);
  if(!rows.length)return;
  const groups=new Map();
  rows.forEach((r,i)=>{const cat=(r.cells[2]?.textContent||'Sans catégorie').trim()||'Sans catégorie';if(!groups.has(cat))groups.set(cat,[]);groups.get(cat).push(r);});
  const frag=document.createDocumentFragment();
  [...groups.keys()].sort(alpha).forEach(cat=>{
   const head=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=7;
   const b=document.createElement('button');b.type='button';b.className='btn light';b.style.width='100%';b.style.textAlign='left';b.textContent=cat+' ('+groups.get(cat).length+')  ▾';
   cell.appendChild(b);head.appendChild(cell);frag.appendChild(head);
   const members=groups.get(cat);members.sort((a,b)=>alpha(a.cells[1]?.textContent,b.cells[1]?.textContent));
   let open=true;b.onclick=()=>{open=!open;members.forEach(r=>r.hidden=!open);b.textContent=cat+' ('+members.length+') '+(open?'▾':'▸');};
   members.forEach(r=>frag.appendChild(r));
  });
  body.replaceChildren(frag);
 }
 const oldRenderProducts=window.renderProducts;
 if(typeof oldRenderProducts==='function')window.renderProducts=function(v){sortProducts();const r=oldRenderProducts.apply(this,arguments);groupStock();return r;};
 const oldBuild=window.buildNav;
 if(typeof oldBuild==='function')window.buildNav=function(){const r=oldBuild.apply(this,arguments);sortNav();return r;};
 function periodRange(period){
  const now=new Date(),start=new Date(now);
  if(period==='day')start.setHours(0,0,0,0);
  else if(period==='week'){start.setDate(start.getDate()-6);start.setHours(0,0,0,0);}
  else if(period==='month')start.setDate(1),start.setHours(0,0,0,0);
  else start.setMonth(0,1),start.setHours(0,0,0,0);
  return {from:start.toISOString(),to:new Date(now.getTime()+1000).toISOString()};
 }
 async function analytics(host){
  if(!patron()){host.innerHTML='<p>Accès réservé au Patron.</p>';return;}
  host.innerHTML='<h3>Statistiques des produits</h3><label>Période d’analyse</label><select id="v82Period"><option value="day">Aujourd’hui</option><option value="week">7 derniers jours</option><option value="month">Mois en cours</option><option value="year">Année en cours</option></select><div id="v82Stats" class="notice">Chargement des statistiques…</div>';
  const client=sb();if(!client){$('v82Stats').textContent='Connexion Supabase indisponible.';return;}
  $('v82Period').onchange=load;
  async function load(){
   const range=periodRange($('v82Period').value),box=$('v82Stats');box.textContent='Calcul en cours…';
   try{
    const [sr,mr,pr]=await Promise.all([
     client.from('sales').select('id,montant_total,devise,created_at').gte('created_at',range.from).lte('created_at',range.to).order('created_at',{ascending:false}),
     client.from('stock_movements').select('product_id,movement_type,quantity,reason,created_at').gte('created_at',range.from).lte('created_at',range.to),
     client.from('products').select('id,nom,prix_achat,prix_vente,quantite')
    ]);
    if(sr.error)throw sr.error;if(mr.error)throw mr.error;if(pr.error)throw pr.error;
    const sales=sr.data||[],moves=mr.data||[],prods=pr.data||[],ids=sales.map(x=>x.id);
    let items=[];
    for(let i=0;i<ids.length;i+=150){const batch=ids.slice(i,i+150);if(!batch.length)continue;const r=await client.from('sale_items').select('sale_id,product_id,quantity,unit_price,total,prix_achat_unitaire').in('sale_id',batch);if(r.error)throw r.error;items.push(...(r.data||[]));}
    const map=new Map(prods.map(p=>[String(p.id),{name:p.nom||'Produit',buy:num(p.prix_achat),sell:num(p.prix_vente),qty:num(p.quantite),sold:0,revenue:0,profit:0,loss:0,lossValue:0}]));
    const saleCurrency=new Map(sales.map(s=>[String(s.id),String(s.devise||'CDF').toUpperCase()]));
    items.forEach(it=>{const p=map.get(String(it.product_id));if(!p)return;const q=num(it.quantity),total=num(it.total)||q*num(it.unit_price),buy=num(it.prix_achat_unitaire)||p.buy;p.sold+=q;p.revenue+=total;if(saleCurrency.get(String(it.sale_id))!=='USD')p.profit+=total-buy*q;});
    moves.forEach(m=>{const p=map.get(String(m.product_id));if(!p)return;const type=String(m.movement_type||'').toLowerCase()+' '+String(m.reason||'').toLowerCase();if(/perte|casse|brise|avari|damage|loss/.test(type)){p.loss+=num(m.quantity);p.lossValue+=num(m.quantity)*p.buy;}});
    const arr=[...map.values()],by=(k)=>[...arr].sort((a,b)=>b[k]-a[k]),capital=arr.map(p=>({...p,capital:p.qty*p.buy})).sort((a,b)=>b.capital-a.capital);
    const list=(rows,k,label)=>'<h4>'+label+'</h4><ol>'+rows.slice(0,8).map(p=>'<li><b>'+esc(p.name)+'</b> — '+fmt(p[k])+'</li>').join('')+'</ol>';
    const bestProfit=by('profit').filter(p=>p.profit>0),bestSales=by('sold').filter(p=>p.sold>0),losses=by('loss').filter(p=>p.loss>0),slow=arr.filter(p=>p.sold===0).sort((a,b)=>b.capital-a.capital);
    const revenueCdf=sales.filter(x=>String(x.devise||'CDF').toUpperCase()!=='USD').reduce((s,x)=>s+num(x.montant_total),0),revenueUsd=sales.filter(x=>String(x.devise||'CDF').toUpperCase()==='USD').reduce((s,x)=>s+num(x.montant_total),0),profit=arr.reduce((s,x)=>s+x.profit,0),lossValue=arr.reduce((s,x)=>s+x.lossValue,0);
    box.innerHTML='<div class="stats"><div class="stat"><small>Ventes enregistrées</small><strong>'+sales.length+'</strong></div><div class="stat"><small>Chiffre d’affaires CDF</small><strong>'+fmt(revenueCdf)+' CDF</strong></div><div class="stat"><small>Chiffre d’affaires USD</small><strong>'+fmt(revenueUsd)+' USD</strong></div><div class="stat"><small>Bénéfice brut estimé CDF</small><strong>'+fmt(profit)+' CDF</strong></div><div class="stat"><small>Valeur des pertes/casses</small><strong>'+fmt(lossValue)+' CDF</strong></div></div>'+
     '<p class="muted">Le bénéfice brut estimé est calculé en CDF uniquement pour éviter de mélanger CDF et USD. Il utilise le prix d’achat unitaire conservé sur la vente, ou le prix d’achat actuel si cette valeur historique manque. Les ventes en USD sont affichées séparément dans le chiffre d’affaires.</p>'+
     list(capital,'capital','Capital immobilisé — produits qui retiennent le plus de capital')+
     list(bestProfit,'profit','Produits qui ont généré le plus de bénéfice')+
     list(bestSales,'sold','Produits les plus vendus')+
     list([...arr].sort((a,b)=>a.sold-b.sold),'sold','Produits les moins vendus')+
     list(losses,'loss','Produits les plus perdus ou cassés')+
     list(slow,'capital','Produits sans vente sur la période, classés par capital immobilisé');
   }catch(e){box.textContent='Statistiques non disponibles : '+(e.message||e)+'. Vérifiez les droits de lecture Supabase.';}
  }
  await load();
 }
 function loadScript(url,globalName){
  return new Promise((resolve,reject)=>{if(window[globalName])return resolve();const s=document.createElement('script');s.src=url;s.onload=()=>window[globalName]?resolve():reject(new Error('Bibliothèque non chargée'));s.onerror=()=>reject(new Error('Connexion requise pour générer le visuel du code.'));document.head.appendChild(s);});
 }
 function newCode(p){const id=String(p&&p.id||'').replace(/-/g,'').toUpperCase();if(!/^[0-9A-F]{32}$/.test(id))throw new Error('Le produit doit d’abord être synchronisé pour disposer de son identifiant unique.');return 'GSMO-PRODUIT-'+id;}
 async function codes(host){
  if(!patron()){host.innerHTML='<p>Accès réservé au Patron.</p>';return;}
  sortProducts();
  host.innerHTML='<h3>Génération des codes QR et codes-barres</h3><p class="muted">Sélectionnez un produit. Si aucun code n’existe, GSMO crée un identifiant unique et le conserve sur la fiche produit.</p><label>Produit</label><select id="v82Product"><option value="">— Choisir —</option>'+products.map((p,i)=>'<option value="'+i+'">'+esc(p.name||p.nom)+'</option>').join('')+'</select><div id="v82Codes" class="notice">Sélectionnez un produit.</div><button class="btn full" id="v82Generate" type="button">GÉNÉRER / COMPLÉTER LES CODES</button><div id="v82CodeStatus" role="status"></div>';
  $('v82Product').onchange=display;
  $('v82Generate').onclick=generate;
  function display(){
   const p=products[Number($('v82Product').value)],box=$('v82Codes');if(!p){box.textContent='Sélectionnez un produit.';return;}
   box.innerHTML='<p><b>'+esc(p.name)+'</b></p><p>Code QR : '+esc(p.codeQr||'Non attribué')+'</p><p>Code-barres : '+esc(p.codeBarres||'Non attribué')+'</p>';
  }
  async function generate(){
   const i=$('v82Product').value;if(i==='')return;
   const p=products[Number(i)],status=$('v82CodeStatus');if(!confirm('Confirmer la création ou la mise à jour des codes du produit « '+p.name+' » ?'))return;
   try{
    if(!p.codeQr)p.codeQr=newCode(p);if(!p.codeBarres)p.codeBarres='GSMO'+String(p.id).replace(/-/g,'').slice(0,20).toUpperCase();
    if(!p.id||!/^[0-9a-f-]{36}$/i.test(String(p.id))){if(typeof window.gsmoSyncSupabaseProducts==='function')await window.gsmoSyncSupabaseProducts();}
    if(!p.id||!/^[0-9a-f-]{36}$/i.test(String(p.id)))throw new Error('Le produit doit être synchronisé avant de sauvegarder son code.');
    const client=sb();if(!client)throw new Error('Connexion Supabase indisponible.');
    const {error}=await client.from('products').update({code_qr:p.codeQr,code_barres:p.codeBarres}).eq('id',p.id);if(error)throw error;
    if(typeof save==='function')save();
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','QRCode');
    await loadScript('https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js','JsBarcode');
    const wrap=document.createElement('div');wrap.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:center;margin-top:12px';
    const qr=document.createElement('div'),bar=document.createElement('div');qr.id='v82QrCanvas';bar.id='v82BarCanvas';wrap.append(qr,bar);$('v82Codes').appendChild(wrap);
    new QRCode(qr,{text:p.codeQr,width:180,height:180,correctLevel:QRCode.CorrectLevel.M});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');bar.appendChild(svg);JsBarcode(svg,p.codeBarres,{format:'CODE128',width:2,height:70,displayValue:true});
    const dl=document.createElement('div');dl.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:12px';
    const qbtn=document.createElement('button');qbtn.className='btn light';qbtn.textContent='TÉLÉCHARGER QR PNG';qbtn.onclick=()=>{const c=qr.querySelector('canvas')||qr.querySelector('img');if(!c)return;const a=document.createElement('a');a.href=c.tagName==='CANVAS'?c.toDataURL('image/png'):c.src;a.download='GSMO-QR-'+p.codeQr+'.png';a.click();};
    const bbtn=document.createElement('button');bbtn.className='btn light';bbtn.textContent='TÉLÉCHARGER CODE-BARRES SVG';bbtn.onclick=()=>{const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='GSMO-BARCODE-'+p.codeBarres+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
    dl.append(qbtn,bbtn);$('v82Codes').appendChild(dl);status.textContent='Codes sauvegardés dans la fiche du produit. Téléchargez les fichiers pour impression.';displayCodes();
   }catch(e){status.textContent='Impossible de générer les images : '+(e.message||e);}
   function displayCodes(){const p=products[Number($('v82Product').value)];if(p)$('v82Codes').querySelector('p:nth-child(2)').textContent='Code QR : '+p.codeQr;}
  }
 }
 async function archives(host){
  if(!patron()){host.innerHTML='<p>Accès réservé au Patron.</p>';return;}
  host.innerHTML='<h3>Archives des rapports et opérations</h3><p class="muted">L’archivage conserve une copie datée dans un espace séparé. Il ne supprime jamais les ventes, les mouvements de stock ou les rapports originaux, afin de protéger les calculs de caisse et l’historique.</p><div id="v82ArchiveSources">Chargement des rapports et opérations récents…</div><h4>Éléments archivés</h4><div id="v82ArchiveList">Chargement…</div>';
  const client=sb();if(!client){$('v82ArchiveSources').textContent='Supabase indisponible.';return;}
  async function refresh(){
   const [rr,sr,mr,ar]=await Promise.all([
    client.from('vendor_reports').select('id,vendeur_id,contenu,created_at').order('created_at',{ascending:false}).limit(30),
    client.from('sales').select('id,vendeur_id,montant_total,devise,created_at').order('created_at',{ascending:false}).limit(30),
    client.from('stock_movements').select('id,movement_type,quantity,reason,created_at').order('created_at',{ascending:false}).limit(30),
    client.from('gsmo_archives').select('id,entity_type,record_id,created_at').order('created_at',{ascending:false}).limit(100)
   ]);
   const missing=[rr,sr,mr].find(x=>x.error);if(missing)throw missing.error;
   const hostList=$('v82ArchiveSources');
   const section=(title,type,rows,summary)=>'<h4>'+title+'</h4>'+(rows||[]).map(x=>'<article style="border:1px solid #d8e1ec;border-radius:10px;padding:9px;margin:7px 0"><b>'+esc(summary(x))+'</b><div class="muted">'+new Date(x.created_at).toLocaleString('fr-FR')+'</div><button type="button" class="btn light" data-v82archive="'+type+'" data-id="'+x.id+'">ARCHIVER UNE COPIE</button></article>').join('')||'<p>Aucun élément récent.</p>';
   hostList.innerHTML=section('Rapports journaliers','vendor_report',rr.data,x=>(x.contenu||'Rapport').slice(0,100))+section('Ventes','sale',sr.data,x=>'Vente '+fmt(x.montant_total)+' '+(x.devise||'CDF'))+section('Mouvements de stock','stock_movement',mr.data,x=>(x.movement_type||'Mouvement')+' · '+fmt(x.quantity)+' · '+(x.reason||''));
   if(ar.error){$('v82ArchiveList').textContent='Table d’archives non activée : exécutez supabase-v82-archives.sql sur un environnement de test avant activation.';}
   else $('v82ArchiveList').innerHTML=(ar.data||[]).map(x=>'<p>'+esc(x.entity_type)+' · '+esc(x.record_id)+' · '+new Date(x.created_at).toLocaleString('fr-FR')+'</p>').join('')||'Aucune archive.';
   hostList.querySelectorAll('[data-v82archive]').forEach(b=>b.onclick=async()=>{
    if(!confirm('Archiver une copie de cet élément ? L’original restera conservé.'))return;
    b.disabled=true;try{const result=await client.rpc('gsmo_archive_record_v82',{p_entity_type:b.dataset.v82archive,p_record_id:b.dataset.id});if(result.error)throw result.error;await refresh();}catch(e){alert('Archivage non effectué : '+(e.message||e));b.disabled=false;}
   });
  }
  try{await refresh();}catch(e){$('v82ArchiveSources').textContent='Archivage indisponible : '+(e.message||e)+'. Vérifiez le SQL V82 et les droits Patron.';}
 }
 const oldShow=window.show;
 if(typeof oldShow==='function')window.show=function(s){if(s==='v82stats'){analytics($('view'));return;}if(s==='v82codes'){codes($('view'));return;}if(s==='v82archives'){archives($('view'));return;}return oldShow.apply(this,arguments);};
 const oldBuild2=window.buildNav;
 if(typeof oldBuild2==='function')window.buildNav=function(){oldBuild2.apply(this,arguments);if(!patron())return;const nav=$('nav');[['v82stats','Statistiques produits'],['v82codes','Codes QR / barres'],['v82archives','Archives']].forEach(([id,label])=>{if(nav.querySelector('[data-sec="'+id+'"]'))return;const b=document.createElement('button');b.type='button';b.dataset.sec=id;b.textContent=label;b.onclick=()=>window.show(id);nav.appendChild(b);});sortNav();};


 async function financialDashboard(host){
  if(!patron()){host.innerHTML='<p>Accès réservé au Patron.</p>';return;}
  host.innerHTML='<h3>Bilan financier de l’entreprise</h3><p class="muted">Calcul automatique à partir des écritures et fiches enregistrées dans GSMO/BUS. Les postes non enregistrés ne sont pas estimés.</p><div id="v82Balance" class="notice">Chargement du bilan…</div><h3>États commerciaux</h3><label>Période</label><select id="v82FinPeriod"><option value="day">Aujourd’hui</option><option value="week">7 derniers jours</option><option value="month" selected>Mois en cours</option><option value="year">Année en cours</option></select><div id="v82FinStats" class="notice">Chargement…</div><h3>Journal commercial et financier</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn light" id="v82JournalReload" type="button">ACTUALISER</button><button class="btn light" id="v82JournalPrint" type="button">IMPRIMER / PDF</button></div><div id="v82Journal" class="notice">Chargement du journal…</div>';
  const client=sb();if(!client){$('v82Balance').textContent='Connexion Supabase indisponible.';return;}
  $('v82FinPeriod').onchange=loadPeriod;$('v82JournalReload').onclick=loadPeriod;$('v82JournalPrint').onclick=()=>window.print();
  const safe=async(q)=>{try{const r=await q;if(r.error)throw r.error;return {data:r.data||[],ok:true};}catch(e){return {data:[],ok:false,error:e.message||String(e)};}};
  const money=(v,c)=>fmt(v)+' '+c;
  async function loadBalance(){
   const [cr,pr,lr]=await Promise.all([
    safe(client.from('caisses').select('nom_caisse,devise,solde_initial,solde_actuel,statut').eq('statut','active')),
    safe(client.from('products').select('id,nom,prix_achat,quantite')),
    safe(client.from('loans').select('id,montant,devise,statut'))
   ]);
   if(!cr.ok||!pr.ok){$('v82Balance').textContent='Bilan incomplet : impossible de lire les caisses ou le stock. '+[cr.error,pr.error].filter(Boolean).join(' · ');return;}
   const cash={CDF:0,USD:0};cr.data.forEach(x=>{const c=String(x.devise||'CDF').toUpperCase();if(cash[c]!==undefined)cash[c]+=num(x.solde_actuel);});
   const stock=pr.data.reduce((s,p)=>s+num(p.prix_achat)*num(p.quantite),0);
   const receivable={CDF:0,USD:0};let loansKnown=lr.ok;
   if(lr.ok)lr.data.filter(x=>!/(rembours|annul|rejete|refuse|clotur)/i.test(String(x.statut||''))).forEach(x=>{const c=String(x.devise||'CDF').toUpperCase();if(receivable[c]!==undefined)receivable[c]+=num(x.montant);});
   const html='<div class="stats"><div class="stat"><small>Trésorerie en caisse CDF</small><strong>'+money(cash.CDF,'CDF')+'</strong></div><div class="stat"><small>Trésorerie en caisse USD</small><strong>'+money(cash.USD,'USD')+'</strong></div><div class="stat"><small>Stock au prix d’achat*</small><strong>'+fmt(stock)+'</strong></div><div class="stat"><small>Créances / prêts clients enregistrés</small><strong>'+(loansKnown?money(receivable.CDF,'CDF')+' · '+money(receivable.USD,'USD'):'Non accessibles')+'</strong></div></div>'+
    '<h4>Actifs identifiables</h4><ul><li>Disponibilités : '+money(cash.CDF,'CDF')+' et '+money(cash.USD,'USD')+'.</li><li>Stock : '+fmt(stock)+' (prix d’achat × quantités ; devise non enregistrée dans la fiche produit).</li><li>Créances clients : '+(loansKnown?money(receivable.CDF,'CDF')+' et '+money(receivable.USD,'USD'):'non vérifiables')+'.</li></ul>'+
    '<h4>Passifs et obligations</h4><p>Les dettes fournisseurs, emprunts de l’entreprise et salaires restant dus ne sont pas actuellement établis par un registre comptable complet dans les données vérifiées. Ils ne sont donc pas chiffrés ici.</p>'+
    '<p><b>Situation nette officielle : non calculable à ce stade.</b> Un total d’actifs ne suffit pas à produire un bilan fiable tant que tous les passifs ne sont pas enregistrés.</p>'+
    '<p class="muted">*Valorisation indicative du stock. Les créances affichées reprennent les montants de la table « prêts » sans déduction des remboursements, car le statut et le rapprochement des paiements doivent être vérifiés avant de les présenter comme solde certain.</p>';
   $('v82Balance').innerHTML=html;
  }
  function range(period){
   const n=new Date(),s=new Date(n);if(period==='day')s.setHours(0,0,0,0);else if(period==='week'){s.setDate(s.getDate()-6);s.setHours(0,0,0,0);}else if(period==='month'){s.setDate(1);s.setHours(0,0,0,0);}else{s.setMonth(0,1);s.setHours(0,0,0,0);}
   return {from:s.toISOString(),to:new Date(n.getTime()+1000).toISOString()};
  }
  async function loadPeriod(){
   const rg=range($('v82FinPeriod').value),stats=$('v82FinStats'),journal=$('v82Journal');stats.textContent='Calcul des états…';journal.textContent='Lecture du journal…';
   const [sr,ir,er,mr]=await Promise.all([
    safe(client.from('sales').select('id,montant_total,devise,created_at,vendeur_id,numero_facture').gte('created_at',rg.from).lte('created_at',rg.to).order('created_at',{ascending:false})),
    safe(client.from('gsmo_caisse_mouvements_v53').select('type_operation,montant,devise,montant_signe,motif,statut,created_at').gte('created_at',rg.from).lte('created_at',rg.to).order('created_at',{ascending:false})),
    safe(client.from('expenses').select('montant,devise,categorie,description,created_at').gte('created_at',rg.from).lte('created_at',rg.to).order('created_at',{ascending:false})),
    safe(client.from('stock_movements').select('movement_type,quantity,reason,created_at').gte('created_at',rg.from).lte('created_at',rg.to).order('created_at',{ascending:false}))
   ]);
   if(!sr.ok){stats.textContent='États commerciaux indisponibles : '+sr.error;return;}
   const sum=(a,k,c)=>a.filter(x=>String(x.devise||'CDF').toUpperCase()===c).reduce((s,x)=>s+num(x[k]),0);
   const cdf=sum(sr.data,'montant_total','CDF'),usd=sum(sr.data,'montant_total','USD');
   const expCdf=sum(er.data,'montant','CDF'),expUsd=sum(er.data,'montant','USD');
   const cdfSalesIds=sr.data.filter(x=>String(x.devise||'CDF').toUpperCase()==='CDF').map(x=>x.id);let saleItems=[],itemsOk=true,itemsError='';
   for(let i=0;i<cdfSalesIds.length;i+=150){const batch=await safe(client.from('sale_items').select('quantity,total,unit_price,prix_achat_unitaire,sale_id').in('sale_id',cdfSalesIds.slice(i,i+150)));if(!batch.ok){itemsOk=false;itemsError=batch.error;break;}saleItems.push(...batch.data);}
   const costRows=saleItems.filter(x=>x.prix_achat_unitaire!==null&&x.prix_achat_unitaire!==undefined&&num(x.prix_achat_unitaire)>0);
   const missingCost=saleItems.length-costRows.length;
   const cogs=costRows.reduce((s,x)=>s+num(x.prix_achat_unitaire)*num(x.quantity),0);
   const margin=cdf-cogs,marginText=!itemsOk||(!saleItems.length&&cdf>0)?'Non calculable':money(margin,'CDF')+(missingCost?' (partiel)':'');
   const lossMoves=mr.data.filter(x=>/perte|casse|brise|avari|damage|loss/i.test(String(x.movement_type||'')+' '+String(x.reason||'')));
   stats.innerHTML='<div class="stats"><div class="stat"><small>Nombre de ventes</small><strong>'+sr.data.length+'</strong></div><div class="stat"><small>Chiffre d’affaires CDF</small><strong>'+money(cdf,'CDF')+'</strong></div><div class="stat"><small>Chiffre d’affaires USD</small><strong>'+money(usd,'USD')+'</strong></div><div class="stat"><small>Dépenses enregistrées CDF</small><strong>'+money(expCdf,'CDF')+'</strong></div><div class="stat"><small>Dépenses enregistrées USD</small><strong>'+money(expUsd,'USD')+'</strong></div><div class="stat"><small>Marge brute CDF (coûts historiques)</small><strong>'+marginText+'</strong></div><div class="stat"><small>Pertes / casses</small><strong>'+lossMoves.length+' mouvements</strong></div></div>'+
   '<p class="muted">La marge brute CDF est indicative : seuls les articles de vente dont le prix d’achat unitaire historique est renseigné sont pris en compte. Les ventes USD restent séparées. Si des coûts historiques manquent, la marge affichée est partielle ; si les articles de vente ne sont pas disponibles, elle est indiquée comme non calculable. Les dépenses ne sont pas soustraites de la marge brute.</p>'+
   '<p><b>Contrôle des sources :</b> journal de caisse '+(ir.ok?'disponible':'indisponible')+' ; dépenses '+(er.ok?'disponibles':'indisponibles')+' ; mouvements de stock '+(mr.ok?'disponibles':'indisponibles')+' ; détails des ventes '+(itemsOk?'disponibles':'incomplets')+'.</p><p class="muted">Coûts d’achat historiques manquants : '+missingCost+' ligne(s). '+(itemsError?esc(itemsError):'')+'</p>';
   const entries=[];
   sr.data.forEach(x=>entries.push({date:x.created_at,type:'Vente',label:'Vente '+(x.numero_facture||x.id),amount:num(x.montant_total),currency:String(x.devise||'CDF').toUpperCase(),detail:'Vendeur : '+(x.vendeur_id||'non précisé')}));
   if(ir.ok)ir.data.filter(x=>x.statut==='active').forEach(x=>entries.push({date:x.created_at,type:'Caisse · '+x.type_operation,label:x.motif||x.type_operation,amount:num(x.montant_signe),currency:String(x.devise||'CDF').toUpperCase(),detail:'Mouvement de trésorerie validé'}));
   if(er.ok)er.data.forEach(x=>entries.push({date:x.created_at,type:'Dépense',label:(x.categorie||'Dépense')+' · '+(x.description||''),amount:-num(x.montant),currency:String(x.devise||'CDF').toUpperCase(),detail:'Dépense enregistrée'}));
   if(mr.ok)mr.data.forEach(x=>entries.push({date:x.created_at,type:'Stock · '+(x.movement_type||'mouvement'),label:x.reason||'Mouvement de stock',amount:num(x.quantity),currency:'unités',detail:'Quantité : '+fmt(x.quantity)}));
   entries.sort((a,b)=>new Date(b.date)-new Date(a.date));
   journal.innerHTML=entries.length?'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Date</th><th>Opération</th><th>Détail</th><th>Montant / quantité</th></tr></thead><tbody>'+entries.map(x=>'<tr><td>'+new Date(x.date).toLocaleString('fr-FR')+'</td><td>'+esc(x.type)+'</td><td>'+esc(x.label)+'<div class="muted">'+esc(x.detail)+'</div></td><td style="text-align:right;white-space:nowrap">'+fmt(x.amount)+' '+esc(x.currency)+'</td></tr>').join('')+'</tbody></table></div>':'Aucune opération enregistrée sur cette période.';
  }
  try{await loadBalance();await loadPeriod();}catch(e){$('v82Balance').textContent='Erreur de lecture du bilan : '+(e.message||e);}
 }

 const oldShowFinance=window.show;if(typeof oldShowFinance==='function')window.show=function(s){if(s==='v82finance'){financialDashboard($('view'));return;}return oldShowFinance.apply(this,arguments);};
 const oldBuildFinance=window.buildNav;if(typeof oldBuildFinance==='function')window.buildNav=function(){oldBuildFinance.apply(this,arguments);if(!patron())return;const nav=$('nav');if(!nav.querySelector('[data-sec="v82finance"]')){const b=document.createElement('button');b.type='button';b.dataset.sec='v82finance';b.textContent='Bilan et journal financier';b.onclick=()=>window.show('v82finance');nav.appendChild(b);}sortNav();};
 window.GSMOV82={sortProducts,analytics,codes,archives,financialDashboard};
})();
