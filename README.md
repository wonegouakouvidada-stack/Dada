# DADA WORLD

Dépôt organisé en trois parties : interface React/Vite, API FastAPI active et modules de documents/paiement conservés dans un espace backend séparé.

## Interface web (racine du dépôt)
- `src/main.jsx`, `src/style.css`, `src/supabase.js` : application React.
- `index.html`, `vite.config.js`, `package.json` : configuration Vite.
- Variables nécessaires : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL`.
- Lancer : `npm install`, puis `npm run dev`. Compiler : `npm run build`.

## API active (FastAPI)
Le point d'entrée actuellement documenté est `src.main:app`.
Variables serveur : `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `FRONTEND_ORIGIN`.
Lancer localement :
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn src.main:app --reload --host 0.0.0.0 --port 8000
```
Le endpoint `/health` permet de vérifier le service.

## Modules CV, PDF et paiement (backend/)
Les anciens fichiers CV/PDF et paiement ont été déplacés dans un package Python cohérent :
- `backend/app/cv_ai.py`, `backend/app/documents.py`, `backend/app/payments.py`
- `backend/config.py`, `backend/db.py`, `backend/models.py`, `backend/security.py`
- `backend/services/pdf.py` et `backend/templates/`

Ces modules sont conservés, mais **ne sont pas encore raccordés aux routes de l'API active**. Les paiements FedaPay et l'export PDF ne doivent donc pas être considérés comme opérationnels ou prêts pour la production. Leur intégration nécessitera une étape dédiée et des tests.

## Supabase
La migration SQL est dans `supabase/migrations/`. Elle doit être exécutée dans le bon projet Supabase avant d'utiliser les fonctions correspondantes. Dans le navigateur, utiliser uniquement la clé publishable ; ne jamais exposer une clé service_role.

## Cloudflare
Le Worker est dans `cloudflare/worker.js`. Configurer `FRONTEND_ORIGIN` avec l'origine exacte du site. Le déploiement Vite du frontend et le déploiement de l'API Python sont deux sujets distincts : publier le frontend ne publie pas automatiquement FastAPI.

## Variables et sécurité
Copier `.env.example` vers `.env` en local et compléter les valeurs. Ne jamais committer `.env`, mots de passe, jetons ou clés privées. Si une clé a déjà été publiée dans l'historique Git, la révoquer et la renouveler.


## Private file storage

- Frontend: Cloudflare Pages project `dada-world` (build: `npm run build`, output: `dist`).
- API: Cloudflare Worker `dada-world-api`.
- Private object storage: Cloudflare R2 bucket `dada-world-files`; public `r2.dev` access remains disabled.
- File metadata: Supabase `public.user_files`, protected by row-level security and owner-only policies.
- Supported formats: ZIP, PDF, DOC, DOCX, JPG, JPEG, PNG, WebP.
- Free plan: 100 MiB total storage, 10 MiB maximum per file.
- Premium plans: 10 GiB total storage, 100 MiB maximum per file. Premium subscription activation remains dependent on payment integration.

### File API

All routes except health checks require a Supabase user access token in `Authorization: Bearer <token>`.

- `GET /api/files` — list the signed-in user's files.
- `GET /api/files/quota` — current storage quota.
- `POST /api/files` — upload raw file bytes; send `Content-Type` and `X-File-Name` headers.
- `GET /api/files/:id` — download an owned file.
- `DELETE /api/files/:id` — delete an owned file.

The Worker validates the Supabase user, relies on Supabase RLS for metadata access, and keeps the R2 bucket private. Never put Supabase secret/service-role keys in frontend variables.
