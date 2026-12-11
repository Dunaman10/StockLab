import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, locations, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const moveItemsSchema = z.object({
  itemIds: z
    .array(z.string().uuid())
    .min(1, 'Pilih minimal 1 item untuk dipindahkan.'),
  targetLocationId: z.string().uuid('Lokasi tujuan tidak valid.'),
  notes: z.string().trim().optional(),
});

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat memindahkan item ke laci.' },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = moveItemsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid.' },
      { status: 400 }
    );
  }

  const { itemIds, targetLocationId, notes } = parsed.data;

  const targetLocation = await db.query.locations.findFirst({
    where: eq(locations.id, targetLocationId),
  });
  if (!targetLocation) {
    return NextResponse.json(
      { error: 'Lokasi tujuan tidak ditemukan.' },
      { status: 404 }
    );
  }

  const movedCount = await db.transaction(async (tx) => {
    const selectedItems = await tx
      .select()
      .from(items)
      .where(inArray(items.id, itemIds));

    if (selectedItems.length === 0) {
      return 0;
    }

    const now = new Date();
    await tx
      .update(items)
      .set({
        locationId: targetLocationId,
        updatedAt: now,
      })
      .where(inArray(items.id, itemIds));

    const ledgerRows = selectedItems
      .filter((item) => item.locationId !== targetLocationId)
      .map((item) => ({
        clientTxId: crypto.randomUUID(),
        itemId: item.id,
        userId: profile.id,
        type: 'TRANSFER' as const,
        quantityDelta: '0.00',
        fromLocationId: item.locationId,
        toLocationId: targetLocationId,
        notes:
          notes?.trim() ||
          `Penataan lokasi oleh Admin ke ${targetLocation.name} (${targetLocation.qrCode})`,
      }));

    if (ledgerRows.length > 0) {
      await tx.insert(transactions).values(ledgerRows);
    }

    return selectedItems.length;
  });

  return NextResponse.json({
    success: true,
    movedCount,
    targetLocation,
  });
}
