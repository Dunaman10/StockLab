import { asc } from 'drizzle-orm';
import {
  OpnameClient,
  type OpnameItemRow,
} from '@/components/opname/OpnameClient';
import { db } from '@/db';
import { items, locations } from '@/db/schema';
import { requireAdmin } from '@/lib/auth';

export default async function OpnamePage() {
  await requireAdmin();

  const [allLocations, allItems] = await Promise.all([
    db
      .select()
      .from(locations)
      .orderBy(asc(locations.qrCode), asc(locations.name)),
    db.select().from(items).orderBy(asc(items.name)),
  ]);

  const locById = new Map(allLocations.map((l) => [l.id, l]));
  const locationOptions = allLocations.map((l) => {
    const parent = l.parentId ? locById.get(l.parentId) : null;
    return {
      value: l.id,
      label: parent
        ? `${parent.name} / ${l.name} (${l.qrCode})`
        : `${l.name} (${l.qrCode})`,
    };
  });

  const mappedItems: OpnameItemRow[] = allItems.map((i) => ({
    id: i.id,
    locationId: i.locationId,
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    isUncountable: i.isUncountable,
    uncountableStatus: i.uncountableStatus,
  }));

  return (
    <OpnameClient
      locationOptions={locationOptions}
      allItems={mappedItems}
    />
  );
}
