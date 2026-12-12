import Dexie, { type Table } from 'dexie';

export interface OfflineLocation {
  id: string;
  name: string;
  type: 'CABINET' | 'DRAWER';
  parentId: string | null;
  qrCode: string;
  description: string | null;
}

export interface OfflineItem {
  id: string;
  locationId: string;
  name: string;
  category: 'CONSUMABLE' | 'RETURNABLE';
  quantity: string;
  unit: string;
  packageSize: string | null;
  packageUnit: string | null;
  openRemaining: string | null;
  conditionStatus: 'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS';
  isUncountable: boolean;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
  ownerLabel: string;
  minStock: string;
  notes: string | null;
}

export interface PendingTransactionPayload {
  clientTxId: string;
  itemId: string;
  type:
    | 'IN'
    | 'OUT_USE'
    | 'BORROW'
    | 'RETURN'
    | 'OPEN_BOTTLE'
    | 'FINISH_BOTTLE'
    | 'TRANSFER'
    | 'OPNAME_ADJUST';
  quantityDelta?: number;
  usageAmount?: number | null;
  usageUnit?: string | null;
  toLocationId?: string | null;
  uncountableStatus?: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
  researchActivity?: string | null;
  notes?: string | null;
}

export interface PendingTransactionRecord {
  clientTxId: string;
  itemId: string;
  type: PendingTransactionPayload['type'];
  payload: PendingTransactionPayload;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
  errorMessage: string | null;
  createdAt: number;
}

export interface OfflineBorrowRecord {
  itemId: string;
  qty: number;
}

class StockLabOfflineDB extends Dexie {
  locations!: Table<OfflineLocation, string>;
  items!: Table<OfflineItem, string>;
  pendingTransactions!: Table<PendingTransactionRecord, string>;
  myBorrows!: Table<OfflineBorrowRecord, string>;

  constructor() {
    super('StockLabOfflineDB');
    this.version(1).stores({
      locations: 'id, qrCode, parentId, type',
      items: 'id, locationId, name, ownerLabel, conditionStatus',
      pendingTransactions:
        'clientTxId, itemId, type, status, createdAt',
    });
    this.version(2).stores({
      locations: 'id, qrCode, parentId, type',
      items: 'id, locationId, name, ownerLabel, conditionStatus',
      pendingTransactions:
        'clientTxId, itemId, type, status, createdAt',
      myBorrows: 'itemId',
    });
  }
}

export const offlineDb = new StockLabOfflineDB();
