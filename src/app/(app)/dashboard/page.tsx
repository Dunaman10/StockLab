import Link from 'next/link';
import dayjs from 'dayjs';
import { and, count, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Grid,
  GridCol,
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
import { db } from '@/db';
import { items, locations, profiles, transactions } from '@/db/schema';
import { requireProfile } from '@/lib/auth';

const TX_TYPE_LABELS: Record<string, string> = {
  IN: 'Restok',
  OUT_USE: 'Ambil',
  OPEN_BOTTLE: 'Buka Kemasan',
  FINISH_BOTTLE: 'Botol Habis',
  BORROW: 'Pinjam',
  RETURN: 'Kembali',
  TRANSFER: 'Pindah Lokasi',
  OPNAME_ADJUST: 'Opname',
};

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
    lowStockRows,
    monthlyTxRes,
    borrowRows,
    recentTxRows,
  ] = await Promise.all([
    db.select({ total: count() }).from(items),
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
            lte(items.quantity, items.minStock)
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

  // Hitung total stok menipis (query count terpisah agar akurat meski >20)
  const [lowStockCountRes] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(items)
    .where(
      or(
        and(
          eq(items.isUncountable, false),
          lte(items.quantity, items.minStock)
        ),
        and(
          eq(items.isUncountable, true),
          inArray(items.uncountableStatus, ['SEDIKIT', 'HABIS'])
        )
      )
    );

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
  const lowStockCount = Number(lowStockCountRes?.total ?? 0);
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
            <Button
              component={Link}
              href="/scan"
              size="md"
              h={44}
              leftSection={<IconQrcode size={18} />}
            >
              Scan QR Sekarang
            </Button>
          </Group>
        </Card>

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
              ? 'Alat Sedang Dipinjam (Semua Periset)'
              : 'Alat yang Sedang Saya Pinjam'
          }
          showBorrower={isAdmin}
        />

        <Grid gutter="md">
          <GridCol span={{ base: 12, md: 6 }}>
            <Card p="md" radius="md" h="100%">
              <Stack gap="sm">
                <Group justify="space-between">
                  <Group gap="xs">
                    <IconAlertTriangle
                      size={18}
                      color="var(--mantine-color-red-6)"
                    />
                    <Text fw={700} size="sm">
                      Peringatan Stok Menipis
                    </Text>
                  </Group>
                  <Badge color="red" variant="light">
                    {lowStockCount} item
                  </Badge>
                </Group>

                {lowStockRows.length === 0 ? (
                  <Text size="xs" c="dimmed">
                    Seluruh stok barang dalam kondisi aman.
                  </Text>
                ) : (
                  <Stack gap={6}>
                    {lowStockRows.map((item) => (
                      <Card
                        key={item.id}
                        component={Link}
                        href={`/q/${encodeURIComponent(item.qrCode)}`}
                        p="xs"
                        radius="sm"
                        bg="red.0"
                        style={{ textDecoration: 'none' }}
                      >
                        <Group justify="space-between" wrap="nowrap">
                          <Box style={{ flex: 1 }}>
                            <Text size="xs" fw={700} c="dark.9" lineClamp={1}>
                              {item.name}
                            </Text>
                            <Text size="11px" c="dimmed">
                              {item.locationName}
                            </Text>
                          </Box>
                          <Badge color="red" size="sm" variant="filled">
                            {item.isUncountable
                              ? item.uncountableStatus
                              : `${Number(item.quantity)} ${item.unit}`}
                          </Badge>
                        </Group>
                      </Card>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Card>
          </GridCol>

          <GridCol span={{ base: 12, md: 6 }}>
            <Card p="md" radius="md" h="100%">
              <Stack gap="sm">
                <Group justify="space-between">
                  <Group gap="xs">
                    <IconHistory
                      size={18}
                      color="var(--mantine-color-teal-6)"
                    />
                    <Text fw={700} size="sm">
                      Aktivitas Terbaru
                    </Text>
                  </Group>
                  <Button
                    component={Link}
                    href="/transactions"
                    size="xs"
                    variant="subtle"
                  >
                    Lihat Semua
                  </Button>
                </Group>

                {recentTxRows.length === 0 ? (
                  <Text size="xs" c="dimmed">
                    Belum ada aktivitas transaksi tercatat.
                  </Text>
                ) : (
                  <Stack gap={6}>
                    {recentTxRows.map((tx) => (
                      <Card key={tx.id} p="xs" radius="sm" bg="gray.0">
                        <Group justify="space-between" wrap="nowrap" gap="xs">
                          <Box style={{ flex: 1 }}>
                            <Text size="xs" fw={600} lineClamp={1}>
                              {tx.itemName}
                            </Text>
                            <Text size="11px" c="dimmed">
                              {tx.userName} •{' '}
                              {dayjs(tx.createdAt).format('DD MMM, HH:mm')}
                            </Text>
                          </Box>
                          <Group gap={6} wrap="nowrap">
                            <Badge size="xs" color="teal" variant="light">
                              {TX_TYPE_LABELS[tx.type] ?? tx.type}
                            </Badge>
                            {tx.usageAmount && tx.usageUnit ? (
                              <Text size="xs" fw={700}>
                                {Number(tx.usageAmount)} {tx.usageUnit}
                              </Text>
                            ) : Number(tx.quantityDelta) !== 0 ? (
                              <Text
                                size="xs"
                                fw={700}
                                c={
                                  Number(tx.quantityDelta) > 0
                                    ? 'teal.7'
                                    : 'red.7'
                                }
                              >
                                {Number(tx.quantityDelta) > 0 ? '+' : ''}
                                {Number(tx.quantityDelta)} {tx.unit}
                              </Text>
                            ) : null}
                          </Group>
                        </Group>
                      </Card>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Card>
          </GridCol>
        </Grid>
      </Stack>
    </Container>
  );
}
