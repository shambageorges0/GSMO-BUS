/* GSMO/BUS V75 — gestion sécurisée des comptes utilisateurs */
(function(){
 'use strict';
 const sb=()=>window.GSMOSupabase, esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={vendeur:'Vendeur',associe:'Associé',client:'Client'};
 async function invoke(body){const client=sb();if(!client)throw Error('Connexion Supabase indisponible.');const {data,error}=await client.functions.invoke('gsmo-admin-users',{body});if(error)throw Error(error.message||'Erreur de communication avec le serveur.');if(data?.error)throw Error(data.error);return data;}
 function avatar(u){if(window.GSMOIdentityV74)return window.GSMOIdentityV74.avatarHtml({id:u.id,photo_url:u.photo_url,nom:u.name},42);return '<span>👤</span>';}
 async function render(host){
  if(window.GSMOCurrentUser?.role!=='patron'){host.innerHTML='<p class="error">Accès réservé au Patron.</p>';return;}
  host.innerHTML=`<section class="g9card" style="padding:14px">
   <h3>Gestion des comptes utilisateurs</h3><p class="muted">Créez les accès Vendeur, Associé et Client, modifiez leur nom de profil ou désactivez un compte.</p>
   <h4>Ajouter un utilisateur</h4>
   <label>Nom complet</label><input id="g75Name" class="input" placeholder="Nom et prénom" autocomplete="name">
   <label>Adresse e-mail</label><input id="g75Email" class="input" type="email" placeholder="nom@exemple.com" autocomplete="email">
   <label>Mot de passe provisoire (8 caractères minimum)</label><input id="g75Password" class="input" type="password" minlength="8" autocomplete="new-password">
   <label>Type de compte</label><select id="g75Role" class="input"><option value="vendeur">Vendeur</option><option value="associe">Associé</option><option value="client">Client</option></select>
   <button class="btn full" id="g75Create">CRÉER LE COMPTE</button><p id="g75CreateMsg" aria-live="polite"></p>
   <hr><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><h4>Comptes existants</h4><button class="btn light" id="g75Refresh">ACTUALISER</button></div>
   <p id="g75ListMsg" class="muted">Chargement des comptes…</p><div id="g75List" style="display:grid;gap:10px"></div>
   </section>`;
  const $=id=>document.getElementById(id), create=$('g75Create');
  async function load(){
   $('g75ListMsg').textContent='Chargement…';
   try{
    const data=await invoke({action:'list'}),users=data.users||[];
    $('g75ListMsg').textContent=users.length+' compte(s) actif(s).';
    $('g75List').innerHTML=users.map(u=>`<article style="display:flex;gap:10px;align-items:center;border:1px solid #dbe3ed;border-radius:12px;padding:10px;background:#fff;color:#17263b;flex-wrap:wrap">
     ${avatar(u)}<div style="flex:1;min-width:150px"><b>${esc(u.name||'Sans nom')}</b><div style="font-size:12px;color:#64748b">${esc(u.email)} · ${labels[u.role]||esc(u.role)}</div>
     <div style="display:flex;gap:6px;margin-top:7px;flex-wrap:wrap"><input class="input" data-name="${esc(u.id)}" value="${esc(u.name)}" aria-label="Nom du profil" style="min-width:130px;flex:1"><button class="btn light" data-save="${esc(u.id)}">MODIFIER LE NOM</button><button class="btn" data-delete="${esc(u.id)}" style="background:#a52642">SUPPRIMER</button></div></div></article>`).join('')||'<p class="muted">Aucun compte secondaire enregistré.</p>';
    $('g75List').querySelectorAll('[data-save]').forEach(b=>b.onclick=async()=>{const id=b.dataset.save,name=$('g75List').querySelector('[data-name="'+id+'"]').value.trim();if(!name){alert('Saisissez un nom.');return;}b.disabled=true;try{await invoke({action:'rename',id,name});$('g75ListMsg').textContent='Nom du profil modifié.';await load();}catch(e){alert(e.message);}finally{b.disabled=false;}});
    $('g75List').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{const id=b.dataset.delete;if(!confirm('Désactiver ce compte ? Cet utilisateur ne pourra plus se connecter. Les ventes et historiques existants seront conservés.'))return;b.disabled=true;try{await invoke({action:'delete',id});$('g75ListMsg').textContent='Compte désactivé et retiré des utilisateurs actifs.';await load();}catch(e){alert(e.message);b.disabled=false;}});
   }catch(e){$('g75ListMsg').textContent='Impossible de charger les comptes : '+e.message;}
  }
  create.onclick=async()=>{const name=$('g75Name').value.trim(),email=$('g75Email').value.trim(),password=$('g75Password').value,role=$('g75Role').value;if(!name||!email||password.length<8){$('g75CreateMsg').textContent='Complétez le nom, l’e-mail et un mot de passe de 8 caractères minimum.';return;}create.disabled=true;$('g75CreateMsg').textContent='Création sécurisée en cours…';try{await invoke({action:'create',name,email,password,role});$('g75CreateMsg').textContent='Compte créé. Communiquez les identifiants provisoires à son titulaire de façon privée.';$('g75Name').value='';$('g75Email').value='';$('g75Password').value='';await load();}catch(e){$('g75CreateMsg').textContent='Échec : '+e.message;}finally{create.disabled=false;}};
  $('g75Refresh').onclick=load;await load();
 }
 window.GSMOAdminUsersV75={render};
})();