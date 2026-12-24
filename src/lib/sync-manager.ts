import {
  offlineDb,
  type OfflineItem,
  type OfflineLocation,
  type PendingTransactionPayload,
  type PendingTransactionRecord,
} from '@/lib/offline-db';
import { convertUnit } from '@/lib/units';

let activeFlush: Promise<FlushResult> | null = null;
let catalogRun: Promise<boolean> | null = null;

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
const CATALOG_SYNC_TTL_MS = 60 * 1000; // data dianggap basi setelah 1 menit
export const CATALOG_SYNCED_EVENT = 'stocklab:synced';
const USER_KEY = 'stocklab_user';

const SEND_TIMEOUT_MS = 15_000; // satu pengiriman transaksi
const SUBMIT_WAIT_MS = 4_000; // lama maksimal tombol "Simpan" menunggu server
const CATALOG_TIMEOUT_MS = 30_000;
const MAX_SERVER_ERRORS = 10;

export interface OfflineUser {
  id: string;
  role: 'ADMIN' | 'RESEARCHER';
}

export function rememberUser(user: OfflineUser) {
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getRememberedUser(): OfflineUser | null {
  try {
    return JSON.parse(window.localStorage.getItem(USER_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function isMine(record: PendingTransactionRecord): boolean {
  const me = getRememberedUser()?.id;
  return !record.userId || !me || record.userId === me;
}

/** Antrean milik akun yang sedang dipakai, urut dari yang paling lama. */
export async function listMyPending(): Promise<PendingTransactionRecord[]> {
  const all = await offlineDb.pendingTransactions.orderBy('createdAt').toArray();
  return all.filter(isMine);
}

async function applyBorrowDelta(payload: PendingTransactionPayload) {
  if (payload.type !== 'BORROW' && payload.type !== 'RETURN') return;
  const current = (await offlineDb.myBorrows.get(payload.itemId))?.qty ?? 0;
  const delta = Math.abs(payload.quantityDelta || 1);
  const next = current + (payload.type === 'BORROW' ? delta : -delta);
  if (next > 0) {
    await offlineDb.myBorrows.put({ itemId: payload.itemId, qty: next });
  } else {
    await offlineDb.myBorrows.delete(payload.itemId);
  }
}

export function getLastSyncTime(): number {
  return Number(window.localStorage.getItem(CATALOG_SYNC_KEY) ?? '0');
}

export async function syncCatalog(force = true): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return false;

  if (!force) {
    const existingCount = await offlineDb.items.count();
    if (existingCount > 0 && Date.now() - getLastSyncTime() < CATALOG_SYNC_TTL_MS) {
      return true;
    }
  }

  if (catalogRun) {
    const ok = await catalogRun;
    // Sinkron paksa diulang: yang sedang berjalan bisa memuat data lama.
    if (!force) return ok;
  }
  catalogRun ??= fetchCatalog().finally(() => {
    catalogRun = null;
  });
  return catalogRun;
}

async function fetchCatalog(): Promise<boolean> {
  try {
    const res = await fetch('/api/sync/catalog', {
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    });
    if (!res.ok) return false;

    const data = (await res.json()) as {
      locations: OfflineLocation[];
      items: OfflineItem[];
      myBorrows?: { itemId: string; qty: number }[];
    };

    await offlineDb.transaction(
      'rw',
      offlineDb.locations,
      offlineDb.items,
      offlineDb.myBorrows,
      offlineDb.pendingTransactions,
      async () => {
        const itemMap = new Map(data.items.map((it) => [it.id, it]));
        await offlineDb.myBorrows.clear();
        await offlineDb.myBorrows.bulkPut(
          (data.myBorrows ?? []).filter((b) => b.qty > 0)
        );

        // Terapkan ulang mutasi tertunda secara optimistik agar UI tetap konsisten
        for (const tx of await listMyPending()) {
          if (tx.status === 'FAILED') continue;
          const target = itemMap.get(tx.itemId);
          if (target) {
            itemMap.set(tx.itemId, applyOptimisticItemUpdate(target, tx.payload));
          }
          await applyBorrowDelta(tx.payload);
        }

        await offlineDb.locations.clear();
        await offlineDb.locations.bulkPut(data.locations);
        await offlineDb.items.clear();
        await offlineDb.items.bulkPut(Array.from(itemMap.values()));
      }
    );

    window.localStorage.setItem(CATALOG_SYNC_KEY, String(Date.now()));
    window.dispatchEvent(new Event(CATALOG_SYNCED_EVENT));
    return true;
  } catch {
    return false;
  }
}

type SendResult =
  | { kind: 'ok'; item: OfflineItem | null }
  | { kind: 'rejected'; message: string } // ditolak server, tidak akan berhasil jika diulang
  | { kind: 'auth' } // perlu login (lagi); data disimpan
  | { kind: 'server' } // error 5xx
  | { kind: 'network' }; // putus, timeout, atau balasan bukan dari server kita

async function send(payload: PendingTransactionPayload): Promise<SendResult> {
  try {
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      // Pengalihan ke halaman login tidak boleh dianggap berhasil.
      redirect: 'manual',
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (res.type === 'opaqueredirect' || res.status === 401) {
      return { kind: 'auth' };
    }
    const json = await res.json().catch(() => null);
    if (json?.code === 'OWNER_MISMATCH') return { kind: 'auth' };
    if (res.status >= 500) return { kind: 'server' };
    // Hanya balasan JSON dari API kita yang dipercaya (bukan halaman Wi-Fi/proxy).
    if (res.ok && json?.data) return { kind: 'ok', item: json.item ?? null };
    const retryable = [408, 425, 429].includes(res.status);
    if (res.status >= 400 && !retryable && json?.error) {
      return { kind: 'rejected', message: json.error };
    }
    return { kind: 'network' };
  } catch {
    return { kind: 'network' };
  }
}

export interface FlushResult {
  sentCount: number;
  failedCount: number;
  remainingCount: number;
  needsLogin: boolean;
}

async function runFlush(): Promise<FlushResult> {
  let sentCount = 0;
  let failedCount = 0;
  let needsLogin = false;
  const tried = new Set<string>();

  // Antrean dibaca ulang tiap putaran agar transaksi yang baru masuk ikut terkirim.
  while (navigator.onLine) {
    const record = (await listMyPending()).find(
      (r) => r.status !== 'FAILED' && !tried.has(r.clientTxId)
    );
    if (!record) break;
    const id = record.clientTxId;
    tried.add(id);
    await offlineDb.pendingTransactions.update(id, { status: 'SYNCING' });

    const result = await send(record.payload);

    if (result.kind === 'ok') {
      await offlineDb.transaction(
        'rw',
        offlineDb.items,
        offlineDb.pendingTransactions,
        async () => {
          await offlineDb.pendingTransactions.delete(id);
          if (!result.item) return;
          let item = result.item;
          for (const later of await listMyPending()) {
            if (later.itemId === item.id && later.status !== 'FAILED') {
              item = applyOptimisticItemUpdate(item, later.payload);
            }
          }
          await offlineDb.items.put(item);
        }
      );
      sentCount++;
      continue;
    }

    if (result.kind === 'rejected') {
      await offlineDb.pendingTransactions.update(id, {
        status: 'FAILED',
        errorMessage: result.message,
      });
      failedCount++;
      continue;
    }

    const attempts = (record.attempts ?? 0) + (result.kind === 'server' ? 1 : 0);
    const giveUp = attempts >= MAX_SERVER_ERRORS;
    await offlineDb.pendingTransactions.update(id, {
      status: giveUp ? 'FAILED' : 'PENDING',
      errorMessage: giveUp ? 'Server terus mengalami error. Hubungi Admin.' : null,
      attempts,
    });
    needsLogin = result.kind === 'auth';
    break; // jaga urutan; coba lagi nanti
  }

  // Samakan stok lokal dengan server, tanpa membuat pemanggil menunggu.
  if (sentCount > 0 || failedCount > 0) void syncCatalog();

  const remainingCount = (await listMyPending()).length;
  return { sentCount, failedCount, remainingCount, needsLogin };
}

export function flushPendingTransactions(): Promise<FlushResult> {
  activeFlush ??= (
    // Web Locks mencegah dua tab mengirim antrean yang sama bersamaan.
    navigator.locks
      ? (async (): Promise<FlushResult> => await navigator.locks.request('stocklab-flush', runFlush))()
      : runFlush()
  ).finally(() => {
    activeFlush = null;
  });
  return activeFlush;
}

export async function retryTransaction(clientTxId: string) {
  await offlineDb.pendingTransactions.update(clientTxId, {
    status: 'PENDING',
    errorMessage: null,
    attempts: 0,
  });
  return flushPendingTransactions();
}

export async function discardTransaction(clientTxId: string) {
  await offlineDb.pendingTransactions.delete(clientTxId);
  void syncCatalog();
}

export interface SubmitTxResult {
  synced: boolean;
  queued: boolean;
  item: OfflineItem | null;
}

export async function submitTransactionOfflineAware(
  input: Omit<PendingTransactionPayload, 'clientTxId'>
): Promise<SubmitTxResult> {
  const clientTxId = crypto.randomUUID();
  const userId = getRememberedUser()?.id;
  const payload: PendingTransactionPayload = {
    ...input,
    clientTxId,
    userId,
    occurredAt: new Date().toISOString(),
  };

  // 1. Simpan di HP DULU, supaya tidak hilang walau aplikasi ditutup saat mengirim.
  const previous = await offlineDb.transaction(
    'rw',
    offlineDb.items,
    offlineDb.myBorrows,
    offlineDb.pendingTransactions,
    async () => {
      const item = await offlineDb.items.get(payload.itemId);
      const borrow = await offlineDb.myBorrows.get(payload.itemId);
      await offlineDb.pendingTransactions.put({
        clientTxId,
        itemId: payload.itemId,
        type: payload.type,
        payload,
        userId,
        status: 'PENDING',
        errorMessage: null,
        createdAt: Date.now(),
      });
      if (item) {
        await offlineDb.items.put(applyOptimisticItemUpdate(item, payload));
      }
      await applyBorrowDelta(payload);
      return { item, borrow };
    }
  );

  // 2. Coba kirim, tetapi jangan menahan pengguna terlalu lama.
  if (navigator.onLine) {
    await Promise.race([
      flushPendingTransactions(),
      new Promise((resolve) => setTimeout(resolve, SUBMIT_WAIT_MS)),
    ]);
  }

  const record = await offlineDb.pendingTransactions.get(clientTxId);
  if (record?.status === 'FAILED') {
    // Ditolak saat pengguna masih melihat layar: batalkan dan beri tahu alasannya.
    await offlineDb.pendingTransactions.delete(clientTxId);
    if (previous.item) await offlineDb.items.put(previous.item);
    if (previous.borrow) await offlineDb.myBorrows.put(previous.borrow);
    else await offlineDb.myBorrows.delete(payload.itemId);
    void syncCatalog();
    throw new Error(record.errorMessage ?? 'Transaksi ditolak server.');
  }

  const item = (await offlineDb.items.get(payload.itemId)) ?? null;
  return { synced: !record, queued: Boolean(record), item };
}
