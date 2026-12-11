-- Aktifkan Row Level Security (RLS) pada seluruh tabel StockLab.
-- Tanpa policy untuk role `anon` atau `authenticated`, akses langsung
-- melalui Supabase PostgREST / Data API diblokir sepenuhnya.
-- Aplikasi mengakses database secara aman di server via Drizzle ORM (postgres role).

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
