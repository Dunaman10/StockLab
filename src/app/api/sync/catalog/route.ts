import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { asc } from 'drizzle-orm';
import { db } from '@/db';
import { items, locations } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const [allLocations, allItems] = await Promise.all([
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
  ]);

  return NextResponse.json(
    {
      locations: allLocations,
      items: allItems,
      serverTimestamp: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
