# DADA WORLD — React + Python

Cette base comprend une interface React/Vite, l'inscription et la connexion Supabase Auth, une API Python/FastAPI et Dada AI côté serveur.

## Frontend
1. Crée un fichier `.env` à la racine en copiant `.env.example`.
2. Renseigne `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` et `VITE_API_URL`.
3. Exécute `npm install`, puis `npm run dev`.

## Backend Python
À la racine du dépôt :
```bash
python -m venv .venv
# Linux/macOS/Android : source .venv/bin/activate
# Windows : .venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn src.main:app --reload --host 0.0.0.0 --port 8000
```
Vérifie ensuite `/health` sur le serveur Python.

## Supabase
Dans Authentication > Providers > Email, active Email. Utilise uniquement la clé publishable dans le navigateur. Ne mets jamais une clé service_role/secret dans React.

## Important
- Le chat Dada AI nécessite une clé API Anthropic sur le serveur Python.
- Les paiements, abonnements, quotas, stockage R2, commandes vocales et déploiement public ne sont pas activés dans cette base.
- Ce code est un socle de démarrage, pas encore une version SaaS complète prête à vendre.
- Si ton dépôt contient déjà un `.env` suivi par Git, retire-le du dépôt et renouvelle les secrets qu’il contenait.

## Cloudflare Worker
Le Worker de `cloudflare/worker.js` utilise la variable d’environnement `FRONTEND_ORIGIN`.
Configure-la dans les paramètres du Worker avec l’origine exacte de ton site (par exemple `https://ton-domaine.com`). Pour plusieurs sites, sépare les origines par des virgules. Le Worker refuse les autres origines ; il n’utilise plus le joker `*`.

## Sécurité
- Ne committe jamais `.env`. Le dépôt fournit `.env.example` comme modèle sans vraies clés.
- La suppression d’un fichier dans le dernier commit ne l’efface pas des anciens commits Git. Si un secret était présent dans l’ancien `.env`, révoque-le et génère-en un nouveau chez le fournisseur concerné.
- Les clés privées (Anthropic, service role Supabase, clés de paiement ou jetons Cloudflare) doivent rester uniquement dans les variables d’environnement du serveur ou du Worker.
