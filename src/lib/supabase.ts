import { createClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.endsWith('.supabase.c')) {
    return `${trimmed}o`;
  }
  return trimmed;
}

const DEFAULT_SUPABASE_URL = 'https://pdibizlauutpivtvgmri.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_DE3NeBp24QvlowjYQjYhqg_oVutCRrA';

export const SUPABASE_URL = normalizeSupabaseUrl(
  import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
);

export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: {
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        cache: 'no-store',
      }),
  },
});

export const SUPABASE_SQL_SETUP = `-- Jalankan di Supabase SQL Editor jika tabel belum memiliki izin akses (GRANT / RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;
GRANT SELECT, INSERT ON public.order_items TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;

-- Aktifkan Realtime untuk tabel support_tickets & profiles
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;`;
