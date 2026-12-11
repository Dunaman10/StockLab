import { relations } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ==================== ENUMS ====================

export const userRoleEnum = pgEnum('user_role', ['ADMIN', 'RESEARCHER']);

export const locationTypeEnum = pgEnum('location_type', ['CABINET', 'DRAWER']);

export const itemCategoryEnum = pgEnum('item_category', [
  'CONSUMABLE',
  'RETURNABLE',
]);

export const conditionStatusEnum = pgEnum('condition_status', [
  'BARU',
  'TERBUKA',
  'BEKAS',
  'HABIS',
]);

export const uncountableStatusEnum = pgEnum('uncountable_status', [
  'TERSEDIA',
  'SEDIKIT',
  'HABIS',
]);

export const txTypeEnum = pgEnum('tx_type', [
  'IN',
  'OUT_USE',
  'BORROW',
  'RETURN',
  'OPEN_BOTTLE',
  'FINISH_BOTTLE',
  'TRANSFER',
  'OPNAME_ADJUST',
]);

// ==================== TABLES ====================

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(), // Mengacu ke auth.users.id di Supabase
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  role: userRoleEnum('role').default('RESEARCHER').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const locations = pgTable(
  'locations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    type: locationTypeEnum('type').notNull(),
    parentId: uuid('parent_id').references((): AnyPgColumn => locations.id, {
      onDelete: 'set null',
    }),
    qrCode: varchar('qr_code', { length: 128 }).notNull().unique(),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('locations_parent_id_idx').on(table.parentId)]
);

export const items = pgTable(
  'items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .references(() => locations.id, { onDelete: 'restrict' })
      .notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    category: itemCategoryEnum('category').default('CONSUMABLE').notNull(),
    quantity: numeric('quantity', { precision: 12, scale: 2 })
      .default('0')
      .notNull(),
    unit: varchar('unit', { length: 64 }).default('pcs').notNull(),
    packageSize: numeric('package_size', { precision: 12, scale: 2 }),
    packageUnit: varchar('package_unit', { length: 32 }),
    openRemaining: numeric('open_remaining', { precision: 12, scale: 2 }),
    conditionStatus: conditionStatusEnum('condition_status')
      .default('BARU')
      .notNull(),
    isUncountable: boolean('is_uncountable').default(false).notNull(),
    uncountableStatus: uncountableStatusEnum('uncountable_status'),
    ownerLabel: varchar('owner_label', { length: 128 })
      .default('Umum Lab')
      .notNull(),
    minStock: numeric('min_stock', { precision: 12, scale: 2 })
      .default('1')
      .notNull(),
    notes: text('notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('items_location_id_idx').on(table.locationId),
    index('items_name_idx').on(table.name),
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientTxId: uuid('client_tx_id').unique(),
    itemId: uuid('item_id')
      .references(() => items.id, { onDelete: 'restrict' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    type: txTypeEnum('type').notNull(),
    quantityDelta: numeric('quantity_delta', { precision: 12, scale: 2 })
      .default('0')
      .notNull(),
    usageAmount: numeric('usage_amount', { precision: 12, scale: 2 }),
    usageUnit: varchar('usage_unit', { length: 32 }),
    fromLocationId: uuid('from_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    toLocationId: uuid('to_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    researchActivity: text('research_activity'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('transactions_item_id_idx').on(table.itemId),
    index('transactions_user_id_idx').on(table.userId),
    index('transactions_created_at_idx').on(table.createdAt),
    index('transactions_type_idx').on(table.type),
  ]
);

// ==================== RELATIONS ====================

export const profilesRelations = relations(profiles, ({ many }) => ({
  transactions: many(transactions),
}));

export const locationsRelations = relations(locations, ({ one, many }) => ({
  parent: one(locations, {
    fields: [locations.parentId],
    references: [locations.id],
    relationName: 'location_hierarchy',
  }),
  children: many(locations, {
    relationName: 'location_hierarchy',
  }),
  items: many(items),
  outgoingTransactions: many(transactions, {
    relationName: 'tx_from_location',
  }),
  incomingTransactions: many(transactions, {
    relationName: 'tx_to_location',
  }),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  location: one(locations, {
    fields: [items.locationId],
    references: [locations.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  item: one(items, {
    fields: [transactions.itemId],
    references: [items.id],
  }),
  user: one(profiles, {
    fields: [transactions.userId],
    references: [profiles.id],
  }),
  fromLocation: one(locations, {
    fields: [transactions.fromLocationId],
    references: [locations.id],
    relationName: 'tx_from_location',
  }),
  toLocation: one(locations, {
    fields: [transactions.toLocationId],
    references: [locations.id],
    relationName: 'tx_to_location',
  }),
}));

// ==================== TYPES ====================

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;

export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;

export type InventoryTransaction = typeof transactions.$inferSelect;
export type NewInventoryTransaction = typeof transactions.$inferInsert;
