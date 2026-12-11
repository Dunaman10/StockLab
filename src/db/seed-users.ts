import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';

function loadEnvFile(filename: string) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

interface SeedUser {
  email: string;
  password: string;
  fullName: string;
  role: 'ADMIN' | 'RESEARCHER';
}

const SEED_USERS: SeedUser[] = [
  {
    email: 'admin@stocklab.id',
    password: 'AdminStockLab123!',
    fullName: 'Admin Lab BRIN',
    role: 'ADMIN',
  },
  {
    email: 'periset@stocklab.id',
    password: 'PerisetStockLab123!',
    fullName: 'Dr. Budi Santoso',
    role: 'RESEARCHER',
  },
  {
    email: 'periset2@stocklab.id',
    password: 'PerisetStockLab123!',
    fullName: 'Siti Rahmawati, M.Si.',
    role: 'RESEARCHER',
  },
];

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl) {
    console.error('❌ NEXT_PUBLIC_SUPABASE_URL belum diisi di .env.local');
    process.exit(1);
  }

  if (
    !serviceRoleKey ||
    serviceRoleKey === 'your-supabase-service-role-key'
  ) {
    console.error(
      '❌ SUPABASE_SERVICE_ROLE_KEY belum diisi dengan Secret Key (sb_secret_... atau legacy service_role) di .env.local.'
    );
    console.error(
      '   Buka Supabase Dashboard → Project Settings → API Keys, salin Secret key, lalu tempel ke SUPABASE_SERVICE_ROLE_KEY di .env.local.'
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error('❌ DATABASE_URL belum diisi di .env.local');
    process.exit(1);
  }

  const { db } = await import('./index');
  const { profiles } = await import('./schema');

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  console.log('🌱 Memulai seeding akun Admin & Periset StockLab...\n');

  const { data: listData, error: listError } =
    await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });

  if (listError) {
    console.error('❌ Gagal membaca daftar user Supabase Auth:', listError.message);
    process.exit(1);
  }

  const existingUsers = listData?.users ?? [];

  for (const seedUser of SEED_USERS) {
    let authUserId: string;
    const found = existingUsers.find(
      (u) => u.email?.toLowerCase() === seedUser.email.toLowerCase()
    );

    if (found) {
      const { data: updated, error: updateErr } =
        await supabaseAdmin.auth.admin.updateUserById(found.id, {
          password: seedUser.password,
          email_confirm: true,
          user_metadata: { full_name: seedUser.fullName },
        });
      if (updateErr || !updated.user) {
        console.error(
          `❌ Gagal memperbarui user ${seedUser.email}:`,
          updateErr?.message
        );
        continue;
      }
      authUserId = updated.user.id;
      console.log(`🔄 Diperbarui di Auth: ${seedUser.email} (${seedUser.role})`);
    } else {
      const { data: created, error: createErr } =
        await supabaseAdmin.auth.admin.createUser({
          email: seedUser.email,
          password: seedUser.password,
          email_confirm: true,
          user_metadata: { full_name: seedUser.fullName },
        });

      if (createErr || !created.user) {
        console.error(
          `❌ Gagal membuat user ${seedUser.email}:`,
          createErr?.message
        );
        continue;
      }
      authUserId = created.user.id;
      console.log(`✅ Dibuat di Auth: ${seedUser.email} (${seedUser.role})`);
    }

    const existingProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, authUserId),
    });

    if (existingProfile) {
      await db
        .update(profiles)
        .set({
          fullName: seedUser.fullName,
          email: seedUser.email,
          role: seedUser.role,
        })
        .where(eq(profiles.id, authUserId));
    } else {
      await db.insert(profiles).values({
        id: authUserId,
        fullName: seedUser.fullName,
        email: seedUser.email,
        role: seedUser.role,
      });
    }
  }

  console.log('\n📋 Daftar Akun Siap Pakai:');
  console.table(
    SEED_USERS.map((u) => ({
      Email: u.email,
      Password: u.password,
      Nama: u.fullName,
      Role: u.role,
    }))
  );

  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Terjadi kesalahan saat seeding:', err);
  process.exit(1);
});
