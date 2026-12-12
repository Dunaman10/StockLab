import Link from 'next/link';
import dayjs from 'dayjs';
import { and, count, desc, eq, gte, inArray, lt, lte, or, sql } from 'drizzle-orm';
import {
  Alert,
  Box,
  Button,
  Card,
  Container,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconBox,
  IconHistory,
  IconQrcode,
  IconShieldLock,
  IconTool,
} from '@tabler/icons-react';
import {
  BorrowedToolsCard,
  type BorrowedToolItem,
} from '@/components/dashboard/BorrowedToolsCard';
import { DashboardPanels } from '@/components/dashboard/DashboardPanels';
import { QuickGuideBanner } from '@/components/dashboard/QuickGuideBanner';
import { db } from '@/db';
import { items, locations, profiles, transactions } from '@/db/schema';
import { requireProfile } from '@/lib/auth';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const profile = await requireProfile();
  const { error } = await searchParams;
  const isAdmin = profile.role === 'ADMIN';

  const startOfMonth = dayjs().startOf('month').toDate();

  const [
    totalItemsRes,
    lowStockCountRes,
    lowStockRows,
    monthlyTxRes,
    borrowRows,
    recentTxRows,
  ] = await Promise.all([
    db.select({ total: count() }).from(items),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(items)
      .where(
        or(
          and(
            eq(items.isUncountable, false),
            or(lte(items.quantity, '0'), lt(items.quantity, items.minStock))
          ),
          and(
            eq(items.isUncountable, true),
            inArray(items.uncountableStatus, ['SEDIKIT', 'HABIS'])
          )
        )
      ),
    db
      .select({
        id: items.id,
        name: items.name,
        quantity: items.quantity,
        minStock: items.minStock,
        unit: items.unit,
        isUncountable: items.isUncountable,
        uncountableStatus: items.uncountableStatus,
        locationName: locations.name,
        qrCode: locations.qrCode,
      })
      .from(items)
      .innerJoin(locations, eq(items.locationId, locations.id))
      .where(
        or(
          and(
            eq(items.isUncountable, false),
            or(lte(items.quantity, '0'), lt(items.quantity, items.minStock))
          ),
          and(
            eq(items.isUncountable, true),
            inArray(items.uncountableStatus, ['SEDIKIT', 'HABIS'])
          )
        )
      )
      .orderBy(items.quantity, items.name)
      .limit(20),
    db
      .select({ total: count() })
      .from(transactions)
      .where(gte(transactions.createdAt, startOfMonth)),
    db
      .select({
        itemId: transactions.itemId,
        userId: transactions.userId,
        type: transactions.type,
        quantityDelta: transactions.quantityDelta,
        createdAt: transactions.createdAt,
        itemName: items.name,
        unit: items.unit,
        locationName: locations.name,
        borrowerName: profiles.fullName,
      })
      .from(transactions)
      .innerJoin(items, eq(transactions.itemId, items.id))
      .innerJoin(locations, eq(items.locationId, locations.id))
      .innerJoin(profiles, eq(transactions.userId, profiles.id))
      .where(
        isAdmin
          ? inArray(transactions.type, ['BORROW', 'RETURN'])
          : and(
              eq(transactions.userId, profile.id),
              inArray(transactions.type, ['BORROW', 'RETURN'])
            )
      )
      .orderBy(transactions.createdAt),
    db
      .select({
        id: transactions.id,
        type: transactions.type,
        quantityDelta: transactions.quantityDelta,
        usageAmount: transactions.usageAmount,
        usageUnit: transactions.usageUnit,
        createdAt: transactions.createdAt,
        itemName: items.name,
        unit: items.unit,
        userName: profiles.fullName,
      })
      .from(transactions)
      .innerJoin(items, eq(transactions.itemId, items.id))
      .innerJoin(profiles, eq(transactions.userId, profiles.id))
      .orderBy(desc(transactions.createdAt))
      .limit(10),
  ]);

  // Agregasi alat yang masih dipinjam per (itemId, userId)
  const borrowedMap = new Map<string, BorrowedToolItem>();
  for (const row of borrowRows) {
    const key = `${row.itemId}:${row.userId}`;
    const absQty = Math.abs(Number(row.quantityDelta));
    const current = borrowedMap.get(key) ?? {
      itemId: row.itemId,
      itemName: row.itemName,
      unit: row.unit,
      locationName: row.locationName,
      borrowerName: row.borrowerName,
      borrowedSince: dayjs(row.createdAt).format('DD MMM YYYY'),
      borrowedQty: 0,
    };
    if (row.type === 'BORROW') {
      if (current.borrowedQty <= 0) {
        current.borrowedSince = dayjs(row.createdAt).format('DD MMM YYYY');
      }
      current.borrowedQty += absQty;
    } else {
      current.borrowedQty -= absQty;
    }
    borrowedMap.set(key, current);
  }

  const activeBorrowedTools = Array.from(borrowedMap.values()).filter(
    (t) => t.borrowedQty > 0
  );

  const totalItems = Number(totalItemsRes[0]?.total ?? 0);
  const lowStockCount = Number(lowStockCountRes[0]?.total ?? 0);
  const monthlyTxCount = Number(monthlyTxRes[0]?.total ?? 0);

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        {error === 'forbidden' && (
          <Alert
            color="orange"
            variant="light"
            icon={<IconShieldLock size={18} />}
            title="Akses Terbatas"
          >
            Halaman tersebut hanya dapat diakses oleh Admin Lab.
          </Alert>
        )}

        <Card p="md" radius="md">
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Box>
              <Title order={2} size="h3">
                Halo, {profile.fullName}
              </Title>
              <Text size="sm" c="dimmed">
                Ringkasan inventaris laboratorium riset BRIN & akses cepat scan
                QR.
              </Text>
            </Box>
            {!isAdmin && (
              <Link href="/scan" style={{ textDecoration: 'none' }}>
                <Button size="md" h={44} leftSection={<IconQrcode size={18} />}>
                  Scan QR Sekarang
                </Button>
              </Link>
            )}
          </Group>
        </Card>

        <QuickGuideBanner isAdmin={isAdmin} />

        {/* 4 Kartu KPI */}
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
          <Card p="md" radius="md">
            <Group justify="space-between" align="flex-start">
              <Box>
                <Text size="xs" c="dimmed" fw={600}>
                  Total Jenis Barang
                </Text>
                <Text size="xl" fw={800} mt={4}>
                  {totalItems}
                </Text>
              </Box>
              <ThemeIcon size={36} radius="md" variant="light" color="teal">
                <IconBox size={20} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card
            p="md"
            radius="md"
            style={{
              borderColor:
                lowStockCount > 0 ? 'var(--mantine-color-red-4)' : undefined,
            }}
          >
            <Group justify="space-between" align="flex-start">
              <Box>
                <Text size="xs" c="red.7" fw={600}>
                  Stok Menipis / Habis
                </Text>
                <Text size="xl" fw={800} c="red.7" mt={4}>
                  {lowStockCount}
                </Text>
              </Box>
              <ThemeIcon size={36} radius="md" variant="light" color="red">
                <IconAlertTriangle size={20} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card p="md" radius="md">
            <Group justify="space-between" align="flex-start">
              <Box>
                <Text size="xs" c="dimmed" fw={600}>
                  Alat Sedang Dipinjam
                </Text>
                <Text size="xl" fw={800} c="indigo.7" mt={4}>
                  {activeBorrowedTools.length}
                </Text>
              </Box>
              <ThemeIcon size={36} radius="md" variant="light" color="indigo">
                <IconTool size={20} />
              </ThemeIcon>
            </Group>
          </Card>

          <Card p="md" radius="md">
            <Group justify="space-between" align="flex-start">
              <Box>
                <Text size="xs" c="dimmed" fw={600}>
                  Transaksi Bulan Ini
                </Text>
                <Text size="xl" fw={800} c="cyan.7" mt={4}>
                  {monthlyTxCount}
                </Text>
              </Box>
              <ThemeIcon size={36} radius="md" variant="light" color="cyan">
                <IconHistory size={20} />
              </ThemeIcon>
            </Group>
          </Card>
        </SimpleGrid>

        <BorrowedToolsCard
          initialTools={activeBorrowedTools}
          title={
            isAdmin
              ? 'Alat Sedang Dipinjam (Monitoring Periset)'
              : 'Alat yang Sedang Saya Pinjam'
          }
          showBorrower={isAdmin}
          canReturn={!isAdmin}
        />

        <DashboardPanels
          lowStockRows={lowStockRows}
          lowStockCount={lowStockCount}
          recentTxRows={recentTxRows.map((tx) => ({
            ...tx,
            createdAt: tx.createdAt.toISOString(),
          }))}
        />
      </Stack>
    </Container>
  );
}
