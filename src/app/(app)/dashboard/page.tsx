import Link from 'next/link';
import { and, eq, inArray } from 'drizzle-orm';
import {
  Alert,
  Box,
  Button,
  Card,
  Container,
  Group,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconQrcode, IconShieldLock } from '@tabler/icons-react';
import {
  BorrowedToolsCard,
  type BorrowedToolItem,
} from '@/components/dashboard/BorrowedToolsCard';
import { db } from '@/db';
import { items, locations, transactions } from '@/db/schema';
import { requireProfile } from '@/lib/auth';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const profile = await requireProfile();
  const { error } = await searchParams;

  const borrowRows = await db
    .select({
      itemId: transactions.itemId,
      type: transactions.type,
      quantityDelta: transactions.quantityDelta,
      itemName: items.name,
      unit: items.unit,
      locationName: locations.name,
    })
    .from(transactions)
    .innerJoin(items, eq(transactions.itemId, items.id))
    .innerJoin(locations, eq(items.locationId, locations.id))
    .where(
      and(
        eq(transactions.userId, profile.id),
        inArray(transactions.type, ['BORROW', 'RETURN'])
      )
    );

  const borrowedMap = new Map<string, BorrowedToolItem>();
  for (const row of borrowRows) {
    const absQty = Math.abs(Number(row.quantityDelta));
    const current = borrowedMap.get(row.itemId) ?? {
      itemId: row.itemId,
      itemName: row.itemName,
      unit: row.unit,
      locationName: row.locationName,
      borrowedQty: 0,
    };
    current.borrowedQty += row.type === 'BORROW' ? absQty : -absQty;
    borrowedMap.set(row.itemId, current);
  }

  const activeBorrowedTools = Array.from(borrowedMap.values()).filter(
    (t) => t.borrowedQty > 0
  );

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
                Pindai QR lemari atau laci untuk mencatat pengambilan barang
                dalam hitungan detik.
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

        <BorrowedToolsCard initialTools={activeBorrowedTools} />
      </Stack>
    </Container>
  );
}
