import Link from 'next/link';
import { asc, count, eq, ilike, inArray } from 'drizzle-orm';
import {
  Button,
  Card,
  Container,
  Group,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconMapPin, IconQrcode } from '@tabler/icons-react';
import {
  QrLocationClient,
  type QrDrawerSummary,
} from '@/components/locations/QrLocationClient';
import type {
  ActionableItem,
  LocationOption,
} from '@/components/transactions/QuickActionDrawer';
import { db } from '@/db';
import { items, locations } from '@/db/schema';
import { requireProfile } from '@/lib/auth';
import { getActiveBorrowersMap } from '@/lib/borrows';

export default async function QrLocationPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const profile = await requireProfile();
  const { code } = await params;
  const decodedCode = decodeURIComponent(code).trim();

  const location = await db.query.locations.findFirst({
    where: ilike(locations.qrCode, decodedCode),
  });

  if (!location) {
    return (
      <Container size="sm" px={0}>
        <Card p="xl" ta="center">
          <Stack gap="md" align="center">
            <Title order={3}>Lokasi QR Tidak Ditemukan</Title>
            <Text size="sm" c="dimmed">
              Kode QR <Text span fw={700}>{decodedCode}</Text> belum terdaftar
              di sistem StockLab.
            </Text>
            <Group gap="xs">
              <Link href="/scan" style={{ textDecoration: 'none' }}>
                <Button leftSection={<IconQrcode size={16} />} h={44}>
                  Scan Ulang
                </Button>
              </Link>
              <Link href="/locations" style={{ textDecoration: 'none' }}>
                <Button
                  variant="light"
                  leftSection={<IconMapPin size={16} />}
                  h={44}
                >
                  Lihat Daftar Lokasi
                </Button>
              </Link>
            </Group>
          </Stack>
        </Card>
      </Container>
    );
  }

  const [allLocations, activeBorrowersMap] = await Promise.all([
    db
      .select()
      .from(locations)
      .orderBy(asc(locations.qrCode), asc(locations.name)),
    getActiveBorrowersMap(),
  ]);

  const locById = new Map(allLocations.map((l) => [l.id, l]));
  const locationOptions: LocationOption[] = allLocations.map((l) => {
    const parent = l.parentId ? locById.get(l.parentId) : null;
    return {
      value: l.id,
      label: parent
        ? `${parent.name} / ${l.name} (${l.qrCode})`
        : `${l.name} (${l.qrCode})`,
    };
  });

  let parentCabinet: { name: string; qrCode: string } | null = null;
  let drawers: QrDrawerSummary[] = [];
  let locationItems: ActionableItem[] = [];

  if (location.type === 'DRAWER') {
    if (location.parentId) {
      const parent = locById.get(location.parentId);
      if (parent) {
        parentCabinet = { name: parent.name, qrCode: parent.qrCode };
      }
    }

    const rows = await db
      .select()
      .from(items)
      .where(eq(items.locationId, location.id))
      .orderBy(asc(items.name));

    locationItems = rows.map((row) => ({
      id: row.id,
      locationId: row.locationId,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      packageSize: row.packageSize,
      packageUnit: row.packageUnit,
      openRemaining: row.openRemaining,
      conditionStatus: row.conditionStatus,
      isUncountable: row.isUncountable,
      uncountableStatus: row.uncountableStatus,
      ownerLabel: row.ownerLabel,
      minStock: row.minStock,
      notes: row.notes,
      locationName: location.name,
      activeBorrowers: activeBorrowersMap.get(row.id),
    }));
  } else {
    const childDrawers = allLocations.filter((l) => l.parentId === location.id);
    const allLocIds = [location.id, ...childDrawers.map((d) => d.id)];

    const [drawerCounts, rows] = await Promise.all([
      db
        .select({ locationId: items.locationId, total: count() })
        .from(items)
        .where(inArray(items.locationId, allLocIds))
        .groupBy(items.locationId),
      db
        .select()
        .from(items)
        .where(inArray(items.locationId, allLocIds))
        .orderBy(asc(items.name)),
    ]);

    const countMap = new Map<string, number>();
    for (const c of drawerCounts) {
      countMap.set(c.locationId, Number(c.total));
    }

    drawers = childDrawers.map((d) => ({
      id: d.id,
      name: d.name,
      qrCode: d.qrCode,
      itemCount: countMap.get(d.id) ?? 0,
    }));

    locationItems = rows.map((row) => ({
      id: row.id,
      locationId: row.locationId,
      name: row.name,
      category: row.category,
      quantity: row.quantity,
      unit: row.unit,
      packageSize: row.packageSize,
      packageUnit: row.packageUnit,
      openRemaining: row.openRemaining,
      conditionStatus: row.conditionStatus,
      isUncountable: row.isUncountable,
      uncountableStatus: row.uncountableStatus,
      ownerLabel: row.ownerLabel,
      minStock: row.minStock,
      notes: row.notes,
      locationName: locById.get(row.locationId)?.name ?? location.name,
      activeBorrowers: activeBorrowersMap.get(row.id),
    }));
  }

  return (
    <QrLocationClient
      location={{
        id: location.id,
        name: location.name,
        type: location.type,
        qrCode: location.qrCode,
        description: location.description,
      }}
      parentCabinet={parentCabinet}
      drawers={drawers}
      initialItems={locationItems}
      locationOptions={locationOptions}
      isAdmin={profile.role === 'ADMIN'}
    />
  );
}
