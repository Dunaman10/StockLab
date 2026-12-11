import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, locations } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const updateLocationSchema = z.object({
  name: z.string().trim().min(1, 'Nama lokasi wajib diisi.').optional(),
  qrCode: z.string().trim().min(2, 'Kode QR minimal 2 karakter.').max(128).optional(),
  description: z.string().trim().nullable().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const { id } = await context.params;
  const locationItems = await db
    .select()
    .from(items)
    .where(eq(items.locationId, id))
    .orderBy(asc(items.name));

  return NextResponse.json({ data: locationItems });
}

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
      { error: 'Hanya Admin Lab yang dapat mengubah lokasi.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const existing = await db.query.locations.findFirst({
    where: eq(locations.id, id),
  });
  if (!existing) {
    return NextResponse.json(
      { error: 'Lokasi tidak ditemukan.' },
      { status: 404 }
    );
  }

  const nextQr = parsed.data.qrCode?.toUpperCase();
  if (nextQr && nextQr !== existing.qrCode) {
    const duplicate = await db.query.locations.findFirst({
      where: eq(locations.qrCode, nextQr),
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Kode QR "${nextQr}" sudah digunakan lokasi lain.` },
        { status: 409 }
      );
    }
  }

  const [updated] = await db
    .update(locations)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(nextQr !== undefined ? { qrCode: nextQr } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description || null }
        : {}),
    })
    .where(eq(locations.id, id))
    .returning();

  return NextResponse.json({ data: updated });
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
      { error: 'Hanya Admin Lab yang dapat menghapus lokasi.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  const [childDrawer] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(eq(locations.parentId, id))
    .limit(1);

  if (childDrawer) {
    return NextResponse.json(
      { error: 'Tidak dapat menghapus lemari yang masih memiliki laci.' },
      { status: 400 }
    );
  }

  const [attachedItem] = await db
    .select({ id: items.id })
    .from(items)
    .where(eq(items.locationId, id))
    .limit(1);

  if (attachedItem) {
    return NextResponse.json(
      {
        error:
          'Tidak dapat menghapus lokasi yang masih memiliki item. Pindahkan item terlebih dahulu.',
      },
      { status: 400 }
    );
  }

  await db.delete(locations).where(eq(locations.id, id));
  return NextResponse.json({ success: true });
}
