import { asc } from 'drizzle-orm';
import { ItemsListClient } from '@/components/items/ItemsListClient';
import type {
  ActionableItem,
  LocationOption,
} from '@/components/transactions/QuickActionDrawer';
import { db } from '@/db';
import { items, locations } from '@/db/schema';
import { requireProfile } from '@/lib/auth';
import { getActiveBorrowersMap } from '@/lib/borrows';

export default async function ItemsPage() {
  const profile = await requireProfile();

  const [allLocations, allItems, activeBorrowersMap] = await Promise.all([
    db
      .select()
      .from(locations)
      .orderBy(asc(locations.qrCode), asc(locations.name)),
    db.select().from(items).orderBy(asc(items.name)).limit(50),
    getActiveBorrowersMap(),
  ]);

  const locById = new Map(allLocations.map((l) => [l.id, l]));
  const locationOptions: LocationOption[] = allLocations.map((l) => {
    const parent = l.parentId ? locById.get(l.parentId) : null;
    return {
      value: l.id,
      label: parent ? `${parent.name} / ${l.name}` : l.name,
    };
  });

  const mappedItems: ActionableItem[] = allItems.map((row) => {
    const loc = locById.get(row.locationId);
    const parent = loc?.parentId ? locById.get(loc.parentId) : null;
    return {
      id: row.id,
      locationId: row.locationId,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      packageSize: row.packageSize,
      packageUnit: row.packageUnit,
      openRemaining: row.openRemaining,
      conditionStatus: row.conditionStatus,
      isUncountable: row.isUncountable,
      uncountableStatus: row.uncountableStatus,
      ownerLabel: row.ownerLabel,
      minStock: row.minStock,
      notes: row.notes,
      locationName: loc
        ? parent
          ? `${parent.name} / ${loc.name}`
          : loc.name
        : '-',
      activeBorrowers: activeBorrowersMap.get(row.id),
    };
  });

  return (
    <ItemsListClient
      initialItems={mappedItems}
      locationOptions={locationOptions}
      isAdmin={profile.role === 'ADMIN'}
    />
  );
}
