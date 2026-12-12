import {
  offlineDb,
  type OfflineItem,
  type OfflineLocation,
  type PendingTransactionPayload,
} from '@/lib/offline-db';
import { convertUnit } from '@/lib/units';

let isFlushing = false;
let isSyncingCatalog = false;

export function applyOptimisticItemUpdate(
  item: OfflineItem,
  payload: PendingTransactionPayload
): OfflineItem {
  const currentQty = Number(item.quantity);
  let nextQty = currentQty;
  let nextOpenRemaining = item.openRemaining;
  let nextCondition = item.conditionStatus;
  let nextUncountableStatus = item.uncountableStatus;
  let nextLocationId = item.locationId;

  switch (payload.type) {
    case 'OUT_USE':
    case 'OPEN_BOTTLE': {
      if (item.isUncountable) {
        const status = payload.uncountableStatus ?? 'TERSEDIA';
        nextUncountableStatus = status;
        nextCondition = status === 'HABIS' ? 'HABIS' : 'TERBUKA';
      } else if (item.packageSize && item.packageUnit) {
        if (payload.usageAmount && payload.usageAmount > 0) {
          try {
            const sourceUnit = payload.usageUnit || item.packageUnit;
            const converted = convertUnit(
              payload.usageAmount,
              sourceUnit,
              item.packageUnit
            );
            const base =
              item.openRemaining !== null
                ? Number(item.openRemaining)
                : Number(item.packageSize);
            nextOpenRemaining = Math.max(0, base - converted).toFixed(2);
          } catch {
            // Abaikan jika konversi gagal saat optimistic
          }
        }
        nextCondition = 'TERBUKA';
      } else {
        const takeQty = Math.abs(payload.quantityDelta || 1);
        nextQty = Math.max(0, currentQty - takeQty);
        if (nextQty === 0) nextCondition = 'HABIS';
      }
      break;
    }

    case 'FINISH_BOTTLE': {
      nextQty = Math.max(0, currentQty - 1);
      nextOpenRemaining = null;
      nextCondition = nextQty === 0 ? 'HABIS' : 'BARU';
      break;
    }

    case 'BORROW': {
      if (!item.isUncountable) {
        const borrowQty = Math.abs(payload.quantityDelta || 1);
        nextQty = Math.max(0, currentQty - borrowQty);
        nextCondition = nextQty === 0 ? 'HABIS' : 'BEKAS';
      }
      break;
    }

    case 'RETURN': {
      if (!item.isUncountable) {
        const returnQty = Math.abs(payload.quantityDelta || 1);
        nextQty = currentQty + returnQty;
        nextCondition = 'BEKAS';
      }
      break;
    }

    case 'TRANSFER': {
      if (payload.toLocationId) {
        nextLocationId = payload.toLocationId;
      }
      break;
    }

    case 'IN': {
      if (item.isUncountable) {
        nextUncountableStatus = payload.uncountableStatus ?? 'TERSEDIA';
        nextCondition = 'BARU';
      } else {
        const addQty = Math.abs(payload.quantityDelta || 1);
        nextQty = currentQty + addQty;
        if (item.conditionStatus === 'HABIS') nextCondition = 'BARU';
      }
      break;
    }

    case 'OPNAME_ADJUST': {
      if (item.isUncountable) {
        nextUncountableStatus = payload.uncountableStatus ?? 'TERSEDIA';
        nextCondition = nextUncountableStatus === 'HABIS' ? 'HABIS' : 'BARU';
      } else {
        nextQty = Math.max(0, currentQty + (payload.quantityDelta ?? 0));
        nextCondition = nextQty === 0 ? 'HABIS' : 'BARU';
      }
      break;
    }
  }

  return {
    ...item,
    locationId: nextLocationId,
    quantity: nextQty.toFixed(2),
    openRemaining: nextOpenRemaining,
    conditionStatus: nextCondition,
    uncountableStatus: nextUncountableStatus,
  };
}

const CATALOG_SYNC_KEY = 'stocklab_last_catalog_sync';
const CATALOG_SYNC_TTL_MS = 5 * 60 * 1000; // 5 menit

export async function syncCatalog(force = true): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return false;
  if (isSyncingCatalog) return false;

  if (!force) {
    const lastSync = Number(window.localStorage.getItem(CATALOG_SYNC_KEY) ?? '0');
    const existingCount = await offlineDb.items.count();
    if (existingCount > 0 && Date.now() - lastSync < CATALOG_SYNC_TTL_MS) {
      window.localStorage.setItem(CATALOG_SYNC_KEY, String(Date.now()));
    return true;
    }
  }

  isSyncingCatalog = true;
  try {
    const res = await fetch('/api/sync/catalog', {
      cache: 'no-store',
    });
    if (!res.ok) return false;

    const data = (await res.json()) as {
      locations: OfflineLocation[];
      items: OfflineItem[];
      myBorrows?: { itemId: string; qty: number }[];
    };

    const pending = await offlineDb.pendingTransactions
      .orderBy('createdAt')
      .toArray();

    const itemMap = new Map<string, OfflineItem>(
      data.items.map((it) => [it.id, it])
    );

    const borrowMap = new Map<string, number>(
      (data.myBorrows ?? []).map((b) => [b.itemId, b.qty])
    );

    // Terapkan ulang mutasi tertunda secara optimistik agar UI tetap konsisten
    for (const tx of pending) {
      if (tx.status === 'FAILED') continue;
      const target = itemMap.get(tx.itemId);
      if (target) {
        itemMap.set(tx.itemId, applyOptimisticItemUpdate(target, tx.payload));
      }
      if (tx.type === 'BORROW') {
        const delta = Math.abs(tx.payload.quantityDelta || 1);
        borrowMap.set(tx.itemId, (borrowMap.get(tx.itemId) ?? 0) + delta);
      } else if (tx.type === 'RETURN') {
        const delta = Math.abs(tx.payload.quantityDelta || 1);
        borrowMap.set(
          tx.itemId,
          Math.max(0, (borrowMap.get(tx.itemId) ?? 0) - delta)
        );
      }
    }

    await offlineDb.transaction(
      'rw',
      offlineDb.locations,
      offlineDb.items,
      offlineDb.myBorrows,
      async () => {
        await offlineDb.locations.clear();
        await offlineDb.locations.bulkPut(data.locations);
        await offlineDb.items.clear();
        await offlineDb.items.bulkPut(Array.from(itemMap.values()));
        await offlineDb.myBorrows.clear();
        const activeBorrows = Array.from(borrowMap.entries())
          .filter(([, qty]) => qty > 0)
          .map(([itemId, qty]) => ({ itemId, qty }));
        if (activeBorrows.length > 0) {
          await offlineDb.myBorrows.bulkPut(activeBorrows);
        }
      }
    );

    window.localStorage.setItem(CATALOG_SYNC_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  } finally {
    isSyncingCatalog = false;
  }
}

export interface SubmitTxResult {
  synced: boolean;
  queued: boolean;
  item: OfflineItem | null;
}

export async function submitTransactionOfflineAware(
  payloadWithoutId: Omit<PendingTransactionPayload, 'clientTxId'>
): Promise<SubmitTxResult> {
  const clientTxId = crypto.randomUUID();
  const payload: PendingTransactionPayload = {
    ...payloadWithoutId,
    clientTxId,
  };

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        const json = await res.json();
        const serverItem = (json.item ?? null) as OfflineItem | null;
        if (serverItem) {
          await offlineDb.items.put(serverItem);
        }
        if (payload.type === 'BORROW' || payload.type === 'RETURN') {
          const curBorrow = await offlineDb.myBorrows.get(payload.itemId);
          const delta = Math.abs(payload.quantityDelta || 1);
          const nextBorrowQty =
            payload.type === 'BORROW'
              ? (curBorrow?.qty ?? 0) + delta
              : Math.max(0, (curBorrow?.qty ?? 0) - delta);
          if (nextBorrowQty > 0) {
            await offlineDb.myBorrows.put({
              itemId: payload.itemId,
              qty: nextBorrowQty,
            });
          } else {
            await offlineDb.myBorrows.delete(payload.itemId);
          }
        }
        return { synced: true, queued: false, item: serverItem };
      }

      if (res.status >= 400 && res.status < 500) {
        const json = await res.json().catch(() => ({}));
        throw new Error(
          json.error ?? 'Transaksi ditolak karena data tidak valid.'
        );
      }
    } catch (err) {
      clearTimeout(timeoutId);
      // Jika error validasi 4xx dari server, lempar agar tidak masuk antrean offline
      if (
        err instanceof Error &&
        err.name !== 'AbortError' &&
        !(err instanceof TypeError)
      ) {
        throw err;
      }
      // Error jaringan / timeout / 5xx -> lanjut ke antrean offline
    }
  }

  await offlineDb.pendingTransactions.put({
    clientTxId,
    itemId: payload.itemId,
    type: payload.type,
    payload,
    status: 'PENDING',
    errorMessage: null,
    createdAt: Date.now(),
  });

  const localItem = await offlineDb.items.get(payload.itemId);
  let updatedLocal: OfflineItem | null = null;
  if (localItem) {
    updatedLocal = applyOptimisticItemUpdate(localItem, payload);
    await offlineDb.items.put(updatedLocal);
  }
  if (payload.type === 'BORROW' || payload.type === 'RETURN') {
    const curBorrow = await offlineDb.myBorrows.get(payload.itemId);
    const delta = Math.abs(payload.quantityDelta || 1);
    const nextBorrowQty =
      payload.type === 'BORROW'
        ? (curBorrow?.qty ?? 0) + delta
        : Math.max(0, (curBorrow?.qty ?? 0) - delta);
    if (nextBorrowQty > 0) {
      await offlineDb.myBorrows.put({
        itemId: payload.itemId,
        qty: nextBorrowQty,
      });
    } else {
      await offlineDb.myBorrows.delete(payload.itemId);
    }
  }

  return { synced: false, queued: true, item: updatedLocal };
}

export interface FlushResult {
  sentCount: number;
  failedCount: number;
  remainingCount: number;
}

export async function flushPendingTransactions(
  includeFailed = false
): Promise<FlushResult> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    const remainingCount = await offlineDb.pendingTransactions.count();
    return { sentCount: 0, failedCount: 0, remainingCount };
  }

  if (isFlushing) {
    const remainingCount = await offlineDb.pendingTransactions.count();
    return { sentCount: 0, failedCount: 0, remainingCount };
  }

  isFlushing = true;
  let sentCount = 0;
  let failedCount = 0;

  try {
    const queue = await offlineDb.pendingTransactions
      .orderBy('createdAt')
      .toArray();

    for (const record of queue) {
      if (!includeFailed && record.status === 'FAILED') {
        continue;
      }

      await offlineDb.pendingTransactions.update(record.clientTxId, {
        status: 'SYNCING',
        errorMessage: null,
      });

      try {
        const res = await fetch('/api/transactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record.payload),
        });

        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json.item) {
            await offlineDb.items.put(json.item as OfflineItem);
          }
          await offlineDb.pendingTransactions.delete(record.clientTxId);
          sentCount++;
          continue;
        }

        if (res.status >= 400 && res.status < 500) {
          const json = await res.json().catch(() => ({}));
          await offlineDb.pendingTransactions.update(record.clientTxId, {
            status: 'FAILED',
            errorMessage:
              json.error ?? 'Transaksi ditolak oleh server (4xx).',
          });
          failedCount++;
          continue;
        }

        // 5xx -> kembalikan ke PENDING dan hentikan flush sementara
        await offlineDb.pendingTransactions.update(record.clientTxId, {
          status: 'PENDING',
        });
        break;
      } catch {
        await offlineDb.pendingTransactions.update(record.clientTxId, {
          status: 'PENDING',
        });
        break;
      }
    }

    if (sentCount > 0) {
      await syncCatalog();
    }

    const remainingCount = await offlineDb.pendingTransactions.count();
    return { sentCount, failedCount, remainingCount };
  } finally {
    isFlushing = false;
  }
}
