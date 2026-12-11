import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
import dayjs from 'dayjs';
import ExcelJS from 'exceljs';
import { and, asc, count, desc, eq, gte, lt } from 'drizzle-orm';
import { db } from '@/db';
import { items, locations, profiles, transactions } from '@/db/schema';
import { getCurrentProfile } from '@/lib/auth';

const TX_LABELS: Record<string, string> = {
  IN: 'Restok',
  OUT_USE: 'Ambil',
  OPEN_BOTTLE: 'Buka Kemasan',
  FINISH_BOTTLE: 'Botol Habis',
  BORROW: 'Pinjam',
  RETURN: 'Kembali',
  TRANSFER: 'Pindah Lokasi',
  OPNAME_ADJUST: 'Stock Opname',
};

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Sheet';
}

function applyThinBorder(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFD0D7DE' } },
    left: { style: 'thin', color: { argb: 'FFD0D7DE' } },
    bottom: { style: 'thin', color: { argb: 'FFD0D7DE' } },
    right: { style: 'thin', color: { argb: 'FFD0D7DE' } },
  };
}

function autoFitColumns(sheet: ExcelJS.Worksheet, minWidth = 10, maxWidth = 44) {
  sheet.columns.forEach((column) => {
    if (!column || typeof column.eachCell !== 'function') return;
    let maxLen = minWidth;
    column.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
      // Lewati baris judul kop (baris 1-2) agar tidak melebarkan kolom pertama berlebihan
      if (rowNumber <= 2) return;
      const val = cell.value;
      const str =
        val === null || val === undefined
          ? ''
          : typeof val === 'object' && 'formula' in val
            ? String(val.result ?? '')
            : String(val);
      if (str.length + 3 > maxLen) {
        maxLen = str.length + 3;
      }
    });
    column.width = Math.min(maxLen, maxWidth);
  });
}

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }
  if (profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Hanya Admin Lab yang dapat mengunduh rekap Excel.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get('month') || dayjs().format('YYYY-MM');
  const isPreview = searchParams.get('preview') === '1';

  const parsedMonth = dayjs(`${monthParam}-01`);
  if (!parsedMonth.isValid()) {
    return NextResponse.json(
      { error: 'Format bulan tidak valid (gunakan YYYY-MM).' },
      { status: 400 }
    );
  }

  const startOfMonth = parsedMonth.startOf('month').toDate();
  const startOfNextMonth = parsedMonth.add(1, 'month').startOf('month').toDate();
  const periodLabel = parsedMonth.format('MMMM YYYY');
  const fileMonth = parsedMonth.format('YYYY-MM');

  if (isPreview) {
    const [txCountRes, itemCountRes, cabCountRes] = await Promise.all([
      db
        .select({ total: count() })
        .from(transactions)
        .where(
          and(
            gte(transactions.createdAt, startOfMonth),
            lt(transactions.createdAt, startOfNextMonth)
          )
        ),
      db.select({ total: count() }).from(items),
      db
        .select({ total: count() })
        .from(locations)
        .where(eq(locations.type, 'CABINET')),
    ]);

    return NextResponse.json({
      month: fileMonth,
      periodLabel,
      totalTransactions: Number(txCountRes[0]?.total ?? 0),
      totalItems: Number(itemCountRes[0]?.total ?? 0),
      totalCabinets: Number(cabCountRes[0]?.total ?? 0),
    });
  }

  const [allLocations, allItems, monthlyTxs, latestItemTxs] = await Promise.all([
    db
      .select()
      .from(locations)
      .orderBy(asc(locations.qrCode), asc(locations.name)),
    db.select().from(items).orderBy(asc(items.name)),
    db
      .select({
        id: transactions.id,
        type: transactions.type,
        quantityDelta: transactions.quantityDelta,
        usageAmount: transactions.usageAmount,
        usageUnit: transactions.usageUnit,
        researchActivity: transactions.researchActivity,
        notes: transactions.notes,
        createdAt: transactions.createdAt,
        itemName: items.name,
        itemUnit: items.unit,
        locationId: items.locationId,
        userName: profiles.fullName,
      })
      .from(transactions)
      .innerJoin(items, eq(transactions.itemId, items.id))
      .innerJoin(profiles, eq(transactions.userId, profiles.id))
      .where(
        and(
          gte(transactions.createdAt, startOfMonth),
          lt(transactions.createdAt, startOfNextMonth)
        )
      )
      .orderBy(asc(transactions.createdAt)),
    db
      .select({
        itemId: transactions.itemId,
        type: transactions.type,
        researchActivity: transactions.researchActivity,
        notes: transactions.notes,
        createdAt: transactions.createdAt,
        userName: profiles.fullName,
      })
      .from(transactions)
      .innerJoin(profiles, eq(transactions.userId, profiles.id))
      .orderBy(desc(transactions.createdAt)),
  ]);

  const locById = new Map(allLocations.map((l) => [l.id, l]));
  const cabinets = allLocations.filter((l) => l.type === 'CABINET');

  const lastNoteByItem = new Map<string, string>();
  for (const t of latestItemTxs) {
    if (lastNoteByItem.has(t.itemId)) continue;
    const label = TX_LABELS[t.type] ?? t.type;
    const detail = t.researchActivity || t.notes || '';
    lastNoteByItem.set(
      t.itemId,
      `${dayjs(t.createdAt).format('DD/MM/YY')} (${t.userName} - ${label})${detail ? `: ${detail}` : ''}`
    );
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'StockLab BRIN';
  workbook.created = new Date();

  const exportDateStr = dayjs().format('DD MMM YYYY HH:mm');

  // 1. Sheet per Lemari
  for (const cab of cabinets) {
    const sheet = workbook.addWorksheet(sanitizeSheetName(cab.name), {
      views: [{ state: 'frozen', ySplit: 4 }],
    });

    sheet.mergeCells('A1:I1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = `LAPORAN INVENTARIS STOCKLAB — ${cab.name.toUpperCase()} (${cab.qrCode})`;
    titleCell.font = { bold: true, size: 13, color: { argb: 'FF099268' } };

    sheet.mergeCells('A2:I2');
    const subCell = sheet.getCell('A2');
    subCell.value = `Periode: ${periodLabel} | Tanggal Export: ${exportDateStr}`;
    subCell.font = { size: 10, italic: true, color: { argb: 'FF495057' } };

    const headers = [
      'No.',
      'Nama Bahan / Alat',
      'Laci',
      'Jumlah',
      'Satuan',
      'Kemasan',
      'Status & Estimasi Sisa',
      'Kepemilikan',
      'Ket. Pemakaian Terakhir',
    ];

    const headerRow = sheet.getRow(4);
    headerRow.values = headers;
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF099268' },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      applyThinBorder(cell);
    });

    const cabinetItems = allItems.filter((item) => {
      const loc = locById.get(item.locationId);
      if (!loc) return false;
      return loc.id === cab.id || loc.parentId === cab.id;
    });

    cabinetItems.forEach((item, index) => {
      const loc = locById.get(item.locationId);
      const drawerName =
        loc && loc.type === 'DRAWER' ? loc.name : '-';
      const qtyDisplay = item.isUncountable
        ? item.uncountableStatus ?? 'TERSEDIA'
        : Number(item.quantity);
      const packageDisplay =
        item.packageSize && item.packageUnit
          ? `${Number(item.packageSize)} ${item.packageUnit}`
          : '-';
      const statusDisplay =
        item.openRemaining !== null && item.packageUnit
          ? `${item.conditionStatus} (Sisa ~${Number(item.openRemaining)} ${item.packageUnit})`
          : item.conditionStatus;
      const lastNote = lastNoteByItem.get(item.id) || item.notes || '-';

      const row = sheet.addRow([
        index + 1,
        item.name,
        drawerName,
        qtyDisplay,
        item.isUncountable ? '-' : item.unit,
        packageDisplay,
        statusDisplay,
        item.ownerLabel,
        lastNote,
      ]);

      const isLowOrEmpty = item.isUncountable
        ? item.uncountableStatus === 'SEDIKIT' ||
          item.uncountableStatus === 'HABIS'
        : Number(item.quantity) <= Number(item.minStock) ||
          item.conditionStatus === 'HABIS';

      row.eachCell((cell, colNum) => {
        applyThinBorder(cell);
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNum === 1 || colNum === 4 ? 'center' : 'left',
        };
        if (isLowOrEmpty) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFFF5F5' },
          };
        }
      });
    });

    autoFitColumns(sheet);
  }

  // 2. Sheet Terakhir: Log Transaksi Bulanan
  const logSheet = workbook.addWorksheet('Log Transaksi Bulanan', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  logSheet.mergeCells('A1:H1');
  const logTitle = logSheet.getCell('A1');
  logTitle.value = 'LOG TRANSAKSI BULANAN STOCKLAB (INVENTORY LEDGER)';
  logTitle.font = { bold: true, size: 13, color: { argb: 'FF099268' } };

  logSheet.mergeCells('A2:H2');
  const logSub = logSheet.getCell('A2');
  logSub.value = `Periode: ${periodLabel} | Tanggal Export: ${exportDateStr}`;
  logSub.font = { size: 10, italic: true, color: { argb: 'FF495057' } };

  const logHeaders = [
    'Tanggal & Jam',
    'Nama Periset',
    'Tipe Transaksi',
    'Lokasi (Lemari/Laci)',
    'Nama Barang',
    'Perubahan Stok',
    'Pemakaian (g/ml)',
    'Kegiatan Riset / Keterangan',
  ];

  const logHeaderRow = logSheet.getRow(4);
  logHeaderRow.values = logHeaders;
  logHeaderRow.height = 24;
  logHeaderRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF099268' },
    };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    applyThinBorder(cell);
  });

  monthlyTxs.forEach((tx) => {
    const loc = locById.get(tx.locationId);
    const parent = loc?.parentId ? locById.get(loc.parentId) : null;
    const locLabel = loc
      ? parent
        ? `${parent.name} / ${loc.name}`
        : loc.name
      : '-';

    const usageDisplay =
      tx.usageAmount && tx.usageUnit
        ? `${Number(tx.usageAmount)} ${tx.usageUnit}`
        : '-';

    const row = logSheet.addRow([
      dayjs(tx.createdAt).format('DD/MM/YYYY HH:mm'),
      tx.userName,
      TX_LABELS[tx.type] ?? tx.type,
      locLabel,
      tx.itemName,
      Number(tx.quantityDelta),
      usageDisplay,
      tx.researchActivity || tx.notes || '-',
    ]);

    row.eachCell((cell, colNum) => {
      applyThinBorder(cell);
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 6 ? 'right' : 'left',
      };
    });
  });

  // Baris Ringkasan dengan Formula Excel
  const firstDataRow = 5;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + monthlyTxs.length - 1);
  const summaryRow = logSheet.addRow([
    'TOTAL TRANSAKSI',
    monthlyTxs.length > 0
      ? { formula: `COUNTA(A${firstDataRow}:A${lastDataRow})` }
      : 0,
    '',
    '',
    'TOTAL PERUBAHAN STOK',
    monthlyTxs.length > 0
      ? { formula: `SUM(F${firstDataRow}:F${lastDataRow})` }
      : 0,
    '',
    '',
  ]);

  summaryRow.eachCell((cell) => {
    applyThinBorder(cell);
    cell.font = { bold: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6FCF5' },
    };
  });

  autoFitColumns(logSheet);

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Rekap_StockLab_${fileMonth}.xlsx"`,
    },
  });
}
