/* GSMO/BUS V76 — alertes d'ecoulement, invendus, pertes et casses */
(function(){
 'use strict';
 const $=id=>document.getElementById(id), sb=()=>window.GSMOSupabase;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=x=>Number(x||0), patron=()=>window.GSMOCurrentUser?.role==='patron';
 async function render(host){
  if(!patron()){host.innerHTML='<p class="error">Accès réservé au Patron.</p>';return;}
  host.innerHTML=`<section style="padding:14px;border:1px solid #dbe3ed;border-radius:14px">
   <h3>Surveillance de l'écoulement et des pertes</h3>
   <p class="muted">Réglez les seuils selon votre activité. Les alertes servent à décider quels produits réapprovisionner avec prudence.</p>
   <div class="row"><div><label>Jours maximum sans vente</label><input id="g76Days" type="number" min="1" max="3650" value="30"></div><div><label>Taux d'écoulement minimum (%)</label><input id="g76Flow" type="number" min="0" max="100" step=".1" value="10"></div><div><label>Taux de pertes/casses maximum (%)</label><input id="g76Loss" type="number" min="0" max="100" step=".1" value="5"></div></div>
   <button class="btn full" id="g76Save">ENREGISTRER LES SEUILS</button><p id="g76Msg" class="muted"></p>
   <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:18px"><h4>Produits à surveiller</h4><button class="btn light" id="g76Refresh">ACTUALISER</button></div>
   <div id="g76Summary" class="stats"></div><div id="g76List" style="display:grid;gap:9px;margin-top:12px">Chargement…</div>
  </section>`;
  const client=sb();if(!client){$('g76List').textContent='Supabase indisponible.';return;}
  let settings={days_without_sale:30,min_sell_through_pct:10,max_loss_pct:5},rows=[];
  async function load(){
   $('g76List').textContent='Analyse des ventes et des mouvements de stock…';
   try{
    const [sr,pr]=await Promise.all([client.from('gsmo_product_alert_settings').select('*').eq('id',true).maybeSingle(),client.from('gsmo_product_performance_v76').select('*').order('loss_pct',{ascending:false})]);
    if(sr.error)throw sr.error;if(pr.error)throw pr.error;
    if(sr.data)settings=sr.data;rows=pr.data||[];
    $('g76Days').value=settings.days_without_sale;$('g76Flow').value=settings.min_sell_through_pct;$('g76Loss').value=settings.max_loss_pct;
    const now=Date.now(),alerts=rows.map(p=>{
     const ref=p.last_sold_at?new Date(p.last_sold_at).getTime():new Date(p.activity_reference||0).getTime();
     const days=p.last_sold_at?Math.floor((now-ref)/86400000):Math.floor((now-ref)/86400000);
     const noSale=!p.last_sold_at&&p.sold_total===0?days>=n(settings.days_without_sale):days>=n(settings.days_without_sale);
     const slow=n(p.sell_through_pct)<n(settings.min_sell_through_pct);
     const loss=n(p.loss_pct)>n(settings.max_loss_pct)&&n(p.loss_qty)>0;
     return {...p,days,flags:[noSale?'Aucune vente depuis '+days+' jours':null,slow?'Écoulement faible : '+n(p.sell_through_pct)+' %':null,loss?'Pertes/casses élevées : '+n(p.loss_pct)+' % ('+n(p.loss_qty)+' unités)':null].filter(Boolean)};
    }).filter(p=>p.flags.length);
    $('g76Summary').innerHTML='<div class="stat"><small>Produits analysés</small><strong>'+rows.length+'</strong></div><div class="stat"><small>Produits à surveiller</small><strong>'+alerts.length+'</strong></div><div class="stat"><small>Alertes pertes/casses</small><strong>'+alerts.filter(x=>x.loss_qty>0&&x.loss_pct>n(settings.max_loss_pct)).length+'</strong></div>';
    $('g76List').innerHTML=alerts.map(p=>'<article style="padding:12px;border:1px solid #e2a0a0;border-radius:12px;background:#fff8f8"><b>'+esc(p.product_name)+'</b><div style="font-size:13px;margin:5px 0">Stock actuel : '+n(p.current_qty)+' · Ventes 30 j : '+n(p.sold_30d)+' · 60 j : '+n(p.sold_60d)+' · 90 j : '+n(p.sold_90d)+'</div>'+p.flags.map(f=>'<div style="color:#a12626;font-size:13px">⚠ '+esc(f)+'</div>').join('')+'<div style="font-size:12px;color:#64748b;margin-top:5px">Dernière vente : '+(p.last_sold_at?new Date(p.last_sold_at).toLocaleDateString('fr-FR'):'Aucune vente enregistrée')+' · Motifs enregistrés : '+esc(p.loss_reasons||'—')+'</div><b style="display:block;margin-top:7px;color:#9a3c20">Conseil : réexaminer le réapprovisionnement avant un nouvel achat.</b></article>').join('')||'<p class="success">Aucun produit ne dépasse actuellement les seuils définis.</p>';
   }catch(e){$('g76List').textContent='Analyse indisponible : '+e.message+'. Vérifiez que le SQL V76 a été exécuté dans Supabase.';}
  }
  $('g76Save').onclick=async()=>{const days=Math.floor(n($('g76Days').value)),flow=n($('g76Flow').value),loss=n($('g76Loss').value);if(days<1||days>3650||flow<0||flow>100||loss<0||loss>100){$('g76Msg').textContent='Valeurs invalides.';return;}const {error}=await client.from('gsmo_product_alert_settings').upsert({id:true,days_without_sale:days,min_sell_through_pct:flow,max_loss_pct:loss,updated_at:new Date().toISOString()},{onConflict:'id'});$('g76Msg').textContent=error?'Erreur : '+error.message:'Seuils enregistrés. Actualisation des alertes…';if(!error)await load();};
  $('g76Refresh').onclick=load;await load();
 }
 window.GSMOProductAlertsV76={render};
})();
