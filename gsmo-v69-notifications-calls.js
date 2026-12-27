/* GSMO/BUS V69 — notifications temps réel et appels WebRTC */
(function(){
 'use strict';
 const sb=()=>window.GSMOSupabase||null;
 const me=()=>window.GSMOCurrentUser||null;
 const $=id=>document.getElementById(id);
 let channel=null, callChannel=null, pc=null, localStream=null, activeCall=null, ringing=false;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const uid=()=>String(me()?.uid||'');
 const role=()=>String(me()?.role||'').toLowerCase();
 const isPrivileged=()=>['patron','vendeur','associe','client'].includes(role());
 function beep(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const a=new C(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=880;g.gain.value=.06;o.start();o.stop(a.currentTime+.18);o.onended=()=>a.close();}catch(_){}}
 function vibrate(){try{navigator.vibrate?.([180,80,180]);}catch(_){}}
 function notify(title,body,onClick){beep();vibrate();let box=$('gsmoV69Toast');if(!box){box=document.createElement('button');box.id='gsmoV69Toast';box.type='button';box.style.cssText='position:fixed;z-index:99999;top:12px;left:12px;right:12px;width:calc(100% - 24px);text-align:left;background:#102b50;color:white;border:2px solid #29c6e8;border-radius:12px;padding:13px;box-shadow:0 5px 24px #0005';document.body.appendChild(box);}box.innerHTML='<b>'+esc(title)+'</b><div style="margin-top:4px">'+esc(body)+'</div>';box.onclick=()=>{box.remove();onClick?.();};setTimeout(()=>box.isConnected&&box.remove(),9000);}
 async function loadNotifications(){
  const client=sb();if(!client||!uid())return;
  const {data,error}=await client.from('notifications').select('id,titre,contenu,lu,created_at,type,lien,actor_id').eq('user_id',uid()).order('created_at',{ascending:false}).limit(30);
  if(error){console.warn('GSMO notifications:',error.message);return;}
  renderNotifications(data||[]);
 }
 function renderNotifications(rows){
  const panel=$('gsmoV69NotificationList');if(!panel)return;
  const unread=rows.filter(x=>!x.lu).length;
  const badge=$('gsmoV69Unread');if(badge){badge.textContent=unread>99?'99+':String(unread);badge.style.display=unread?'inline-flex':'none';}
  panel.innerHTML=rows.length?rows.map(n=>'<button type="button" data-notif="'+esc(n.id)+'" data-link="'+esc(n.lien||'')+'" style="display:block;width:100%;text-align:left;padding:10px;border:0;border-bottom:1px solid #ddd;background:'+(n.lu?'transparent':'#eaf7fc')+'"><b>'+esc(n.titre)+'</b><div>'+esc(n.contenu)+'</div><small>'+esc(new Date(n.created_at).toLocaleString('fr-FR'))+'</small></button>').join(''):'<p>Aucune notification.</p>';
  panel.querySelectorAll('[data-notif]').forEach(b=>b.onclick=async()=>{const id=b.dataset.notif;await sb().from('notifications').update({lu:true}).eq('id',id).eq('user_id',uid());const dest=b.dataset.link;if(dest&&['sales','attendance','orders','messaging','stock'].includes(dest))window.show?.(dest);loadNotifications();});
 }
 function mount(){
  if(!uid()||!isPrivileged()||$('gsmoV69Bell'))return;
  const nav=$('nav');if(!nav)return;
  const bell=document.createElement('button');bell.id='gsmoV69Bell';bell.type='button';bell.style.cssText='position:relative';bell.innerHTML='🔔 Alertes <span id="gsmoV69Unread" style="display:none;background:#d20b62;color:white;border-radius:20px;padding:1px 6px;font-size:11px"></span>';
  const panel=document.createElement('div');panel.id='gsmoV69NotificationList';panel.style.cssText='display:none;position:fixed;z-index:99998;top:65px;right:10px;width:min(390px,calc(100vw - 20px));max-height:65vh;overflow:auto;background:white;color:#18283a;border:1px solid #aaa;border-radius:12px;box-shadow:0 5px 25px #0004';
  bell.onclick=()=>{panel.style.display=panel.style.display==='none'?'block':'none';loadNotifications();};
  nav.appendChild(bell);document.body.appendChild(panel);
  const calls=document.createElement('button');calls.type='button';calls.textContent='📞 Appels';calls.dataset.sec='gsmoCallsV69';calls.onclick=()=>window.show?.('gsmoCallsV69');nav.appendChild(calls);
 }
 function subscribe(){
  const client=sb();if(!client||!uid())return;
  if(channel)client.removeChannel(channel);
  channel=client.channel('gsmo-v69-notifications-'+uid()).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'user_id=eq.'+uid()},p=>{
   const n=p.new||{};notify(n.titre||'Nouvelle notification',n.contenu||'Une opération vient d’être enregistrée.',()=>{if(n.lien)window.show?.(n.lien);});
   loadNotifications();
  }).subscribe();
  if(callChannel)client.removeChannel(callChannel);
  callChannel=client.channel('gsmo-v69-calls-'+uid()).on('postgres_changes',{event:'*',schema:'public',table:'gsmo_call_signals',filter:'to_user=eq.'+uid()},p=>handleSignal(p.new||p.old||{})).subscribe();
 }
 function callScreen(el){
  el.innerHTML='<h3>Appels GSMO/BUS</h3><p>Appels audio et vidéo entre comptes GSMO/BUS. Le destinataire doit être connecté à l’application pour répondre.</p><label>Identifiant Supabase du correspondant</label><input id="gsmoV69Peer" placeholder="UID du correspondant" style="width:100%;padding:12px"><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="gsmoV69Audio">📞 Appel audio</button><button class="btn" id="gsmoV69Video">🎥 Appel vidéo</button><button class="btn danger" id="gsmoV69Hang">Raccrocher</button></div><div id="gsmoV69CallStatus" class="notice">Aucun appel en cours.</div><video id="gsmoV69Remote" autoplay playsinline style="width:100%;max-height:260px;background:#111;border-radius:10px"></video><video id="gsmoV69Local" autoplay muted playsinline style="width:42%;max-height:120px;background:#333;border-radius:8px"></video><div id="gsmoV69Incoming"></div><p class="muted">Pour la fiabilité entre réseaux mobiles, un serveur TURN sera nécessaire. Les appels en arrière-plan et lorsque l’application est fermée ne sont pas encore activés.</p>';
  $('gsmoV69Audio').onclick=()=>startCall(false);$('gsmoV69Video').onclick=()=>startCall(true);$('gsmoV69Hang').onclick=()=>endCall();
  showIncoming();
 }
 async function startCall(video){
  const client=sb(),to=$('gsmoV69Peer')?.value.trim(),from=uid();if(!client||!from||!to||to===from){alert('Indiquez un UID valide du correspondant.');return;}
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Caméra/micro indisponible. Ouvrez l’application en HTTPS et autorisez les permissions.');
   localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:!!video});$('gsmoV69Local').srcObject=localStream;
   pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
   localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
   pc.ontrack=e=>{$('gsmoV69Remote').srcObject=e.streams[0];};
   pc.onicecandidate=e=>{if(e.candidate)sendSignal(to,'ice',{candidate:e.candidate.toJSON()});};
   const offer=await pc.createOffer();await pc.setLocalDescription(offer);
   activeCall={to,from,video,initiator:true};
   const {error}=await client.from('gsmo_call_signals').insert({from_user:from,to_user:to,kind:'offer',payload:{sdp:offer.sdp,video},call_id:crypto.randomUUID()});
   if(error)throw error;
   $('gsmoV69CallStatus').textContent='Appel envoyé. En attente de réponse…';
  }catch(e){$('gsmoV69CallStatus').textContent='Appel impossible : '+e.message;await cleanup();}
 }
 async function sendSignal(to,kind,payload){const c=sb();if(!c||!activeCall)return;const {error}=await c.from('gsmo_call_signals').insert({from_user:uid(),to_user:to,kind,payload,call_id:activeCall.call_id||null});if(error)console.warn('Signal appel',error.message);}
 async function handleSignal(row){
  if(!row||row.to_user!==uid())return;
  if(row.kind==='offer'){window.__gsmoV69Incoming=row;showIncoming();notify('Appel entrant', 'Un utilisateur GSMO/BUS vous appelle.',showIncoming);return;}
  if(row.kind==='answer'&&pc){try{await pc.setRemoteDescription({type:'answer',sdp:row.payload?.sdp});$('gsmoV69CallStatus').textContent='Appel connecté.';}catch(e){console.warn(e);}}
  if(row.kind==='ice'&&pc&&row.payload?.candidate){try{await pc.addIceCandidate(row.payload.candidate);}catch(e){console.warn(e);}}
  if(row.kind==='hangup'){await cleanup();const s=$('gsmoV69CallStatus');if(s)s.textContent='L’appel est terminé.';}
 }
 function showIncoming(){
  const row=window.__gsmoV69Incoming,box=$('gsmoV69Incoming');if(!box||!row)return;
  box.innerHTML='<div class="box"><b>Appel entrant de '+esc(row.from_user)+'</b><div style="display:flex;gap:8px;margin-top:8px"><button id="gsmoV69Accept" class="btn">ACCEPTER</button><button id="gsmoV69Reject" class="btn danger">REFUSER</button></div></div>';
  $('gsmoV69Accept').onclick=()=>acceptCall(row);$('gsmoV69Reject').onclick=async()=>{await sendSignal(row.from_user,'hangup',{});window.__gsmoV69Incoming=null;box.innerHTML='';};
 }
 async function acceptCall(row){
  try{
   const video=!!row.payload?.video;localStream=await navigator.mediaDevices.getUserMedia({audio:true,video});$('gsmoV69Local').srcObject=localStream;
   pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));pc.ontrack=e=>$('gsmoV69Remote').srcObject=e.streams[0];pc.onicecandidate=e=>{if(e.candidate)sendSignal(row.from_user,'ice',{candidate:e.candidate.toJSON()});};
   await pc.setRemoteDescription({type:'offer',sdp:row.payload.sdp});const answer=await pc.createAnswer();await pc.setLocalDescription(answer);activeCall={to:row.from_user,from:uid(),video,initiator:false};await sendSignal(row.from_user,'answer',{sdp:answer.sdp});$('gsmoV69CallStatus').textContent='Appel connecté.';window.__gsmoV69Incoming=null;$('gsmoV69Incoming').innerHTML='';
  }catch(e){$('gsmoV69CallStatus').textContent='Impossible de répondre : '+e.message;await cleanup();}
 }
 async function endCall(){if(activeCall)await sendSignal(activeCall.to,'hangup',{});await cleanup();const s=$('gsmoV69CallStatus');if(s)s.textContent='Appel terminé.';}
 async function cleanup(){try{pc?.close();}catch(_){}pc=null;localStream?.getTracks().forEach(t=>t.stop());localStream=null;activeCall=null;const l=$('gsmoV69Local'),r=$('gsmoV69Remote');if(l)l.srcObject=null;if(r)r.srcObject=null;}
 const oldShow=window.show;window.show=function(s){if(s==='gsmoCallsV69')return callScreen($('view'));if(typeof oldShow==='function')return oldShow.apply(this,arguments);};
 const oldBuild=window.buildNav;window.buildNav=function(){if(typeof oldBuild==='function')oldBuild.apply(this,arguments);mount();};
 function boot(){mount();subscribe();loadNotifications();}
 window.addEventListener('gsmo:session',()=>setTimeout(boot,700));window.addEventListener('focus',()=>{if(uid())loadNotifications();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,1200));else setTimeout(boot,1200);
 window.GSMOV69={refresh:loadNotifications,endCall};
})();