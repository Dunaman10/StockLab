import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { profiles, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(120)
    .optional(),
  role: z.enum(['ADMIN', 'RESEARCHER']).optional(),
  password: z
    .string()
    .min(6, 'Kata sandi baru minimal 6 karakter.')
    .optional()
    .or(z.literal('')),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat mengubah data pengguna.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, id),
  });
  if (!target) {
    return NextResponse.json(
      { error: 'Pengguna tidak ditemukan.' },
      { status: 404 }
    );
  }

  if (target.id === profile.id && parsed.data.role === 'RESEARCHER') {
    return NextResponse.json(
      { error: 'Anda tidak dapat menurunkan peran akun Anda sendiri.' },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.password || parsed.data.fullName) {
      const supabaseAdmin = createAdminClient();
      const { error: authErr } =
        await supabaseAdmin.auth.admin.updateUserById(id, {
          ...(parsed.data.password ? { password: parsed.data.password } : {}),
          ...(parsed.data.fullName
            ? { user_metadata: { full_name: parsed.data.fullName } }
            : {}),
        });
      if (authErr) {
        return NextResponse.json({ error: authErr.message }, { status: 400 });
      }
    }

    const [updated] = await db
      .update(profiles)
      .set({
        ...(parsed.data.fullName !== undefined
          ? { fullName: parsed.data.fullName }
          : {}),
        ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      })
      .where(eq(profiles.id, id))
      .returning();

    return NextResponse.json({ data: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Gagal memperbarui pengguna.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat menghapus pengguna.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const target = await db.query.profiles.findFirst({
    where: eq(profiles.id, id),
  });

  if (!target) {
    return NextResponse.json(
      { error: 'Pengguna tidak ditemukan.' },
      { status: 404 }
    );
  }

  // Aturan wajib: Akun ADMIN tidak boleh dihapus
  if (target.role === 'ADMIN') {
    return NextResponse.json(
      { error: 'Akun Admin tidak dapat dihapus.' },
      { status: 403 }
    );
  }

  const [hasTx] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.userId, id))
    .limit(1);

  if (hasTx) {
    return NextResponse.json(
      {
        error:
          'Pengguna ini sudah memiliki riwayat transaksi di Inventory Ledger sehingga tidak dapat dihapus.',
      },
      { status: 400 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 400 });
    }

    await db.delete(profiles).where(eq(profiles.id, id));
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Gagal menghapus pengguna.',
      },
      { status: 500 }
    );
  }
}
