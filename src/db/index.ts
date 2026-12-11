import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'Variabel lingkungan DATABASE_URL belum dikonfigurasi. Periksa file .env atau .env.local.'
  );
}

// Disable prefetch as it is not supported for Supabase "Transaction" pool mode
const globalForDb = globalThis as unknown as {
  pgClient: postgres.Sql | undefined;
};

const client =
  globalForDb.pgClient ??
  postgres(connectionString, {
    prepare: false,
  });

if (process.env.NODE_ENV !== 'production') {
  globalForDb.pgClient = client;
}

export const db = drizzle(client, { schema });
