import { cache } from 'react';
import { eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { profiles, type Profile } from '@/db/schema';
import { createClient } from '@/lib/supabase/server';

/**
 * Mengambil profil pengguna yang sedang login dari Supabase Auth + tabel `profiles`.
 * Dibungkus React `cache()` agar dalam satu render (layout + page) hanya melakukan
 * 1x pengecekan auth dan 1x query database.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (
    !process.env.DATABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !supabaseKey
  ) {
    return null;
  }

  const supabase = await createClient();
  // getClaims() memverifikasi tanda tangan token. Jangan pakai getSession() di server:
  // isinya berasal dari cookie dan bisa dipalsukan.
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (error || !userId) {
    return null;
  }

  // Profil hanya dibuat oleh Admin (menu Pengguna) atau skrip seed.
  // Akun Auth tanpa profil tidak mendapat akses.
  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });

  return profile ?? null;
});

/**
 * Memastikan pengguna sudah login (RESEARCHER atau ADMIN).
 * Mengarahkan ke `/login` jika belum terautentikasi.
 */
export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) {
    // Parameter ini mencegah middleware memantulkan sesi tanpa profil kembali ke dashboard.
    redirect('/login?error=no-profile');
  }
  return profile;
}

/**
 * Memastikan pengguna memiliki peran `ADMIN`.
 * Mengarahkan ke `/login` jika belum login, atau `/dashboard?error=forbidden` jika bukan ADMIN.
 */
export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== 'ADMIN') {
    redirect('/dashboard?error=forbidden');
  }
  return profile;
}
