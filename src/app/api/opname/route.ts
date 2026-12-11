import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const opnameAdjustmentSchema = z.object({
  itemId: z.string().uuid(),
  physicalQuantity: z.number().finite().min(0).optional(),
  uncountableStatus: z
    .enum(['TERSEDIA', 'SEDIKIT', 'HABIS'])
    .nullable()
    .optional(),
  reason: z.string().trim().min(1, 'Alasan penyesuaian wajib diisi.').max(500),
});

const batchOpnameSchema = z.object({
  adjustments: z
    .array(opnameAdjustmentSchema)
    .min(1, 'Minimal 1 item berselisih untuk disimpan.'),
});

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat menyimpan Stock Opname.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = batchOpnameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data opname tidak valid.' },
      { status: 400 }
    );
  }

  const savedCount = await db.transaction(async (tx) => {
    let count = 0;

    for (const adj of parsed.data.adjustments) {
      const [item] = await tx
        .select()
        .from(items)
        .where(eq(items.id, adj.itemId))
        .for('update');

      if (!item) continue;

      if (item.isUncountable) {
        const nextStatus = adj.uncountableStatus ?? item.uncountableStatus ?? 'TERSEDIA';
        if (nextStatus === item.uncountableStatus) continue;

        await tx
          .update(items)
          .set({
            uncountableStatus: nextStatus,
            conditionStatus: nextStatus === 'HABIS' ? 'HABIS' : 'BARU',
            updatedAt: new Date(),
          })
          .where(eq(items.id, item.id));

        await tx.insert(transactions).values({
          clientTxId: crypto.randomUUID(),
          itemId: item.id,
          userId: profile.id,
          type: 'OPNAME_ADJUST',
          quantityDelta: '0.00',
          notes: `Opname (${item.uncountableStatus ?? '-'} → ${nextStatus}): ${adj.reason}`,
        });
        count++;
      } else {
        if (adj.physicalQuantity === undefined) continue;
        const systemQty = Number(item.quantity);
        const delta = adj.physicalQuantity - systemQty;
        if (delta === 0) continue;

        const nextQty = Math.max(0, adj.physicalQuantity);
        await tx
          .update(items)
          .set({
            quantity: nextQty.toFixed(2),
            conditionStatus:
              nextQty === 0
                ? 'HABIS'
                : item.conditionStatus === 'HABIS'
                  ? 'BARU'
                  : item.conditionStatus,
            updatedAt: new Date(),
          })
          .where(eq(items.id, item.id));

        await tx.insert(transactions).values({
          clientTxId: crypto.randomUUID(),
          itemId: item.id,
          userId: profile.id,
          type: 'OPNAME_ADJUST',
          quantityDelta: delta.toFixed(2),
          notes: `Opname (Sistem ${systemQty} → Fisik ${nextQty}): ${adj.reason}`,
        });
        count++;
      }
    }

    return count;
  });

  return NextResponse.json({
    success: true,
    savedCount,
  });
}
