import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  pgClient: postgres.Sql | undefined;
  drizzleDb: PostgresJsDatabase<typeof schema> | undefined;
};

function createDbInstance(): PostgresJsDatabase<typeof schema> {
  if (globalForDb.drizzleDb) {
    return globalForDb.drizzleDb;
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      'Variabel lingkungan DATABASE_URL belum dikonfigurasi. Periksa file .env atau .env.local.'
    );
  }

  // Disable prefetch as it is not supported for Supabase "Transaction" pool mode
  const client =
    globalForDb.pgClient ??
    postgres(connectionString, {
      prepare: false,
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });

  const instance = drizzle(client, { schema });

  globalForDb.pgClient = client;
  globalForDb.drizzleDb = instance;

  return instance;
}

// Lazy proxy agar import `db` tidak melempar error saat module evaluation
// (misalnya saat `next build` atau sebelum `.env` dikonfigurasi).
export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    const instance = createDbInstance();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
