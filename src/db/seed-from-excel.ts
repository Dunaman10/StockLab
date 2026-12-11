import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { and, eq } from 'drizzle-orm';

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

// ==================== TYPES ====================

type ConditionStatus = 'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS';
type UncountableStatus = 'TERSEDIA' | 'SEDIKIT' | 'HABIS';
type ItemCategory = 'CONSUMABLE' | 'RETURNABLE';

interface CabinetSeed {
  qrCode: string;
  name: string;
  description: string;
}

interface ParsedItem {
  cabinetQrCode: string;
  sheetName: string;
  rowNumber: number;
  name: string;
  category: ItemCategory;
  quantity: string;
  unit: string;
  packageSize: string | null;
  packageUnit: string | null;
  conditionStatus: ConditionStatus;
  isUncountable: boolean;
  uncountableStatus: UncountableStatus | null;
  ownerLabel: string;
  minStock: string;
  notes: string | null;
}

interface AttentionRow {
  sheet: string;
  row: number;
  name: string;
  reason: string;
}

// ==================== CONSTANTS ====================

const CABINET_SEEDS: CabinetSeed[] = [
  ...Array.from({ length: 12 }, (_, idx) => {
    const num = idx + 1;
    const padded = String(num).padStart(2, '0');
    return {
      qrCode: `LM-${padded}`,
      name: `Lemari ${num}`,
      description: `Lemari penyimpanan laboratorium ${num}`,
    };
  }),
  {
    qrCode: 'LM-BUKU',
    name: 'Lemari Buku',
    description: 'Lemari buku dan perlengkapan umum laboratorium',
  },
];

const RETURNABLE_KEYWORDS = [
  'thermometer',
  'ampemeter',
  'amperemeter',
  'voltmeter',
  'tang potong',
  'tang ',
  'kunci pas',
  'vacuumpump',
  'vacuum pump',
  'heater',
  'blower',
  'air brush',
  'airbrush',
  'mortar',
  'ayakan',
  'jangka sorong',
  'multimeter',
  'timbangan',
  'neraca',
  'hotplate',
  'stirrer',
  'mesin bor',
  'gerinda',
];

const UNIT_ALIASES: Record<string, string> = {
  pcs: 'pcs',
  pc: 'pcs',
  buah: 'buah',
  bh: 'buah',
  bok: 'box',
  box: 'box',
  boks: 'box',
  pack: 'pack',
  pak: 'pack',
  dus: 'dus',
  botol: 'botol',
  btl: 'botol',
  kardus: 'kardus',
  pasang: 'pasang',
  pouch: 'pouch',
  roll: 'roll',
  rol: 'roll',
  set: 'set',
  lembar: 'lembar',
  lbr: 'lembar',
  unit: 'unit',
};

// ==================== HELPERS ====================

function getCellString(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((part) => part.text ?? '')
        .join('')
        .trim();
    }
    if ('result' in val) {
      return String(val.result ?? '').trim();
    }
    if ('text' in val) {
      return String(val.text ?? '').trim();
    }
    return '';
  }
  return String(val).trim();
}

function mapSheetToCabinetQr(sheetName: string): {
  qrCode: string;
  isChemical: boolean;
  isPakHubby: boolean;
} {
  const normalized = sheetName.trim().toLowerCase();

  if (normalized === 'pak hubby') {
    return { qrCode: 'LM-04', isChemical: false, isPakHubby: true };
  }

  if (normalized === 'lemari buku') {
    return { qrCode: 'LM-BUKU', isChemical: false, isPakHubby: false };
  }

  const match = normalized.match(/^lemari\s*(\d+)$/);
  if (match) {
    const num = Number(match[1]);
    const qrCode = `LM-${String(num).padStart(2, '0')}`;
    const isChemical = num === 1 || num === 6;
    return { qrCode, isChemical, isPakHubby: false };
  }

  throw new Error(`Nama sheet tidak dikenali: "${sheetName}"`);
}

function normalizeUnit(rawUnit: string): string {
  const cleaned = rawUnit.trim().toLowerCase().replace(/\.$/, '');
  if (!cleaned) return 'pcs';
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

function parsePackageSpec(rawSpec: string): {
  packageSize: string | null;
  packageUnit: string | null;
} {
  const cleaned = rawSpec.trim().replace(',', '.');
  if (!cleaned) return { packageSize: null, packageUnit: null };

  const match = cleaned.match(
    /^(\d+(?:\.\d+)?)\s*(gr|gram|g|kg|ml|liter|l)\b/i
  );
  if (!match) {
    return { packageSize: null, packageUnit: null };
  }

  const size = Number(match[1]).toFixed(2);
  const rawUnit = match[2].toLowerCase();

  let packageUnit: string;
  if (rawUnit === 'gr' || rawUnit === 'gram' || rawUnit === 'g') {
    packageUnit = 'g';
  } else if (rawUnit === 'kg') {
    packageUnit = 'kg';
  } else if (rawUnit === 'ml') {
    packageUnit = 'ml';
  } else {
    packageUnit = 'L';
  }

  return { packageSize: size, packageUnit };
}

function parseQuantityAndUnit(rawJumlah: string): {
  quantity: number;
  unit: string;
  isUncountable: boolean;
  parsedOk: boolean;
} {
  const cleaned = rawJumlah.trim();
  if (!cleaned) {
    return { quantity: 0, unit: 'pcs', isUncountable: false, parsedOk: false };
  }

  if (/^banyak$/i.test(cleaned)) {
    return { quantity: 0, unit: 'pcs', isUncountable: true, parsedOk: true };
  }

  const normalizedNum = cleaned.replace(',', '.');
  const match = normalizedNum.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (match) {
    const qty = Number(match[1]);
    const unitPart = match[2].trim();
    return {
      quantity: Number.isFinite(qty) ? qty : 0,
      unit: normalizeUnit(unitPart),
      isUncountable: false,
      parsedOk: true,
    };
  }

  return { quantity: 0, unit: 'pcs', isUncountable: false, parsedOk: false };
}

function detectCategory(itemName: string): ItemCategory {
  const lower = itemName.toLowerCase();
  for (const kw of RETURNABLE_KEYWORDS) {
    if (lower.includes(kw)) {
      return 'RETURNABLE';
    }
  }
  return 'CONSUMABLE';
}

function detectCondition(
  notesText: string,
  isPakHubby: boolean
): ConditionStatus {
  const lower = notesText.toLowerCase();

  if (
    lower.includes('habis') ||
    lower.includes('tidak ada dilemari') ||
    lower.includes('tidak ada di lemari')
  ) {
    return 'HABIS';
  }

  if (isPakHubby) {
    if (lower.includes('tidak baru')) return 'TERBUKA';
    if (lower.includes('baru')) return 'BARU';
  }

  if (lower.includes('bekas pakai') || lower.includes('bekas')) {
    return 'BEKAS';
  }

  if (
    lower.includes('sudah dibuka') ||
    lower.includes('sudah dipakai') ||
    lower.includes('sudah digunakan')
  ) {
    return 'TERBUKA';
  }

  return 'BARU';
}

// ==================== PARSER ====================

async function parseExcelFile(filePath: string): Promise<{
  items: ParsedItem[];
  attentionRows: AttentionRow[];
}> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const parsedItems: ParsedItem[] = [];
  const attentionRows: AttentionRow[] = [];

  for (const worksheet of workbook.worksheets) {
    const { qrCode, isChemical, isPakHubby } = mapSheetToCabinetQr(
      worksheet.name
    );

    // Data dimulai dari baris 3 (baris 1-2 adalah header)
    for (let r = 3; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const name = getCellString(row.getCell(2));
      if (!name) continue;

      let quantityNum = 0;
      let unit = 'pcs';
      let packageSize: string | null = null;
      let packageUnit: string | null = null;
      let isUncountable = false;
      let notesParts: string[] = [];

      if (isChemical) {
        const volRaw = getCellString(row.getCell(3));
        const satuanRaw = getCellString(row.getCell(4));
        const ketRaw = getCellString(row.getCell(5));
        const note1 = getCellString(row.getCell(6));
        const note2 = getCellString(row.getCell(7));

        unit = 'botol';
        const parsedVol = parseQuantityAndUnit(volRaw || '1');
        quantityNum = parsedVol.quantity;
        if (!parsedVol.parsedOk && volRaw) {
          attentionRows.push({
            sheet: worksheet.name,
            row: r,
            name,
            reason: `Volume tidak standar: "${volRaw}"`,
          });
        }

        const spec = parsePackageSpec(satuanRaw);
        packageSize = spec.packageSize;
        packageUnit = spec.packageUnit;
        if (satuanRaw && !spec.packageSize) {
          notesParts.push(`Kemasan: ${satuanRaw}`);
          attentionRows.push({
            sheet: worksheet.name,
            row: r,
            name,
            reason: `Format kemasan unik: "${satuanRaw}"`,
          });
        }

        notesParts = [
          ...notesParts,
          ...[ketRaw, note1, note2].filter((s) => s.length > 0),
        ];
      } else if (isPakHubby) {
        const jumlahRaw = getCellString(row.getCell(3));
        const ketRaw = getCellString(row.getCell(4));

        const parsedQty = parseQuantityAndUnit(jumlahRaw);
        quantityNum = parsedQty.quantity;
        unit = parsedQty.unit;
        isUncountable = parsedQty.isUncountable;

        if (!parsedQty.parsedOk && jumlahRaw) {
          attentionRows.push({
            sheet: worksheet.name,
            row: r,
            name,
            reason: `Jumlah tidak standar: "${jumlahRaw}"`,
          });
        }

        if (ketRaw) notesParts.push(ketRaw);
      } else {
        const jumlahRaw = getCellString(row.getCell(3));
        const ketRaw = getCellString(row.getCell(5));

        const parsedQty = parseQuantityAndUnit(jumlahRaw);
        quantityNum = parsedQty.quantity;
        unit = parsedQty.unit;
        isUncountable = parsedQty.isUncountable;

        if (!parsedQty.parsedOk && jumlahRaw) {
          attentionRows.push({
            sheet: worksheet.name,
            row: r,
            name,
            reason: `Jumlah tidak standar: "${jumlahRaw}"`,
          });
        }

        if (ketRaw) notesParts.push(ketRaw);
      }

      const combinedNotes = notesParts.join(' | ');
      const conditionStatus = detectCondition(combinedNotes, isPakHubby);

      if (conditionStatus === 'HABIS') {
        quantityNum = 0;
      }

      const uncountableStatus: UncountableStatus | null = isUncountable
        ? conditionStatus === 'HABIS'
          ? 'HABIS'
          : 'TERSEDIA'
        : null;

      parsedItems.push({
        cabinetQrCode: qrCode,
        sheetName: worksheet.name,
        rowNumber: r,
        name,
        category: detectCategory(name),
        quantity: quantityNum.toFixed(2),
        unit,
        packageSize,
        packageUnit,
        conditionStatus,
        isUncountable,
        uncountableStatus,
        ownerLabel: isPakHubby ? 'Pak Hubby' : 'Umum Lab',
        minStock: isUncountable ? '0.00' : '1.00',
        notes: combinedNotes || null,
      });
    }
  }

  return { items: parsedItems, attentionRows };
}

// ==================== MAIN ====================

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const excelPath = path.resolve(
    process.cwd(),
    'docs/List Alat & Bahan Laboratorium bu Eni.xlsx'
  );

  if (!fs.existsSync(excelPath)) {
    console.error(`❌ File Excel tidak ditemukan: ${excelPath}`);
    process.exit(1);
  }

  console.log(
    `📊 Membaca file Excel: ${path.basename(excelPath)}${isDryRun ? ' [MODE DRY-RUN]' : ''}...`
  );

  const { items: parsedItems, attentionRows } = await parseExcelFile(excelPath);

  const uncountableCount = parsedItems.filter((i) => i.isUncountable).length;
  const returnableCount = parsedItems.filter(
    (i) => i.category === 'RETURNABLE'
  ).length;
  const habisCount = parsedItems.filter(
    (i) => i.conditionStatus === 'HABIS'
  ).length;
  const terbukaCount = parsedItems.filter(
    (i) => i.conditionStatus === 'TERBUKA' || i.conditionStatus === 'BEKAS'
  ).length;
  const pakHubbyCount = parsedItems.filter(
    (i) => i.ownerLabel === 'Pak Hubby'
  ).length;

  let insertedCount = 0;
  let updatedCount = 0;

  if (!isDryRun) {
    if (!process.env.DATABASE_URL) {
      console.error('❌ DATABASE_URL belum dikonfigurasi di .env.local');
      process.exit(1);
    }

    const { db } = await import('./index');
    const { locations, items } = await import('./schema');

    console.log('💾 Menyimpan data lokasi dan barang ke Supabase...');

    await db.transaction(async (tx) => {
      const locationMap = new Map<string, string>();

      for (const cab of CABINET_SEEDS) {
        const [loc] = await tx
          .insert(locations)
          .values({
            name: cab.name,
            type: 'CABINET',
            parentId: null,
            qrCode: cab.qrCode,
            description: cab.description,
          })
          .onConflictDoUpdate({
            target: locations.qrCode,
            set: {
              name: cab.name,
              description: cab.description,
            },
          })
          .returning({ id: locations.id, qrCode: locations.qrCode });

        locationMap.set(loc.qrCode, loc.id);
      }

      for (const item of parsedItems) {
        const locationId = locationMap.get(item.cabinetQrCode);
        if (!locationId) {
          throw new Error(
            `Lokasi tidak ditemukan untuk QR: ${item.cabinetQrCode}`
          );
        }

        const existing = await tx.query.items.findFirst({
          where: and(
            eq(items.locationId, locationId),
            eq(items.name, item.name),
            eq(items.ownerLabel, item.ownerLabel)
          ),
        });

        if (existing) {
          await tx
            .update(items)
            .set({
              category: item.category,
              quantity: item.quantity,
              unit: item.unit,
              packageSize: item.packageSize,
              packageUnit: item.packageUnit,
              conditionStatus: item.conditionStatus,
              isUncountable: item.isUncountable,
              uncountableStatus: item.uncountableStatus,
              minStock: item.minStock,
              notes: item.notes,
              updatedAt: new Date(),
            })
            .where(eq(items.id, existing.id));
          updatedCount++;
        } else {
          await tx.insert(items).values({
            locationId,
            name: item.name,
            category: item.category,
            quantity: item.quantity,
            unit: item.unit,
            packageSize: item.packageSize,
            packageUnit: item.packageUnit,
            conditionStatus: item.conditionStatus,
            isUncountable: item.isUncountable,
            uncountableStatus: item.uncountableStatus,
            ownerLabel: item.ownerLabel,
            minStock: item.minStock,
            notes: item.notes,
          });
          insertedCount++;
        }
      }
    });
  }

  console.log('\n================ RINGKASAN SEEDING EXCEL ================');
  console.log(`Total Lemari (CABINET)    : ${CABINET_SEEDS.length}`);
  console.log(`Total Item Ter-parse      : ${parsedItems.length}`);
  console.log(`  - Milik Umum Lab        : ${parsedItems.length - pakHubbyCount}`);
  console.log(`  - Milik Pak Hubby (LM-04): ${pakHubbyCount}`);
  console.log(`  - Kategori CONSUMABLE   : ${parsedItems.length - returnableCount}`);
  console.log(`  - Kategori RETURNABLE   : ${returnableCount}`);
  console.log(`  - Item Uncountable      : ${uncountableCount}`);
  console.log(`  - Status HABIS          : ${habisCount}`);
  console.log(`  - Status TERBUKA/BEKAS  : ${terbukaCount}`);
  if (!isDryRun) {
    console.log(`Database Insert Baru      : ${insertedCount}`);
    console.log(`Database Update (Idemp.)  : ${updatedCount}`);
  } else {
    console.log('Status DB                 : Dry-run (tidak menulis ke database)');
  }
  console.log('=========================================================\n');

  if (attentionRows.length > 0) {
    console.log(`⚠️  Baris yang butuh perhatian (${attentionRows.length}):`);
    for (const row of attentionRows) {
      console.log(
        `  - [${row.sheet} #${row.row}] ${row.name} -> ${row.reason}`
      );
    }
  } else {
    console.log('✅ Tidak ada baris bermasalah.');
  }

  console.log(
    '\n💡 Untuk seeding akun Admin & Periset default, jalankan: npm run seed:users'
  );

  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Gagal menjalankan seeding Excel:', err);
  process.exit(1);
});
