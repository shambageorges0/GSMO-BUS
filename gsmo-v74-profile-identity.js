/* GSMO/BUS V74 — identité visuelle partagée : avatar du profil partout */
(function(){
 'use strict';
 const $=id=>document.getElementById(id), sb=()=>window.GSMOSupabase, me=()=>window.GSMOCurrentUser||null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const cache=new Map();
 const localKey=id=>'gsmobus_profile_photo_'+id;
 function photoFor(c){return c?.photo_url||c?.avatar_url||localStorage.getItem(localKey(c?.id||c?.uid||''))||'';}
 function avatarHtml(c,size=42){const url=photoFor(c),name=esc(c?.nom||c?.name||c?.email||'Utilisateur');return '<span style="width:'+size+'px;height:'+size+'px;min-width:'+size+'px;border-radius:50%;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;background:#e5f2fc;color:#075eaa;font-weight:800;border:2px solid #22b8df">'+(url?'<img src="'+esc(url)+'" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">':name.slice(0,1).toUpperCase())+'</span>';}
 async function enrichContacts(rows){
  const list=Array.isArray(rows)?rows:[], ids=list.map(x=>String(x.id||x.uid||'')).filter(Boolean), missing=ids.filter(id=>!cache.has(id));
  if(missing.length&&sb()){try{const {data,error}=await sb().from('profiles').select('id,photo_url').in('id',missing);if(error)throw error;(data||[]).forEach(x=>cache.set(String(x.id),x.photo_url||''));}catch(e){console.warn('Photos des correspondants non chargées',e.message||e);}}
  return list.map(x=>Object.assign({},x,{photo_url:x.photo_url||cache.get(String(x.id||x.uid||''))||localStorage.getItem(localKey(x.id||x.uid||''))||''}));
 }
 function renderContactCards(host,rows,onSelect,selected){
  if(!host)return;host.innerHTML=(rows||[]).map(c=>'<button type="button" data-contact-id="'+esc(c.id)+'" style="display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px;border:2px solid '+(String(selected||'')===String(c.id)?'#075eaa':'#d9e3ef')+';border-radius:12px;background:white;color:#17263b">'+avatarHtml(c,44)+'<span style="display:grid;gap:3px"><b>'+esc(c.nom||c.name||'Utilisateur')+'</b><small style="color:#64748b">'+esc(c.role||'')+'</small></span></button>').join('')||'<p class="muted">Aucun correspondant disponible.</p>';
  host.querySelectorAll('[data-contact-id]').forEach(b=>b.onclick=()=>{const c=(rows||[]).find(x=>String(x.id)===b.dataset.contactId);if(c)onSelect?.(c);});
 }
 async function refreshOwn(){
  const user=me();if(!user?.uid)return;
  let url=localStorage.getItem(localKey(user.uid))||'';
  if(sb()&&!user.offline){try{const {data,error}=await sb().from('profiles').select('photo_url').eq('id',user.uid).maybeSingle();if(error)throw error;if(data?.photo_url){url=data.photo_url;localStorage.setItem(localKey(user.uid),url);cache.set(user.uid,url);}}catch(e){console.warn('Photo de profil non actualisée',e.message||e);}}
  const logout=$('logout');if(!logout)return;
  let node=$('g74OwnIdentity');if(!node){node=document.createElement('div');node.id='g74OwnIdentity';node.style.cssText='display:flex;align-items:center;gap:7px;max-width:58%;';logout.parentNode.insertBefore(node,logout);}
  node.innerHTML=avatarHtml({id:user.uid,photo_url:url,nom:user.name||user.email},42)+'<span style="font-size:12px;font-weight:700;color:#082b5c;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(user.name||user.email||'Mon compte')+'</span>';
 }
 window.GSMOIdentityV74={photoFor,avatarHtml,enrichContacts,renderContactCards,refresh:refreshOwn};
 window.addEventListener('gsmo:session',()=>setTimeout(refreshOwn,500));
 window.addEventListener('gsmo:profile-photo-updated',e=>{const user=me();if(user?.uid&&e.detail?.url){cache.set(user.uid,e.detail.url);localStorage.setItem(localKey(user.uid),e.detail.url);}refreshOwn();});
 window.addEventListener('focus',()=>{if(me()?.uid)refreshOwn();});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(refreshOwn,1000));else setTimeout(refreshOwn,1000);
})();