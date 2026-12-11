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

  // Gunakan getClaims() (verifikasi JWT lokal/JWKS <1ms) untuk menghindari
  // roundtrip HTTPS berulang ke Supabase Auth pada setiap navigasi halaman.
  let userId: string | null = null;
  let userEmail: string | undefined;
  let userFullName: string | undefined;

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (!claimsError && claimsData?.claims?.sub) {
    userId = claimsData.claims.sub;
    userEmail =
      typeof claimsData.claims.email === 'string'
        ? claimsData.claims.email
        : undefined;
    const meta = claimsData.claims.user_metadata as
      | Record<string, unknown>
      | undefined;
    if (typeof meta?.full_name === 'string') {
      userFullName = meta.full_name;
    }
  } else {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return null;
    }
    userId = user.id;
    userEmail = user.email;
    if (typeof user.user_metadata?.full_name === 'string') {
      userFullName = user.user_metadata.full_name;
    }
  }

  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });

  if (existing) {
    return existing;
  }

  const fallbackName =
    (userFullName && userFullName.trim()) ||
    userEmail?.split('@')[0] ||
    'Periset Lab';

  await db
    .insert(profiles)
    .values({
      id: userId,
      email: userEmail ?? `${userId}@stocklab.local`,
      fullName: fallbackName,
      role: 'RESEARCHER',
    })
    .onConflictDoNothing();

  const created = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });

  return created ?? null;
});

/**
 * Memastikan pengguna sudah login (RESEARCHER atau ADMIN).
 * Mengarahkan ke `/login` jika belum terautentikasi.
 */
export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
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
