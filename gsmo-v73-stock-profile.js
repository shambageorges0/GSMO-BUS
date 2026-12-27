/* GSMO V73 : capital stock, graphiques, alertes, photo profil */
(function(){
'use strict';
const $=id=>document.getElementById(id), sb=()=>window.GSMOSupabase, u=()=>window.GSMOCurrentUser;
const n=x=>Number.isFinite(Number(x))?Number(x):0, f=x=>n(x).toLocaleString('fr-FR',{maximumFractionDigits:2});
const list=()=>typeof products!=='undefined'&&Array.isArray(products)?products:[], patron=()=>u()&&u().role==='patron';
const rate=()=>Math.max(1,n(typeof settings!=='undefined'?settings.rate:2300)||2300);
const total=()=>list().reduce((s,p)=>s+Math.max(0,n(p.qty))*Math.max(0,n(p.buy)),0);
const low=()=>list().filter(p=>n(p.qty)<=0||(n(p.stock_minimum)>0&&n(p.qty)<=n(p.stock_minimum)));
const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=()=>'gsmobus_profile_photo_'+(u()?.uid||'none');
function alertsHtml(a){
 if(!a.length)return '<p class="success">Aucune alerte de stock.</p>';
 return a.map(p=>'<div class="notice" style="border-left-color:'+(n(p.qty)<=0?'#b42318':'#e69a19')+'"><b>'+(n(p.qty)<=0?'RUPTURE':'STOCK BAS')+' — '+esc(p.name||'Produit')+'</b><br>Disponible : '+f(p.qty)+(n(p.stock_minimum)>0?' · Seuil : '+f(p.stock_minimum):'')+'</div>').join('');
}
function draw(canvas,arr,k){
 if(!canvas)return;const d=window.devicePixelRatio||1,w=Math.max(280,canvas.clientWidth||320),h=210;canvas.width=w*d;canvas.height=h*d;
 const c=canvas.getContext('2d');c.scale(d,d);const max=Math.max(1,...arr.map(p=>n(p[k]))),bw=Math.max(8,(w-25)/Math.max(1,arr.length)-7);
 arr.forEach((p,i)=>{const bh=155*n(p[k])/max,x=12+i*(bw+7),y=165-bh;c.fillStyle=k==='capital'?'#075eaa':'#22b8df';c.fillRect(x,y,bw,bh);c.fillStyle='#17263b';c.font='10px Arial';c.fillText(f(p[k]),x,Math.max(10,y-3));c.save();c.translate(x+bw/2,202);c.rotate(-.6);c.textAlign='right';c.fillText(String(p.name||'Produit').slice(0,16),0,0);c.restore();});
}
async function refresh(){
 if(!sb()||!patron())return;const ids=list().map(p=>p.id).filter(Boolean);if(!ids.length)return;
 try{const r=await sb().from('products').select('id,stock_minimum').in('id',ids);if(r.error)throw r.error;const m=new Map((r.data||[]).map(x=>[String(x.id),n(x.stock_minimum)]));list().forEach(p=>{if(m.has(String(p.id)))p.stock_minimum=m.get(String(p.id));});}
 catch(e){console.warn('Seuil stock',e.message||e);}
}
function analytics(el){
 if(!patron()){el.innerHTML='<h3>Accès réservé au Patron</h3>';return;}
 const p=list(),a=low(),q=p.reduce((s,x)=>s+Math.max(0,n(x.qty)),0),cap=total();
 const qtop=[...p].sort((x,y)=>n(y.qty)-n(x.qty)).slice(0,8),ctop=p.map(x=>Object.assign({},x,{capital:n(x.qty)*n(x.buy)})).sort((x,y)=>y.capital-x.capital).slice(0,8);
 let html='<h3>Capital total du stock</h3><div class="stats">';
 html+='<div class="stat"><small>Capital — CDF</small><strong>'+f(cap)+' CDF</strong></div><div class="stat"><small>Équivalent — USD</small><strong>'+f(cap/rate())+' USD</strong></div><div class="stat"><small>Quantité disponible</small><strong>'+f(q)+'</strong></div><div class="stat"><small>Alertes</small><strong>'+a.length+'</strong></div></div>';
 html+='<p class="muted">Capital = quantité disponible × prix d’achat unitaire. Conversion avec le taux de change paramétré dans GSMO/BUS.</p><h3>Graphique des quantités disponibles</h3><canvas id="g73q" style="width:100%;height:210px"></canvas><h3>Graphique du capital par produit (CDF)</h3><canvas id="g73c" style="width:100%;height:210px"></canvas><h3>Alertes de stock</h3>'+alertsHtml(a);
 html+='<h3>Seuil d’alerte par produit</h3><p class="muted">Le Patron fixe le seuil. Une quantité nulle déclenche toujours une alerte.</p><div class="tablewrap"><table><thead><tr><th>Produit</th><th>Qté</th><th>Seuil</th><th></th></tr></thead><tbody>';
 html+=p.map((x,i)=>'<tr><td>'+esc(x.name)+'</td><td>'+f(x.qty)+'</td><td><input id="g73m'+i+'" type="number" min="0" value="'+n(x.stock_minimum)+'" style="width:80px"></td><td><button class="btn light" data-g73save="'+i+'">Enregistrer</button></td></tr>').join('')||'<tr><td colspan="4">Aucun produit.</td></tr>';
 el.innerHTML=html+'</tbody></table></div><div id="g73msg" class="muted"></div>';
 draw($('g73q'),qtop,'qty');draw($('g73c'),ctop,'capital');
 el.querySelectorAll('[data-g73save]').forEach(b=>b.onclick=async()=>{const x=list()[Number(b.dataset.g73save)],v=Math.max(0,n($('g73m'+b.dataset.g73save).value));if(!x)return;x.stock_minimum=v;if(typeof save==='function')save();try{if(sb()&&x.id){const r=await sb().from('products').update({stock_minimum:v}).eq('id',x.id);if(r.error)throw r.error;}$('g73msg').textContent='Seuil enregistré.';}catch(e){$('g73msg').textContent='Erreur de synchronisation : '+e.message;}analytics(el);});
}
async function profile(el){
 const me=u();if(!me){el.textContent='Connexion requise.';return;}
 let photo=localStorage.getItem(key())||'',client=sb();
 if(client&&!me.offline){try{const r=await client.from('profiles').select('photo_url').eq('id',me.uid).maybeSingle();if(r.data?.photo_url){photo=r.data.photo_url;localStorage.setItem(key(),photo);}if(r.data?.nom)me.name=r.data.nom;}catch(_){}}
 el.innerHTML='<h3>Mon profil</h3><div style="display:flex;align-items:center;gap:14px"><img id="g73preview" src="'+(photo?esc(photo):'')+'" style="width:100px;height:100px;object-fit:cover;border-radius:50%;border:3px solid #22b8df;'+(photo?'':'display:none')+'"><div><b>'+esc(me.name||me.email||'Utilisateur')+'</b><p class="muted">'+esc(me.email||'')+' · '+esc(me.role)+'</p></div></div><label>Photo de profil (JPG, PNG ou WebP, 5 Mo max.)</label><input id="g73file" type="file" accept="image/jpeg,image/png,image/webp"><button id="g73upload" class="btn full">ENREGISTRER MA PHOTO</button><div id="g73photomsg" class="notice"></div>';
 $('g73file').onchange=()=>{const file=$('g73file').files?.[0];if(!file)return;if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>5242880){$('g73photomsg').textContent='Format ou taille non autorisé.';return;}const im=$('g73preview');im.src=URL.createObjectURL(file);im.style.display='block';};
 $('g73upload').onclick=async()=>{const file=$('g73file').files?.[0],msg=$('g73photomsg');if(!file){msg.textContent='Choisissez une photo.';return;}try{const im=await createImageBitmap(file),scale=Math.min(1,640/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!navigator.onLine||!client){localStorage.setItem(key(),c.toDataURL('image/jpeg',.82));msg.textContent='Photo conservée localement ; elle sera synchronisée au retour d’Internet.';return;}const path=me.uid+'/profile.jpg',up=await client.storage.from('gsmo-avatars').upload(path,blob,{upsert:true,contentType:'image/jpeg'});if(up.error)throw up.error;const pub=client.storage.from('gsmo-avatars').getPublicUrl(path),photoUrl=pub.data.publicUrl+'?v='+Date.now(),r=await client.from('profiles').update({photo_url:photoUrl}).eq('id',me.uid);if(r.error)throw r.error;localStorage.setItem(key(),photoUrl);$('g73preview').src=photoUrl;window.dispatchEvent(new CustomEvent('gsmo:profile-photo-updated',{detail:{url:photoUrl}}));msg.textContent='Photo synchronisée avec Supabase.';}catch(e){msg.textContent='Erreur : '+(e.message||e);}};
}
const oldShow=window.show;
if(typeof oldShow==='function')window.show=function(s){
 if(s==='g73analytics'){refresh().finally(()=>analytics($('view')));return;}
 if(s==='g73profile'){profile($('view'));return;}
 const r=oldShow.apply(this,arguments);
 if(s==='dashboard'&&patron()){const v=$('view');if(v&&!$('g73dash')){const a=low(),cap=total(),d=document.createElement('div');d.id='g73dash';d.innerHTML='<h3>Capital et alertes du stock</h3><div class="stats"><div class="stat"><small>Capital CDF</small><strong>'+f(cap)+'</strong></div><div class="stat"><small>Équivalent USD</small><strong>'+f(cap/rate())+'</strong></div><div class="stat"><small>Alertes stock</small><strong>'+a.length+'</strong></div></div>'+alertsHtml(a)+'<button class="btn light full" id="g73go">VOIR LES GRAPHIQUES</button>';v.appendChild(d);$('g73go').onclick=()=>window.show('g73analytics');}}
 return r;
};
const oldNav=window.buildNav;
if(typeof oldNav==='function')window.buildNav=function(){oldNav.apply(this,arguments);const nav=$('nav');if(!nav)return;const items=patron()?[['g73analytics','Capital & graphiques']]:[];items.push(['g73profile','Mon profil']);items.forEach(([id,label])=>{if(nav.querySelector('[data-sec="'+id+'"]'))return;const b=document.createElement('button');b.type='button';b.dataset.sec=id;b.textContent=label;b.onclick=()=>window.show(id);nav.appendChild(b);});};
const oldSync=window.gsmoSyncSupabaseProducts;
if(typeof oldSync==='function')window.gsmoSyncSupabaseProducts=async function(){await oldSync.apply(this,arguments);if(!sb()||!patron())return;for(const p of list())if(p.id&&/^[0-9a-f-]{36}$/i.test(String(p.id))){const r=await sb().from('products').update({stock_minimum:Math.max(0,n(p.stock_minimum))}).eq('id',p.id);if(r.error)console.warn('Seuil non synchronisé',r.error.message);}};
const oldLoad=window.gsmoLoadSupabaseProducts;
if(typeof oldLoad==='function')window.gsmoLoadSupabaseProducts=async function(){await oldLoad.apply(this,arguments);await refresh();};
window.addEventListener('online',()=>setTimeout(async()=>{if(patron()){await refresh();if(typeof window.gsmoSyncSupabaseProducts==='function')await window.gsmoSyncSupabaseProducts();}},1800));
async function syncLocalPhoto(){const me=u(),data=localStorage.getItem(key());if(!me||!data||!data.startsWith('data:image/')||!sb()||!navigator.onLine)return;try{const session=await sb().auth.getSession();if(!session.data?.session)return;const blob=await (await fetch(data)).blob(),path=me.uid+'/profile.jpg',up=await sb().storage.from('gsmo-avatars').upload(path,blob,{upsert:true,contentType:'image/jpeg'});if(up.error)throw up.error;const pub=sb().storage.from('gsmo-avatars').getPublicUrl(path),r=await sb().from('profiles').update({photo_url:pub.data.publicUrl}).eq('id',me.uid);if(r.error)throw r.error;localStorage.setItem(key(),pub.data.publicUrl);}catch(e){console.warn('Synchronisation de la photo en attente',e.message||e);}}window.addEventListener('online',()=>setTimeout(syncLocalPhoto,2500));window.addEventListener('gsmo:session',()=>setTimeout(syncLocalPhoto,1200));
window.GSMOStockProfileV73={totalCapital:total,alerts:low};
})();