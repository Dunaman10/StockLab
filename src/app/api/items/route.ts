import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, locations, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const createItemSchema = z.object({
  name: z.string().trim().min(1, 'Nama barang wajib diisi.'),
  locationId: z.string().uuid('Lokasi tidak valid.'),
  category: z.enum(['CONSUMABLE', 'RETURNABLE']).default('CONSUMABLE'),
  quantity: z.number().finite().min(0).default(0),
  unit: z.string().trim().min(1).max(64).default('pcs'),
  minStock: z.number().finite().min(0).default(1),
  packageSize: z.number().finite().positive().nullable().optional(),
  packageUnit: z.string().trim().max(32).nullable().optional(),
  isUncountable: z.boolean().default(false),
  uncountableStatus: z
    .enum(['TERSEDIA', 'SEDIKIT', 'HABIS'])
    .nullable()
    .optional(),
  conditionStatus: z
    .enum(['BARU', 'TERBUKA', 'BEKAS', 'HABIS'])
    .default('BARU'),
  ownerLabel: z.string().trim().min(1).max(128).default('Umum Lab'),
  notes: z.string().trim().nullable().optional(),
});

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat menambah master barang.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const loc = await db.query.locations.findFirst({
    where: eq(locations.id, data.locationId),
  });
  if (!loc) {
    return NextResponse.json(
      { error: 'Lokasi tidak ditemukan.' },
      { status: 404 }
    );
  }

  const created = await db.transaction(async (tx) => {
    const qty = data.isUncountable ? 0 : data.quantity;
    const [inserted] = await tx
      .insert(items)
      .values({
        name: data.name,
        locationId: data.locationId,
        category: data.category,
        quantity: qty.toFixed(2),
        unit: data.unit,
        minStock: data.minStock.toFixed(2),
        packageSize:
          data.packageSize != null ? data.packageSize.toFixed(2) : null,
        packageUnit: data.packageSize != null ? data.packageUnit || 'g' : null,
        isUncountable: data.isUncountable,
        uncountableStatus: data.isUncountable
          ? (data.uncountableStatus ?? 'TERSEDIA')
          : null,
        conditionStatus:
          !data.isUncountable && qty === 0 ? 'HABIS' : data.conditionStatus,
        ownerLabel: data.ownerLabel,
        notes: data.notes || null,
      })
      .returning();

    if (qty > 0) {
      await tx.insert(transactions).values({
        clientTxId: crypto.randomUUID(),
        itemId: inserted.id,
        userId: profile.id,
        type: 'IN',
        quantityDelta: qty.toFixed(2),
        notes: 'Stok awal saat penambahan master barang oleh Admin',
      });
    }

    return inserted;
  });

  return NextResponse.json({ data: created }, { status: 201 });
}
