import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { items, locations, profiles, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';
import { resolveTxTime } from '@/lib/tx-time';
import { convertUnit } from '@/lib/units';

class TxError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const createTxSchema = z.object({
  clientTxId: z.string().uuid().optional(),
  itemId: z.string().uuid('ID barang tidak valid.'),
  type: z.enum([
    'IN',
    'OUT_USE',
    'BORROW',
    'RETURN',
    'OPEN_BOTTLE',
    'FINISH_BOTTLE',
    'TRANSFER',
    'OPNAME_ADJUST',
  ]),
  quantityDelta: z.number().finite().optional().default(0),
  usageAmount: z.number().finite().nonnegative().nullable().optional(),
  usageUnit: z.string().trim().max(32).nullable().optional(),
  toLocationId: z.string().uuid().nullable().optional(),
  uncountableStatus: z
    .enum(['TERSEDIA', 'SEDIKIT', 'HABIS'])
    .nullable()
    .optional(),
  researchActivity: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  userId: z.string().uuid().optional(),
  occurredAt: z.string().datetime().optional(),
});

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(limitParam, 1), 200)
    : 50;
  const mineOnly = searchParams.get('mine') === '1';

  const rows = await db
    .select({
      id: transactions.id,
      clientTxId: transactions.clientTxId,
      type: transactions.type,
      quantityDelta: transactions.quantityDelta,
      usageAmount: transactions.usageAmount,
      usageUnit: transactions.usageUnit,
      researchActivity: transactions.researchActivity,
      notes: transactions.notes,
      createdAt: transactions.createdAt,
      itemId: items.id,
      itemName: items.name,
      itemUnit: items.unit,
      userName: profiles.fullName,
    })
    .from(transactions)
    .innerJoin(items, eq(transactions.itemId, items.id))
    .innerJoin(profiles, eq(transactions.userId, profiles.id))
    .where(mineOnly ? eq(transactions.userId, profile.id) : undefined)
    .orderBy(desc(transactions.createdAt))
    .limit(limit);

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createTxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi tidak valid.' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const clientTxId = input.clientTxId ?? crypto.randomUUID();

  // Antrean milik akun lain (HP dipakai bergantian) tidak boleh tercatat atas nama ini.
  if (input.userId && input.userId !== profile.id) {
    return NextResponse.json(
      { error: 'Transaksi ini milik akun lain.', code: 'OWNER_MISMATCH' },
      { status: 409 }
    );
  }

  if (
    (input.type === 'IN' || input.type === 'OPNAME_ADJUST') &&
    profile.role !== 'ADMIN'
  ) {
    return NextResponse.json(
      { error: 'Transaksi restok / opname hanya dapat dilakukan oleh Admin Lab.' },
      { status: 403 }
    );
  }

  if (
    input.type !== 'IN' &&
    input.type !== 'OPNAME_ADJUST' &&
    profile.role !== 'RESEARCHER'
  ) {
    return NextResponse.json(
      {
        error:
          'Hanya Periset yang dapat meminjam, mengembalikan, atau menggunakan barang. Admin bertugas mengelola master data, audit, dan rekap.',
      },
      { status: 403 }
    );
  }

  // Idempotency check: jika clientTxId sudah pernah diproses, langsung kembalikan 200 OK
  const existingTx = await db.query.transactions.findFirst({
    where: eq(transactions.clientTxId, clientTxId),
  });
  if (existingTx) {
    const currentItem = await db.query.items.findFirst({
      where: eq(items.id, existingTx.itemId),
    });
    return NextResponse.json(
      { data: existingTx, item: currentItem ?? null, idempotent: true },
      { status: 200 }
    );
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(items)
        .where(eq(items.id, input.itemId))
        .for('update');

      if (!item) {
        throw new TxError('Barang tidak ditemukan.', 404);
      }

      const currentQty = Number(item.quantity);
      let nextQty = currentQty;
      let ledgerDelta = 0;
      let nextOpenRemaining = item.openRemaining;
      let nextCondition = item.conditionStatus;
      let nextUncountableStatus = item.uncountableStatus;
      let nextLocationId = item.locationId;
      let fromLocationId: string | null = null;
      let toLocationId: string | null = null;
      let recordedType = input.type;
      let recordedUsageAmount: string | null = null;
      let recordedUsageUnit: string | null = null;

      switch (input.type) {
        case 'OUT_USE':
        case 'OPEN_BOTTLE': {
          if (item.isUncountable) {
            const targetStatus = input.uncountableStatus ?? 'TERSEDIA';
            nextUncountableStatus = targetStatus;
            nextCondition = targetStatus === 'HABIS' ? 'HABIS' : 'TERBUKA';
          } else if (item.packageSize && item.packageUnit) {
            if (currentQty <= 0) {
              throw new TxError('Stok botol/kemasan sudah habis.', 400);
            }

            if (input.usageAmount != null && input.usageAmount > 0) {
              const sourceUnit = input.usageUnit || item.packageUnit;
              const converted = convertUnit(
                input.usageAmount,
                sourceUnit,
                item.packageUnit
              );
              const baseRemaining =
                item.openRemaining !== null
                  ? Number(item.openRemaining)
                  : Number(item.packageSize);
              const updatedRemaining = Math.max(0, baseRemaining - converted);

              nextOpenRemaining = updatedRemaining.toFixed(2);
              nextCondition = 'TERBUKA';
              recordedUsageAmount = input.usageAmount.toFixed(2);
              recordedUsageUnit = sourceUnit;
            } else {
              // Hanya menandai kemasan sudah dibuka tanpa mengurangi jumlah botol
              nextCondition = 'TERBUKA';
              recordedType = 'OPEN_BOTTLE';
            }
          } else {
            const takeQty = Math.abs(input.quantityDelta || 1);
            if (takeQty <= 0) {
              throw new TxError('Jumlah pengambilan harus lebih dari 0.', 400);
            }
            if (currentQty < takeQty) {
              throw new TxError(
                `Stok tidak mencukupi (tersedia ${currentQty} ${item.unit}).`,
                400
              );
            }
            nextQty = currentQty - takeQty;
            ledgerDelta = -takeQty;
            if (nextQty === 0) {
              nextCondition = 'HABIS';
            }
          }
          break;
        }

        case 'FINISH_BOTTLE': {
          if (currentQty <= 0) {
            throw new TxError('Stok botol sudah 0.', 400);
          }
          nextQty = Math.max(0, currentQty - 1);
          ledgerDelta = nextQty - currentQty;
          nextOpenRemaining = null;
          nextCondition = nextQty === 0 ? 'HABIS' : 'BARU';
          break;
        }

        case 'BORROW': {
          if (!item.isUncountable) {
            const borrowQty = Math.abs(input.quantityDelta || 1);
            if (borrowQty <= 0) {
              throw new TxError('Jumlah pinjam harus lebih dari 0.', 400);
            }
            if (currentQty < borrowQty) {
              throw new TxError(
                `Stok alat tidak mencukupi (tersedia ${currentQty} ${item.unit}).`,
                400
              );
            }
            nextQty = currentQty - borrowQty;
            ledgerDelta = -borrowQty;
            nextCondition = nextQty === 0 ? 'HABIS' : 'BEKAS';
          }
          break;
        }

        case 'RETURN': {
          const borrowHistory = await tx
            .select({
              type: transactions.type,
              quantityDelta: transactions.quantityDelta,
            })
            .from(transactions)
            .where(
              and(
                eq(transactions.userId, profile.id),
                eq(transactions.itemId, item.id),
                inArray(transactions.type, ['BORROW', 'RETURN'])
              )
            );

          let activeBorrowed = 0;
          for (const h of borrowHistory) {
            const absQty = Math.abs(Number(h.quantityDelta));
            activeBorrowed += h.type === 'BORROW' ? absQty : -absQty;
          }

          if (activeBorrowed <= 0) {
            throw new TxError(
              'Anda tidak memiliki pinjaman aktif untuk alat ini.',
              400
            );
          }

          if (!item.isUncountable) {
            const returnQty = Math.abs(input.quantityDelta || 1);
            if (returnQty <= 0) {
              throw new TxError('Jumlah pengembalian harus lebih dari 0.', 400);
            }
            if (returnQty > activeBorrowed) {
              throw new TxError(
                `Jumlah pengembalian melebihi pinjaman Anda (sedang dipinjam: ${activeBorrowed} ${item.unit}).`,
                400
              );
            }
            nextQty = currentQty + returnQty;
            ledgerDelta = returnQty;
            nextCondition = 'BEKAS';
          }
          break;
        }

        case 'TRANSFER': {
          if (!input.toLocationId) {
            throw new TxError('Lokasi tujuan wajib dipilih.', 400);
          }
          if (input.toLocationId === item.locationId) {
            throw new TxError(
              'Lokasi tujuan sama dengan lokasi saat ini.',
              400
            );
          }
          const targetLoc = await tx.query.locations.findFirst({
            where: eq(locations.id, input.toLocationId),
          });
          if (!targetLoc) {
            throw new TxError('Lokasi tujuan tidak ditemukan.', 404);
          }
          fromLocationId = item.locationId;
          toLocationId = targetLoc.id;
          nextLocationId = targetLoc.id;
          break;
        }

        case 'IN': {
          if (item.isUncountable) {
            nextUncountableStatus = input.uncountableStatus ?? 'TERSEDIA';
            nextCondition = 'BARU';
          } else {
            const addQty = Math.abs(input.quantityDelta || 1);
            if (addQty <= 0) {
              throw new TxError('Jumlah restok harus lebih dari 0.', 400);
            }
            nextQty = currentQty + addQty;
            ledgerDelta = addQty;
            if (item.conditionStatus === 'HABIS') {
              nextCondition = 'BARU';
            }
          }
          break;
        }

        case 'OPNAME_ADJUST': {
          if (item.isUncountable) {
            nextUncountableStatus = input.uncountableStatus ?? 'TERSEDIA';
            nextCondition =
              nextUncountableStatus === 'HABIS' ? 'HABIS' : 'BARU';
          } else {
            const targetQty = Math.max(0, currentQty + input.quantityDelta);
            ledgerDelta = targetQty - currentQty;
            nextQty = targetQty;
            if (nextQty === 0) {
              nextCondition = 'HABIS';
            } else if (item.conditionStatus === 'HABIS') {
              nextCondition = 'BARU';
            }
          }
          break;
        }
      }

      const now = new Date();

      const [updatedItem] = await tx
        .update(items)
        .set({
          locationId: nextLocationId,
          quantity: nextQty.toFixed(2),
          openRemaining: nextOpenRemaining,
          conditionStatus: nextCondition,
          uncountableStatus: nextUncountableStatus,
          updatedAt: now,
        })
        .where(eq(items.id, item.id))
        .returning();

      const [txRow] = await tx
        .insert(transactions)
        .values({
          clientTxId,
          itemId: item.id,
          userId: profile.id,
          type: recordedType,
          quantityDelta: ledgerDelta.toFixed(2),
          usageAmount: recordedUsageAmount,
          usageUnit: recordedUsageUnit,
          fromLocationId,
          toLocationId,
          researchActivity: input.researchActivity || null,
          notes: input.notes || null,
          createdAt: resolveTxTime(input.occurredAt, now),
        })
        .returning();

      return { txRow, updatedItem };
    });

    return NextResponse.json(
      { data: result.txRow, item: result.updatedItem },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof TxError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const msg =
      err instanceof Error ? err.message : 'Gagal memproses transaksi.';
    // Konversi error dari convertUnit juga dikembalikan sebagai 400
    if (msg.includes('Konversi satuan tidak valid') || msg.includes('Jumlah')) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
