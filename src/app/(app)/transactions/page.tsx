import { asc, desc, eq } from 'drizzle-orm';
import {
  TransactionsTableClient,
  type TransactionLogRow,
} from '@/components/transactions/TransactionsTableClient';
import { db } from '@/db';
import { items, locations, profiles, transactions } from '@/db/schema';
import { requireProfile } from '@/lib/auth';

export default async function TransactionsPage() {
  await requireProfile();

  const [rows, allUsers] = await Promise.all([
    db
      .select({
        id: transactions.id,
        type: transactions.type,
        quantityDelta: transactions.quantityDelta,
        usageAmount: transactions.usageAmount,
        usageUnit: transactions.usageUnit,
        researchActivity: transactions.researchActivity,
        notes: transactions.notes,
        createdAt: transactions.createdAt,
        itemName: items.name,
        itemUnit: items.unit,
        locationName: locations.name,
        userId: profiles.id,
        userName: profiles.fullName,
      })
      .from(transactions)
      .innerJoin(items, eq(transactions.itemId, items.id))
      .innerJoin(locations, eq(items.locationId, locations.id))
      .innerJoin(profiles, eq(transactions.userId, profiles.id))
      .orderBy(desc(transactions.createdAt))
      .limit(200),
    db
      .select({ id: profiles.id, fullName: profiles.fullName })
      .from(profiles)
      .orderBy(asc(profiles.fullName)),
  ]);

  const mapped: TransactionLogRow[] = rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <TransactionsTableClient
      records={mapped}
      userOptions={allUsers.map((u) => ({ value: u.id, label: u.fullName }))}
    />
  );
}
