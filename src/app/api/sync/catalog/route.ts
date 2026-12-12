import { NextResponse } from 'next/server';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { items, locations, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const [allLocations, allItems, myBorrowTxs] = await Promise.all([
    db
      .select({
        id: locations.id,
        name: locations.name,
        type: locations.type,
        parentId: locations.parentId,
        qrCode: locations.qrCode,
        description: locations.description,
      })
      .from(locations)
      .orderBy(asc(locations.qrCode), asc(locations.name)),
    db
      .select({
        id: items.id,
        locationId: items.locationId,
        name: items.name,
        category: items.category,
        quantity: items.quantity,
        unit: items.unit,
        packageSize: items.packageSize,
        packageUnit: items.packageUnit,
        openRemaining: items.openRemaining,
        conditionStatus: items.conditionStatus,
        isUncountable: items.isUncountable,
        uncountableStatus: items.uncountableStatus,
        ownerLabel: items.ownerLabel,
        minStock: items.minStock,
        notes: items.notes,
      })
      .from(items)
      .orderBy(asc(items.name)),
    db
      .select({
        itemId: transactions.itemId,
        type: transactions.type,
        quantityDelta: transactions.quantityDelta,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, profile.id),
          inArray(transactions.type, ['BORROW', 'RETURN'])
        )
      ),
  ]);

  const borrowMap = new Map<string, number>();
  for (const row of myBorrowTxs) {
    const absQty = Math.abs(Number(row.quantityDelta));
    const cur = borrowMap.get(row.itemId) ?? 0;
    borrowMap.set(
      row.itemId,
      cur + (row.type === 'BORROW' ? absQty : -absQty)
    );
  }

  const myBorrows = Array.from(borrowMap.entries())
    .filter(([, qty]) => qty > 0)
    .map(([itemId, qty]) => ({ itemId, qty }));

  return NextResponse.json(
    {
      locations: allLocations,
      items: allItems,
      myBorrows,
      serverTimestamp: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
