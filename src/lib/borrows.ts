import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { profiles, transactions } from '@/db/schema';

/**
 * Mengembalikan map `itemId -> daftar peminjam aktif` (misal: ["Dr. Budi Santoso (1)"]).
 */
export async function getActiveBorrowersMap(): Promise<Map<string, string[]>> {
  const rows = await db
    .select({
      itemId: transactions.itemId,
      userId: transactions.userId,
      type: transactions.type,
      quantityDelta: transactions.quantityDelta,
      userName: profiles.fullName,
    })
    .from(transactions)
    .innerJoin(profiles, eq(transactions.userId, profiles.id))
    .where(inArray(transactions.type, ['BORROW', 'RETURN']));

  const perItemUser = new Map<
    string,
    Map<string, { name: string; qty: number }>
  >();

  for (const r of rows) {
    let userMap = perItemUser.get(r.itemId);
    if (!userMap) {
      userMap = new Map();
      perItemUser.set(r.itemId, userMap);
    }
    const entry = userMap.get(r.userId) ?? { name: r.userName, qty: 0 };
    const absQty = Math.abs(Number(r.quantityDelta));
    entry.qty += r.type === 'BORROW' ? absQty : -absQty;
    userMap.set(r.userId, entry);
  }

  const result = new Map<string, string[]>();
  for (const [itemId, userMap] of perItemUser.entries()) {
    const active = Array.from(userMap.values())
      .filter((u) => u.qty > 0)
      .map((u) => `${u.name} (${u.qty})`);
    if (active.length > 0) {
      result.set(itemId, active);
    }
  }

  return result;
}
