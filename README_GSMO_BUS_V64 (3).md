# GSMO/BUS BUSINESS — Version 64

Déploiement statique HTTPS (Render Static Site).

## Fichiers du site
- `index.html` : application GSMO/BUS BUSINESS V64 corrigée pour la file de ventes hors connexion.
- `gsmo-sw-v64.js` : service worker de cache hors connexion. Il doit rester à la racine, à côté de `index.html`.

## Configuration Render
- Type : Static Site
- Branch : `main`
- Root Directory : laisser vide
- Build Command : laisser vide
- Publish Directory : `.`

Ne pas déployer le fichier SQL comme page du site. Le SQL est fourni séparément pour référence et ne doit être exécuté que si la fonction idempotente correspondante n'existe pas déjà dans Supabase.

## Limites à valider
La file locale hors connexion concerne les ventes/commandes prévues par V64. Les ventes en attente sont locales à l'appareil qui les a créées. Le catalogue doit avoir été synchronisé auparavant. Les autres modules qui appellent directement Supabase ne deviennent pas automatiquement hors connexion.
