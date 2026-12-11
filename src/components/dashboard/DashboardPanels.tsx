'use client';

import Link from 'next/link';
import dayjs from 'dayjs';
import {
  Badge,
  Box,
  Button,
  Card,
  Grid,
  GridCol,
  Group,
  ScrollArea,
  Stack,
  Table,
  Text,
} from '@mantine/core';
import { IconAlertTriangle, IconHistory } from '@tabler/icons-react';

export interface LowStockPanelRow {
  id: string;
  name: string;
  quantity: string;
  minStock: string;
  unit: string;
  isUncountable: boolean;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
  locationName: string;
  qrCode: string;
}

export interface RecentTxPanelRow {
  id: string;
  type: string;
  quantityDelta: string;
  usageAmount: string | null;
  usageUnit: string | null;
  createdAt: string;
  itemName: string;
  unit: string;
  userName: string;
}

const TX_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  IN: { label: 'Restok', color: 'teal' },
  OUT_USE: { label: 'Ambil', color: 'blue' },
  OPEN_BOTTLE: { label: 'Buka', color: 'cyan' },
  FINISH_BOTTLE: { label: 'Habis', color: 'red' },
  BORROW: { label: 'Pinjam', color: 'indigo' },
  RETURN: { label: 'Kembali', color: 'green' },
  TRANSFER: { label: 'Pindah', color: 'orange' },
  OPNAME_ADJUST: { label: 'Opname', color: 'grape' },
};

interface DashboardPanelsProps {
  lowStockRows: LowStockPanelRow[];
  lowStockCount: number;
  recentTxRows: RecentTxPanelRow[];
}

export function DashboardPanels({
  lowStockRows,
  lowStockCount,
  recentTxRows,
}: DashboardPanelsProps) {
  return (
    <Grid gutter="md" align="stretch">
      <GridCol span={{ base: 12, md: 6 }}>
        <Card p="md" radius="md" h="100%">
          <Stack gap="sm" h="100%" justify="space-between">
            <Stack gap="sm">
              <Group justify="space-between" align="center">
                <Group gap="xs">
                  <IconAlertTriangle
                    size={18}
                    color="var(--mantine-color-red-6)"
                  />
                  <Text fw={700} size="sm">
                    Peringatan Stok Menipis
                  </Text>
                </Group>
                <Group gap="xs">
                  <Badge color="red" variant="light" size="sm">
                    {lowStockCount} item
                  </Badge>
                  <Button
                    component={Link}
                    href="/items"
                    size="xs"
                    variant="subtle"
                  >
                    Lihat Semua
                  </Button>
                </Group>
              </Group>

              {lowStockRows.length === 0 ? (
                <Text size="xs" c="dimmed" py="md">
                  Seluruh stok barang dalam kondisi aman.
                </Text>
              ) : (
                <ScrollArea h={340} offsetScrollbars>
                  <Table
                    striped
                    highlightOnHover
                    verticalSpacing="xs"
                    horizontalSpacing="xs"
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Nama Barang</Table.Th>
                        <Table.Th>Lokasi</Table.Th>
                        <Table.Th ta="right">Sisa</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {lowStockRows.map((item) => {
                        const qty = Number(item.quantity);
                        const isEmpty = item.isUncountable
                          ? item.uncountableStatus === 'HABIS'
                          : qty <= 0;

                        return (
                          <Table.Tr key={item.id}>
                            <Table.Td>
                              <Text
                                component={Link}
                                href={`/q/${encodeURIComponent(item.qrCode)}`}
                                size="xs"
                                fw={600}
                                c="var(--mantine-color-text)"
                                lineClamp={1}
                                style={{ textDecoration: 'none' }}
                              >
                                {item.name}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                                {item.locationName}
                              </Text>
                            </Table.Td>
                            <Table.Td ta="right">
                              <Badge
                                color={isEmpty ? 'red' : 'orange'}
                                variant="light"
                                size="sm"
                                style={{ whiteSpace: 'nowrap' }}
                              >
                                {item.isUncountable
                                  ? item.uncountableStatus
                                  : `${qty} ${item.unit}`}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        );
                      })}
                    </Table.Tbody>
                  </Table>
                </ScrollArea>
              )}
            </Stack>
          </Stack>
        </Card>
      </GridCol>

      <GridCol span={{ base: 12, md: 6 }}>
        <Card p="md" radius="md" h="100%">
          <Stack gap="sm">
            <Group justify="space-between" align="center">
              <Group gap="xs">
                <IconHistory size={18} color="var(--mantine-color-teal-6)" />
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
              <Box py="md">
                <Text size="xs" c="dimmed">
                  Belum ada aktivitas transaksi tercatat.
                </Text>
              </Box>
            ) : (
              <ScrollArea h={340} offsetScrollbars>
                <Table
                  striped
                  highlightOnHover
                  verticalSpacing="xs"
                  horizontalSpacing="xs"
                >
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Barang & Periset</Table.Th>
                      <Table.Th>Tipe</Table.Th>
                      <Table.Th ta="right">Mutasi</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {recentTxRows.map((tx) => {
                      const meta = TX_TYPE_LABELS[tx.type] ?? {
                        label: tx.type,
                        color: 'gray',
                      };
                      const delta = Number(tx.quantityDelta);

                      return (
                        <Table.Tr key={tx.id}>
                          <Table.Td>
                            <Text size="xs" fw={600} lineClamp={1}>
                              {tx.itemName}
                            </Text>
                            <Text size="11px" c="dimmed">
                              {tx.userName} •{' '}
                              {dayjs(tx.createdAt).format('DD MMM, HH:mm')}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge size="xs" color={meta.color} variant="light">
                              {meta.label}
                            </Badge>
                          </Table.Td>
                          <Table.Td ta="right">
                            {tx.usageAmount && tx.usageUnit ? (
                              <Text size="xs" fw={700} c="blue.7">
                                {Number(tx.usageAmount)} {tx.usageUnit}
                              </Text>
                            ) : delta !== 0 ? (
                              <Text
                                size="xs"
                                fw={700}
                                c={delta > 0 ? 'teal.7' : 'red.7'}
                              >
                                {delta > 0 ? '+' : ''}
                                {delta} {tx.unit}
                              </Text>
                            ) : (
                              <Text size="xs" c="dimmed">
                                -
                              </Text>
                            )}
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </ScrollArea>
            )}
          </Stack>
        </Card>
      </GridCol>
    </Grid>
  );
}
