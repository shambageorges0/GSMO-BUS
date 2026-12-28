/* GSMO/BUS V78 — gestion complète et sécurisée des comptes */
(function(){
 'use strict';
 const sb=()=>window.GSMOSupabase;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={vendeur:'Vendeur',associe:'Associé',client:'Client',marketing:'Chargé de marketing'};
 async function invoke(body){
  const client=sb();if(!client)throw Error('Connexion Supabase indisponible.');
  const {data,error}=await client.functions.invoke('gsmo-admin-users',{body});
  if(error)throw Error(error.message||'Erreur de communication avec le serveur.');
  if(data?.error)throw Error(data.error);
  return data;
 }
 function avatar(u){
  if(window.GSMOIdentityV74)return window.GSMOIdentityV74.avatarHtml({id:u.id,photo_url:u.photo_url,nom:u.name},44);
  return '<span style="font-size:30px">👤</span>';
 }
 async function render(host){
  if(window.GSMOCurrentUser?.role!=='patron'){host.innerHTML='<p class="error">Accès strictement réservé au Patron.</p>';return;}
  host.innerHTML=`<section class="g9card" style="padding:14px">
   <h3>Gestion des comptes utilisateurs</h3>
   <p class="muted">Le Patron crée, modifie, bloque, réactive et réattribue les comptes. Les ventes et historiques restent attachés à leur identifiant d'origine.</p>
   <h4>Créer un compte</h4>
   <label>Nom complet</label><input id="g78Name" class="input" placeholder="Nom et prénom" autocomplete="name">
   <label>Adresse e-mail / identifiant</label><input id="g78Email" class="input" type="email" placeholder="nom@exemple.com" autocomplete="email">
   <label>Mot de passe provisoire (8 caractères minimum)</label><input id="g78Password" class="input" type="password" minlength="8" autocomplete="new-password">
   <label>Type de compte</label><select id="g78Role" class="input"><option value="vendeur">Vendeur</option><option value="client">Client</option><option value="associe">Associé</option><option value="marketing">Chargé de marketing</option></select>
   <button class="btn full" id="g78Create">CRÉER LE COMPTE</button><p id="g78CreateMsg" aria-live="polite"></p>
   <hr>
   <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><h4>Comptes existants</h4><button type="button" class="btn light" id="g78Refresh">ACTUALISER</button></div>
   <div class="row" style="margin:8px 0"><div class="stat"><small>Comptes actifs</small><strong id="g78Active">—</strong></div><div class="stat"><small>Comptes bloqués</small><strong id="g78Blocked">—</strong></div></div>
   <p id="g78ListMsg" class="muted" aria-live="polite">Chargement des comptes…</p><div id="g78List" style="display:grid;gap:10px"></div>
   <div id="g78EditPanel" class="hidden" style="border:1px solid #9ac6e7;border-radius:12px;padding:12px;margin-top:14px;background:#f4faff">
    <h4>Modifier / réattribuer un compte</h4><p class="muted">La réattribution change le nom, l'adresse de connexion et/ou le rôle du compte. L'identifiant technique reste inchangé afin de préserver les anciennes ventes, présences et opérations.</p>
    <input id="g78EditId" type="hidden">
    <label>Nom complet</label><input id="g78EditName" class="input">
    <label>Nouvelle adresse e-mail / identifiant</label><input id="g78EditEmail" class="input" type="email">
    <label>Nouveau rôle</label><select id="g78EditRole" class="input"><option value="vendeur">Vendeur</option><option value="client">Client</option><option value="associe">Associé</option><option value="marketing">Chargé de marketing</option></select>
    <label>Nouveau mot de passe (facultatif)</label><input id="g78EditPassword" class="input" type="password" minlength="8" autocomplete="new-password" placeholder="Laisser vide pour ne pas changer">
    <div class="actions"><button type="button" class="btn" id="g78SaveEdit">ENREGISTRER LES MODIFICATIONS</button><button type="button" class="btn light" id="g78CancelEdit">ANNULER</button></div>
    <p id="g78EditMsg" aria-live="polite"></p>
   </div>
   <p class="notice">La désactivation bloque la connexion sans effacer le profil, les ventes, les salaires, les présences ni les historiques. Pour une suppression définitive, il faut d'abord vérifier toutes les dépendances comptables ; cette action n'efface jamais automatiquement l'historique.</p>
  </section>`;
  const $=id=>document.getElementById(id);
  let users=[];
  function message(el,text,kind){el.className=kind||'muted';el.textContent=text;}
  function showEdit(u){
   $('g78EditId').value=u.id;$('g78EditName').value=u.name||'';$('g78EditEmail').value=u.email||'';
   $('g78EditRole').value=u.role;$('g78EditPassword').value='';
   $('g78EditMsg').textContent='';$('g78EditPanel').classList.remove('hidden');
   $('g78EditPanel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  async function load(){
   message($('g78ListMsg'),'Chargement des comptes…');
   $('g78Refresh').disabled=true;
   try{
    const data=await invoke({action:'list'});users=data.users||[];
    const active=users.filter(x=>!x.blocked).length,blocked=users.length-active;
    $('g78Active').textContent=active;$('g78Blocked').textContent=blocked;
    message($('g78ListMsg'),users.length+' compte(s) trouvé(s).');
    $('g78List').innerHTML=users.map(u=>`<article style="display:flex;gap:10px;align-items:center;border:1px solid ${u.blocked?'#e6b8b8':'#dbe3ed'};border-radius:12px;padding:11px;background:${u.blocked?'#fff8f8':'#fff'};color:#17263b;flex-wrap:wrap">
     ${avatar(u)}<div style="flex:1;min-width:160px"><b>${esc(u.name||'Sans nom')}</b>
     <div style="font-size:12px;color:#64748b;overflow-wrap:anywhere">${esc(u.email)} · ${labels[u.role]||esc(u.role)}</div>
     <div style="font-size:11px;font-weight:700;color:${u.blocked?'#b42318':'#087443'};margin-top:4px">${u.blocked?'COMPTE BLOQUÉ':'COMPTE ACTIF'}</div>
     <div class="actions">
      <button type="button" class="btn light" data-edit="${esc(u.id)}">MODIFIER / RÉATTRIBUER</button>
      ${u.blocked?'<button type="button" class="btn" data-unblock="'+esc(u.id)+'">RÉACTIVER</button>':'<button type="button" class="btn danger" data-block="'+esc(u.id)+'">BLOQUER</button>'}
     </div></div></article>`).join('')||'<p class="muted">Aucun compte secondaire enregistré.</p>';
    $('g78List').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const u=users.find(x=>x.id===b.dataset.edit);if(u)showEdit(u);});
    $('g78List').querySelectorAll('[data-block]').forEach(b=>b.onclick=async()=>{
     const u=users.find(x=>x.id===b.dataset.block);if(!u)return;
     if(!confirm('Bloquer temporairement le compte de '+(u.name||u.email)+' ? Son historique sera conservé.'))return;
     b.disabled=true;try{await invoke({action:'block',id:u.id});message($('g78ListMsg'),'Compte bloqué. Les données historiques sont conservées.','success');await load();}catch(e){message($('g78ListMsg'),'Erreur : '+e.message,'error');b.disabled=false;}
    });
    $('g78List').querySelectorAll('[data-unblock]').forEach(b=>b.onclick=async()=>{
     const u=users.find(x=>x.id===b.dataset.unblock);if(!u)return;
     if(!confirm('Réactiver le compte de '+(u.name||u.email)+' ?'))return;
     b.disabled=true;try{await invoke({action:'unblock',id:u.id});message($('g78ListMsg'),'Compte réactivé.','success');await load();}catch(e){message($('g78ListMsg'),'Erreur : '+e.message,'error');b.disabled=false;}
    });
   }catch(e){message($('g78ListMsg'),'Impossible de charger les comptes : '+e.message,'error');}
   finally{$('g78Refresh').disabled=false;}
  }
  $('g78Create').onclick=async()=>{
   const name=$('g78Name').value.trim(),email=$('g78Email').value.trim(),password=$('g78Password').value,role=$('g78Role').value;
   if(!name||!email||password.length<8){message($('g78CreateMsg'),'Complétez le nom, l’e-mail et un mot de passe de 8 caractères minimum.','error');return;}
   if(!window.confirm('Confirmez-vous la création de ce compte ?\n\nNom : '+name+'\nE-mail : '+email+'\nRôle : '+role+'\n\nLe compte sera créé uniquement après votre confirmation.'))return;
   $('g78Create').disabled=true;message($('g78CreateMsg'),'Création sécurisée en cours…');
   try{await invoke({action:'create',name,email,password,role});message($('g78CreateMsg'),'Compte créé. Remettez les identifiants provisoires à son titulaire de façon privée.','success');$('g78Name').value='';$('g78Email').value='';$('g78Password').value='';await load();}
   catch(e){message($('g78CreateMsg'),'Échec : '+e.message,'error');}
   finally{$('g78Create').disabled=false;}
  };
  $('g78SaveEdit').onclick=async()=>{
   const id=$('g78EditId').value,name=$('g78EditName').value.trim(),email=$('g78EditEmail').value.trim(),role=$('g78EditRole').value,password=$('g78EditPassword').value;
   if(!id||!name||!email){message($('g78EditMsg'),'Le nom et l’adresse e-mail sont obligatoires.','error');return;}
   if(password&&password.length<8){message($('g78EditMsg'),'Le nouveau mot de passe doit contenir au moins 8 caractères.','error');return;}
   if(!confirm('Confirmer la modification / réattribution ? Les historiques resteront liés à cet identifiant de compte.'))return;
   $('g78SaveEdit').disabled=true;message($('g78EditMsg'),'Mise à jour sécurisée…');
   try{await invoke({action:'update',id,name,email,role,password});message($('g78EditMsg'),'Compte mis à jour. Historique conservé.','success');$('g78EditPassword').value='';await load();}
   catch(e){message($('g78EditMsg'),'Erreur : '+e.message,'error');}
   finally{$('g78SaveEdit').disabled=false;}
  };
  $('g78CancelEdit').onclick=()=>{$('g78EditPanel').classList.add('hidden');};
  $('g78Refresh').onclick=load;
  await load();
 }
 window.GSMOAdminUsersV75={render};
 window.GSMOAdminUsersV78={render};
 // V78.2 — intégrer la rubrique dans le menu Patron et relier son écran.
 const previousShow=window.show;
 window.show=function(section){
  if(section==='userManagementV78' && window.GSMOCurrentUser?.role==='patron'){
   const host=document.getElementById('view');
   if(host){render(host);return;}
  }
  if(typeof previousShow==='function')return previousShow.apply(this,arguments);
 };
 const previousBuildNav=window.buildNav;
 window.buildNav=function(){
  if(typeof previousBuildNav==='function')previousBuildNav.apply(this,arguments);
  const nav=document.getElementById('nav');
  if(!nav || window.GSMOCurrentUser?.role!=='patron')return;
  let button=nav.querySelector('[data-sec="userManagementV78"]');
  if(!button){
   button=document.createElement('button');
   button.type='button';
   button.dataset.sec='userManagementV78';
   button.textContent='Gestion des comptes';
   nav.appendChild(button);
  }
  button.onclick=function(event){
   event.preventDefault();
   window.show('userManagementV78');
  };
 };

})();