/* GSMO/BUS V72 — alertes persistantes appels entrants, manqués et refusés */
(function(){
 'use strict';
 const $=id=>document.getElementById(id), sb=()=>window.GSMOSupabase, me=()=>window.GSMOCurrentUser||{};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let notifChannel=null,callChannel=null,contacts=[],pc=null,stream=null,call=null,incoming=null,notifRows=[],callTimer=null;
 const uid=()=>String(me().uid||me().id||'');
 function sound(){try{let C=window.AudioContext||window.webkitAudioContext;if(!C)return;let c=new C(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=740;g.gain.value=.05;o.start();o.stop(c.currentTime+.25);o.onended=()=>c.close()}catch(e){}}
 function alertUser(title,body,click){sound();try{navigator.vibrate?.([250,100,250]);}catch(e){} if('Notification'in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(title,{body,icon:'/favicon.ico',tag:'gsmo-'+Date.now()}).onclick=()=>{window.focus();click?.()}}catch(e){}}let t=$('gsmoV70Toast');if(!t){t=document.createElement('button');t.id='gsmoV70Toast';t.style.cssText='position:fixed;z-index:100000;top:10px;left:10px;right:10px;width:calc(100% - 20px);background:#102b50;color:white;border:2px solid #20c6e8;border-radius:12px;padding:14px;text-align:left;box-shadow:0 5px 25px #0006';document.body.appendChild(t)}t.innerHTML='<b>'+esc(title)+'</b><div>'+esc(body)+'</div>';t.onclick=()=>{t.remove();click?.()};setTimeout(()=>t.isConnected&&t.remove(),10000)}
 async function requestPermission(){if(!('Notification'in window)){alert('Ce navigateur ne prend pas en charge les notifications.');return}const p=await Notification.requestPermission();alert(p==='granted'?'Notifications autorisées sur cet appareil.':'Autorisation de notification non accordée.')}
 function mount(){
  const nav=$('nav');if(!nav||!uid())return;
  let b=$('gsmoV70Bell');if(!b){b=document.createElement('button');b.id='gsmoV70Bell';b.type='button';b.style.cssText='position:relative';b.innerHTML='🔔 Alertes <span id="gsmoV70Count" style="display:none;background:#d10b62;color:white;border-radius:20px;padding:1px 6px"></span>';nav.appendChild(b);b.onclick=()=>togglePanel()}
  let cb=$('gsmoV70Calls');if(!cb){cb=document.createElement('button');cb.id='gsmoV70Calls';cb.type='button';cb.textContent='📞 Appels';nav.appendChild(cb);cb.onclick=()=>renderCalls()}
  if(!$('gsmoV70Panel')){let p=document.createElement('div');p.id='gsmoV70Panel';p.style.cssText='display:none;position:fixed;z-index:99999;top:65px;right:8px;width:min(420px,calc(100vw - 16px));max-height:75vh;overflow:auto;background:#fff;color:#172b42;border:1px solid #bbb;border-radius:12px;box-shadow:0 6px 28px #0005;padding:10px';document.body.appendChild(p)}
 }
 function togglePanel(){const p=$('gsmoV70Panel');if(!p)return;p.style.display=p.style.display==='none'?'block':'none';if(p.style.display==='block'){renderRows();loadRows();}}
 async function loadRows(){
  if(!sb()||!uid())return;
  let q=await sb().from('notifications').select('id,titre,contenu,lu,created_at,type,lien,actor_id').eq('user_id',uid()).order('created_at',{ascending:false}).limit(40);
  if(q.error){q=await sb().from('notifications').select('id,titre,contenu,lu,created_at').eq('user_id',uid()).order('created_at',{ascending:false}).limit(40)}
  if(q.error){const p=$('gsmoV70Panel');if(p)p.innerHTML='<b>Alertes</b><p style="color:#b00">Impossible de charger les alertes : '+esc(q.error.message)+'</p><p>Vérifiez que le SQL V70 a été exécuté et que les droits Supabase sont actifs.</p>';return}
  notifRows=q.data||[];renderRows();
 }
 function renderRows(){
  const p=$('gsmoV70Panel');if(!p)return;const n=notifRows.filter(x=>!x.lu).length,b=$('gsmoV70Count');if(b){b.textContent=n>99?'99+':n;b.style.display=n?'inline-block':'none'}
  p.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center"><b>Centre des alertes</b><button id="gsmoV70Allow" type="button">Activer son/notifications</button></div>'+ (notifRows.length?notifRows.map(x=>'<button type="button" data-v70id="'+esc(x.id)+'" data-v70link="'+esc(x.lien||'')+'" style="display:block;width:100%;padding:10px;text-align:left;border:0;border-bottom:1px solid #ddd;background:'+(x.lu?'white':'#e8f6fb')+'"><b>'+esc(x.titre)+'</b><div>'+esc(x.contenu)+'</div><small>'+esc(new Date(x.created_at).toLocaleString('fr-FR'))+'</small></button>').join(''):'<p>Aucune alerte reçue pour le moment.</p>')+'<button id="gsmoV70Refresh" type="button" style="margin-top:8px">Actualiser</button>';
  $('gsmoV70Allow').onclick=requestPermission;$('gsmoV70Refresh').onclick=loadRows;
  p.querySelectorAll('[data-v70id]').forEach(x=>x.onclick=async()=>{const row=notifRows.find(n=>String(n.id)===String(x.dataset.v70id));await sb().from('notifications').update({lu:true}).eq('id',x.dataset.v70id).eq('user_id',uid());p.style.display='none';if(row?.type==='message'&&row.actor_id&&window.GSMOMessagingV59?.openConversation){await window.GSMOMessagingV59.openConversation(row.actor_id);}else{const dest=x.dataset.v70link;if(dest)window.show?.(dest);}loadRows()});
 }
 async function subscribe(){
  if(!sb()||!uid())return;
  if(notifChannel)await sb().removeChannel(notifChannel);
  notifChannel=sb().channel('gsmo-v70-notif-'+uid()).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+uid()},p=>{const n=p.new||{};alertUser(n.titre||'Nouvelle alerte',n.contenu||'Une opération a été enregistrée.',()=>{if(n.lien)window.show?.(n.lien)});loadRows()}).subscribe();
  if(callChannel)await sb().removeChannel(callChannel);
  callChannel=sb().channel('gsmo-v70-call-'+uid()).on('postgres_changes',{event:'INSERT',schema:'public',table:'gsmo_call_signals',filter:'to_user=eq.'+uid()},p=>onSignal(p.new||{})).subscribe();
 }
 async function getContacts(){
  const {data,error}=await sb().rpc('gsmo_liste_contacts_messagerie_v57');if(error)throw Error('Liste des utilisateurs indisponible : '+error.message);
  contacts=Array.isArray(data)?data:(data?.contacts||[]);
  return contacts.filter(c=>String(c.id)!==uid());
 }
 function renderCalls(){
  const v=$('view');if(!v)return;
  v.innerHTML='<h3>Appels audio et vidéo</h3><p>Choisis le nom du correspondant. Son identifiant sera utilisé automatiquement.</p><label>Correspondants</label><div id="gsmoV74CallContacts" style="display:grid;gap:8px;margin:8px 0"></div><select id="gsmoV70Peer" style="display:none;width:100%;padding:12px"><option value="">Chargement des utilisateurs…</option></select><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><button id="gsmoV70Audio" type="button">📞 Appel audio</button><button id="gsmoV70Video" type="button">🎥 Appel vidéo</button><button id="gsmoV70Hang" type="button">Raccrocher</button></div><div id="gsmoV70Status" class="notice">Aucun appel en cours.</div><div id="gsmoV70Incoming"></div><video id="gsmoV70Remote" autoplay playsinline style="width:100%;max-height:260px;background:#111"></video><video id="gsmoV70Local" autoplay muted playsinline style="width:40%;max-height:120px;background:#333"></video><p class="muted">Les deux personnes doivent être connectées. Pour assurer la connexion entre réseaux mobiles, il faudra configurer un serveur TURN.</p>';
  $('gsmoV70Audio').onclick=()=>start(false);$('gsmoV70Video').onclick=()=>start(true);$('gsmoV70Hang').onclick=endCall;
  getContacts().then(async rows=>{if(window.GSMOIdentityV74)rows=await window.GSMOIdentityV74.enrichContacts(rows);$('gsmoV70Peer').innerHTML='<option value="">Sélectionner un utilisateur…</option>'+rows.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.nom||'Utilisateur')+' — '+esc(c.role||'')+'</option>').join('');const host=$('gsmoV74CallContacts');if(host&&window.GSMOIdentityV74)window.GSMOIdentityV74.renderContactCards(host,rows,c=>{$('gsmoV70Peer').value=c.id;host.querySelectorAll('[data-contact-id]').forEach(x=>x.style.borderColor=x.dataset.contactId===c.id?'#075eaa':'#d9e3ef');},'');}).catch(e=>{$('gsmoV70Peer').innerHTML='<option>'+esc(e.message)+'</option>'});
  if(incoming)incomingUI();
 }
 async function signal(to,kind,payload,callId){const {error}=await sb().from('gsmo_call_signals').insert({from_user:uid(),to_user:to,kind,payload,call_id:callId||call?.id||null});if(error)throw error}
 async function start(video){
  const to=$('gsmoV70Peer')?.value;if(!to){alert('Sélectionne d’abord un correspondant dans la liste.');return}
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video});$('gsmoV70Local').srcObject=stream;
   pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});stream.getTracks().forEach(t=>pc.addTrack(t,stream));pc.ontrack=e=>$('gsmoV70Remote').srcObject=e.streams[0];
   const id=crypto.randomUUID();call={id,to,video};pc.onicecandidate=e=>{if(e.candidate)signal(to,'ice',{candidate:e.candidate.toJSON()},id).catch(console.warn)};
   const offer=await pc.createOffer();await pc.setLocalDescription(offer);await signal(to,'offer',{sdp:offer.sdp,video},id);$('gsmoV70Status').textContent='Appel envoyé. En attente de réponse (30 secondes)…';if(callTimer)clearTimeout(callTimer);callTimer=setTimeout(async()=>{if(call&&call.id===id){try{await signal(to,'missed',{},id)}catch(e){console.warn('Enregistrement appel manqué',e)}await cleanup();$('gsmoV70Status').textContent='Aucune réponse : appel manqué enregistré.';loadRows();}},30000);
  }catch(e){$('gsmoV70Status').textContent='Erreur : '+e.message;await cleanup()}
 }
 async function onSignal(x){
  if(x.kind==='offer'){incoming=x;if($('gsmoV70Incoming'))incomingUI();else alertUser('Appel entrant','Ouvrez Appels pour répondre.',()=>{renderCalls();incomingUI()});return}
  if(!call||x.call_id!==call.id){if(x.kind==='missed'||x.kind==='rejected')loadRows();return;}
  try{if(x.kind==='answer'){if(callTimer){clearTimeout(callTimer);callTimer=null;}await pc.setRemoteDescription({type:'answer',sdp:x.payload.sdp});$('gsmoV70Status').textContent='Appel connecté.'}
   if(x.kind==='ice'&&pc)await pc.addIceCandidate(x.payload.candidate);
   if(x.kind==='hangup'||x.kind==='rejected'){if(callTimer){clearTimeout(callTimer);callTimer=null;}await cleanup();$('gsmoV70Status').textContent=x.kind==='rejected'?'Votre appel a été refusé.':'Appel terminé.'}
  }catch(e){console.warn('Signal appel V70',e)}
 }
 function incomingUI(){const h=$('gsmoV70Incoming');if(!h||!incoming)return;h.innerHTML='<div class="notice">Appel entrant de '+esc(incoming.from_user)+' <button id="gsmoV70Accept">Accepter</button> <button id="gsmoV70Reject">Refuser</button></div>';$('gsmoV70Accept').onclick=()=>accept();$('gsmoV70Reject').onclick=async()=>{await signal(incoming.from_user,'rejected',{},incoming.call_id);incoming=null;h.innerHTML=''}}
 async function accept(){
  const x=incoming;if(!x)return;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video:!!x.payload.video});$('gsmoV70Local').srcObject=stream;pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});stream.getTracks().forEach(t=>pc.addTrack(t,stream));pc.ontrack=e=>$('gsmoV70Remote').srcObject=e.streams[0];call={id:x.call_id,to:x.from_user};pc.onicecandidate=e=>{if(e.candidate)signal(x.from_user,'ice',{candidate:e.candidate.toJSON()},x.call_id).catch(console.warn)};await pc.setRemoteDescription({type:'offer',sdp:x.payload.sdp});const a=await pc.createAnswer();await pc.setLocalDescription(a);await signal(x.from_user,'answer',{sdp:a.sdp},x.call_id);incoming=null;$('gsmoV70Incoming').innerHTML='';$('gsmoV70Status').textContent='Appel connecté.'}catch(e){$('gsmoV70Status').textContent='Impossible de répondre : '+e.message;await cleanup()}
 }
 async function endCall(){if(call)try{await signal(call.to,'hangup',{},call.id)}catch(e){}await cleanup();if($('gsmoV70Status'))$('gsmoV70Status').textContent='Appel terminé.'}
 async function cleanup(){if(callTimer){clearTimeout(callTimer);callTimer=null;}try{pc?.close()}catch(e){}pc=null;stream?.getTracks().forEach(t=>t.stop());stream=null;call=null;const a=$('gsmoV70Local'),b=$('gsmoV70Remote');if(a)a.srcObject=null;if(b)b.srcObject=null}
 function boot(){if(!uid())return;mount();loadRows();subscribe()}
 window.addEventListener('gsmo:session',()=>setTimeout(boot,600));
 window.addEventListener('focus',()=>{if(uid())loadRows()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid())loadRows()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,900));else setTimeout(boot,900);
 window.GSMOV70={refresh:loadRows,openCalls:renderCalls};
})();