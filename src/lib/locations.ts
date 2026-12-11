import { asc, count } from 'drizzle-orm';
import { db } from '@/db';
import { items, locations, type Location } from '@/db/schema';

export interface DrawerWithCount extends Location {
  itemCount: number;
}

export interface CabinetWithDrawers extends Location {
  itemCount: number;
  totalItemCount: number;
  drawers: DrawerWithCount[];
}

export async function getLocationsHierarchy(): Promise<CabinetWithDrawers[]> {
  const [allLocations, counts] = await Promise.all([
    db.select().from(locations).orderBy(asc(locations.qrCode), asc(locations.name)),
    db
      .select({
        locationId: items.locationId,
        total: count(),
      })
      .from(items)
      .groupBy(items.locationId),
  ]);

  const countMap = new Map<string, number>();
  for (const row of counts) {
    countMap.set(row.locationId, Number(row.total));
  }

  const cabinets = allLocations.filter((loc) => loc.type === 'CABINET');
  const drawers = allLocations.filter((loc) => loc.type === 'DRAWER');

  const drawersByParent = new Map<string, DrawerWithCount[]>();
  for (const d of drawers) {
    if (!d.parentId) continue;
    const list = drawersByParent.get(d.parentId) ?? [];
    list.push({
      ...d,
      itemCount: countMap.get(d.id) ?? 0,
    });
    drawersByParent.set(d.parentId, list);
  }

  return cabinets.map((cab) => {
    const cabDrawers = drawersByParent.get(cab.id) ?? [];
    const directCount = countMap.get(cab.id) ?? 0;
    const drawersCount = cabDrawers.reduce((sum, d) => sum + d.itemCount, 0);

    return {
      ...cab,
      itemCount: directCount,
      totalItemCount: directCount + drawersCount,
      drawers: cabDrawers,
    };
  });
}

export function suggestNextCabinetQr(existingCabinets: Location[]): string {
  let maxNum = 0;
  for (const cab of existingCabinets) {
    const match = cab.qrCode.match(/^LM-(\d+)$/i);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `LM-${String(maxNum + 1).padStart(2, '0')}`;
}

export function suggestNextDrawerQr(
  parentQrCode: string,
  existingDrawers: Location[]
): string {
  let maxNum = 0;
  for (const dr of existingDrawers) {
    const match = dr.qrCode.match(/-LC-(\d+)$/i);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${parentQrCode}-LC-${String(maxNum + 1).padStart(2, '0')}`;
}
