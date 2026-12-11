import { createClient } from '@supabase/supabase-js';

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL belum dikonfigurasi.');
  }

  if (
    !serviceRoleKey ||
    serviceRoleKey === 'your-supabase-service-role-key'
  ) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY (Secret key Supabase) belum diisi di .env.local / Environment Variables.'
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
