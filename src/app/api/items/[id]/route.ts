import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const updateItemSchema = z.object({
  name: z.string().trim().min(1, 'Nama barang wajib diisi.').optional(),
  locationId: z.string().uuid().optional(),
  category: z.enum(['CONSUMABLE', 'RETURNABLE']).optional(),
  quantity: z.number().finite().min(0).optional(),
  unit: z.string().trim().min(1).max(64).optional(),
  minStock: z.number().finite().min(0).optional(),
  packageSize: z.number().finite().positive().nullable().optional(),
  packageUnit: z.string().trim().max(32).nullable().optional(),
  isUncountable: z.boolean().optional(),
  uncountableStatus: z
    .enum(['TERSEDIA', 'SEDIKIT', 'HABIS'])
    .nullable()
    .optional(),
  conditionStatus: z
    .enum(['BARU', 'TERBUKA', 'BEKAS', 'HABIS'])
    .optional(),
  ownerLabel: z.string().trim().min(1).max(128).optional(),
  notes: z.string().trim().nullable().optional(),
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
      { error: 'Hanya Admin Lab yang dapat mengubah master barang.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(items)
      .where(eq(items.id, id))
      .for('update');

    if (!existing) {
      return null;
    }

    const nextIsUncountable = data.isUncountable ?? existing.isUncountable;
    const prevQty = Number(existing.quantity);
    const nextQty =
      nextIsUncountable
        ? 0
        : data.quantity !== undefined
          ? data.quantity
          : prevQty;

    const delta = nextQty - prevQty;

    const [saved] = await tx
      .update(items)
      .set({
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.locationId !== undefined
          ? { locationId: data.locationId }
          : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        quantity: nextQty.toFixed(2),
        ...(data.unit !== undefined ? { unit: data.unit } : {}),
        ...(data.minStock !== undefined
          ? { minStock: data.minStock.toFixed(2) }
          : {}),
        ...(data.packageSize !== undefined
          ? {
              packageSize:
                data.packageSize != null ? data.packageSize.toFixed(2) : null,
            }
          : {}),
        ...(data.packageUnit !== undefined
          ? { packageUnit: data.packageUnit || null }
          : {}),
        isUncountable: nextIsUncountable,
        uncountableStatus: nextIsUncountable
          ? (data.uncountableStatus ?? existing.uncountableStatus ?? 'TERSEDIA')
          : null,
        ...(data.conditionStatus !== undefined
          ? { conditionStatus: data.conditionStatus }
          : {}),
        ...(data.ownerLabel !== undefined
          ? { ownerLabel: data.ownerLabel }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(items.id, id))
      .returning();

    if (delta !== 0) {
      await tx.insert(transactions).values({
        clientTxId: crypto.randomUUID(),
        itemId: saved.id,
        userId: profile.id,
        type: 'OPNAME_ADJUST',
        quantityDelta: delta.toFixed(2),
        notes: 'Penyesuaian stok melalui edit master barang oleh Admin',
      });
    }

    return saved;
  });

  if (!updated) {
    return NextResponse.json(
      { error: 'Barang tidak ditemukan.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: updated });
}
