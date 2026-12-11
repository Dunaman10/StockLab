import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(120),
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
  role: z.enum(['ADMIN', 'RESEARCHER']).default('RESEARCHER'),
});

export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat melihat daftar pengguna.' },
      { status: 403 }
    );
  }

  const rows = await db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.role), asc(profiles.fullName));

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat menambah pengguna.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const { fullName, email, password, role } = parsed.data;

  const existingEmail = await db.query.profiles.findFirst({
    where: eq(profiles.email, email.toLowerCase()),
  });
  if (existingEmail) {
    return NextResponse.json(
      { error: `Email "${email}" sudah terdaftar.` },
      { status: 409 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { data: createdAuth, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email: email.toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (authError || !createdAuth.user) {
      return NextResponse.json(
        { error: authError?.message ?? 'Gagal membuat akun di Supabase Auth.' },
        { status: 400 }
      );
    }

    const [createdProfile] = await db
      .insert(profiles)
      .values({
        id: createdAuth.user.id,
        fullName,
        email: email.toLowerCase(),
        role,
      })
      .returning();

    return NextResponse.json({ data: createdProfile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Gagal menambahkan pengguna.',
      },
      { status: 500 }
    );
  }
}
