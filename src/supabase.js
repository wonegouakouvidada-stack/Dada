import { createClient } from '@supabase/supabase-js';

// Public frontend configuration. Environment variables override these defaults.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://rwpveonpnsalhbykzucn.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_5vgkW150x9OFL90vxhxB4g_g3V1YSyn';

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
