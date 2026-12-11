import { asc } from 'drizzle-orm';
import { UsersManagerClient } from '@/components/users/UsersManagerClient';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { requireAdmin } from '@/lib/auth';

export default async function UsersPage() {
  const admin = await requireAdmin();

  const rows = await db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.role), asc(profiles.fullName));

  return (
    <UsersManagerClient
      initialUsers={rows.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      }))}
      currentUserId={admin.id}
    />
  );
}
