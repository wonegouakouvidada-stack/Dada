# DADA WORLD — infrastructure starter

This package documents the foundation already created in the connected services.

## Supabase
- Project ref: `rwpveonpnsalhbykzucn`
- Tables created: `profiles`, `plans`, `subscriptions`, `payments`, `usage_events`, `ai_conversations`, `ai_messages`
- RLS enabled on every public table.
- Migration: `supabase/migrations/20261201130000_dada_world_core.sql`
- Project URL: `https://rwpveonpnsalhbykzucn.supabase.co`
- Use a Supabase **publishable** key in the browser. Never put a service-role/secret key in frontend code.

## Cloudflare
- Worker: `dada-world-api`
- Worker URL: `https://dada-world-api.dada-world.workers.dev`
- Health endpoint: `/health`
- Worker source: `cloudflare/worker.js`

## Important unfinished integrations
This is the infrastructure foundation, not the completed SaaS:
1. Connect the web frontend to Supabase Auth and the publishable key.
2. Implement Dada AI with a selected model/provider and server-side secret.
3. Implement payment provider checkout and verified webhooks before enabling premium plans.
4. Configure real prices, supported currencies, usage limits, legal pages, and production monitoring.
5. Add a custom domain if desired.

Premium plan rows are intentionally inactive and have no price until prices/currencies are confirmed.
No payment API keys or AI provider secrets are included in this package.
