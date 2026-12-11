import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { locations } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';
import {
  getLocationsHierarchy,
  suggestNextCabinetQr,
  suggestNextDrawerQr,
} from '@/lib/locations';

const createLocationSchema = z.object({
  name: z.string().trim().min(1, 'Nama lokasi wajib diisi.'),
  type: z.enum(['CABINET', 'DRAWER']),
  parentId: z.string().uuid().nullable().optional(),
  qrCode: z.string().trim().min(2).max(128).optional(),
  description: z.string().trim().nullable().optional(),
});

export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const hierarchy = await getLocationsHierarchy();
  return NextResponse.json({ data: hierarchy });
}

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat menambah lokasi.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const { name, type, parentId, description } = parsed.data;
  let qrCode = parsed.data.qrCode?.toUpperCase();

  if (type === 'DRAWER') {
    if (!parentId) {
      return NextResponse.json(
        { error: 'Laci harus memiliki lemari induk.' },
        { status: 400 }
      );
    }

    const parent = await db.query.locations.findFirst({
      where: eq(locations.id, parentId),
    });
    if (!parent || parent.type !== 'CABINET') {
      return NextResponse.json(
        { error: 'Lemari induk tidak ditemukan.' },
        { status: 404 }
      );
    }

    if (!qrCode) {
      const siblings = await db
        .select()
        .from(locations)
        .where(eq(locations.parentId, parentId));
      qrCode = suggestNextDrawerQr(parent.qrCode, siblings);
    }
  } else {
    if (!qrCode) {
      const cabinets = await db
        .select()
        .from(locations)
        .where(eq(locations.type, 'CABINET'));
      qrCode = suggestNextCabinetQr(cabinets);
    }
  }

  const existingQr = await db.query.locations.findFirst({
    where: eq(locations.qrCode, qrCode),
  });
  if (existingQr) {
    return NextResponse.json(
      { error: `Kode QR "${qrCode}" sudah digunakan.` },
      { status: 409 }
    );
  }

  const [created] = await db
    .insert(locations)
    .values({
      name,
      type,
      parentId: type === 'DRAWER' ? (parentId ?? null) : null,
      qrCode,
      description: description || null,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
