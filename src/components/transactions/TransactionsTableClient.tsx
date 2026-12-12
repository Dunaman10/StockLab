'use client';

import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { DataTable } from 'mantine-datatable';
import {
  Badge,
  Box,
  Card,
  Container,
  Group,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { DatePickerInput, type DatesRangeValue } from '@mantine/dates';
import { IconCalendar, IconSearch } from '@tabler/icons-react';

export interface TransactionLogRow {
  id: string;
  type: string;
  quantityDelta: string;
  usageAmount: string | null;
  usageUnit: string | null;
  researchActivity: string | null;
  notes: string | null;
  createdAt: string;
  itemName: string;
  itemUnit: string;
  locationName: string;
  userId: string;
  userName: string;
}

interface TransactionsTableClientProps {
  records: TransactionLogRow[];
  userOptions: { value: string; label: string }[];
}

const TX_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  IN: { label: 'Restok', color: 'teal' },
  OUT_USE: { label: 'Ambil', color: 'blue' },
  OPEN_BOTTLE: { label: 'Buka Kemasan', color: 'cyan' },
  FINISH_BOTTLE: { label: 'Botol Habis', color: 'red' },
  BORROW: { label: 'Pinjam', color: 'indigo' },
  RETURN: { label: 'Kembali', color: 'green' },
  TRANSFER: { label: 'Pindah Lokasi', color: 'orange' },
  OPNAME_ADJUST: { label: 'Stock Opname', color: 'grape' },
};

const PAGE_SIZE = 25;

export function TransactionsTableClient({
  records,
  userOptions,
}: TransactionsTableClientProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [userFilter, setUserFilter] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DatesRangeValue>([null, null]);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const [startDate, endDate] = dateRange;
    const startTs = startDate ? dayjs(startDate).startOf('day').valueOf() : null;
    const endTs = endDate ? dayjs(endDate).endOf('day').valueOf() : null;

    return records.filter((row) => {
      if (typeFilter && row.type !== typeFilter) return false;
      if (userFilter && row.userId !== userFilter) return false;

      const rowTs = dayjs(row.createdAt).valueOf();
      if (startTs !== null && rowTs < startTs) return false;
      if (endTs !== null && rowTs > endTs) return false;

      if (!q) return true;
      return (
        row.itemName.toLowerCase().includes(q) ||
        row.userName.toLowerCase().includes(q) ||
        (row.researchActivity ?? '').toLowerCase().includes(q) ||
        (row.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, search, typeFilter, userFilter, dateRange]);

  const paginated = useMemo(() => {
    const from = (page - 1) * PAGE_SIZE;
    return filtered.slice(from, from + PAGE_SIZE);
  }, [filtered, page]);

  return (
    <Container size="xl" px={0}>
      <Stack gap="md">
        <Box>
          <Title order={2} size="h3">
            Riwayat Transaksi (Inventory Ledger)
          </Title>
          <Text size="sm" c="dimmed">
            Catatan mutasi stok append-only seluruh laboratorium ({filtered.length}{' '}
            transaksi).
          </Text>
        </Box>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="xs">
          <TextInput
            placeholder="Cari barang, periset, atau catatan..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => {
              setSearch(e.currentTarget.value);
              setPage(1);
            }}
          />
          <DatePickerInput
            type="range"
            placeholder="Rentang tanggal"
            leftSection={<IconCalendar size={16} />}
            clearable
            value={dateRange}
            onChange={(val) => {
              setDateRange(val);
              setPage(1);
            }}
          />
          <Select
            placeholder="Semua Tipe Transaksi"
            clearable
            data={Object.entries(TX_TYPE_LABELS).map(([value, meta]) => ({
              value,
              label: meta.label,
            }))}
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(1);
            }}
          />
          <Select
            placeholder="Semua Periset"
            clearable
            searchable
            data={userOptions}
            value={userFilter}
            onChange={(val) => {
              setUserFilter(val);
              setPage(1);
            }}
          />
        </SimpleGrid>

        {/* Tampilan Mobile: Kartu rapi tanpa terpotong */}
        <Stack gap="xs" hiddenFrom="sm">
          {paginated.length === 0 ? (
            <Card p="lg" ta="center">
              <Text size="sm" c="dimmed">
                Belum ada transaksi yang sesuai filter.
              </Text>
            </Card>
          ) : (
            paginated.map((row) => {
              const meta = TX_TYPE_LABELS[row.type] ?? {
                label: row.type,
                color: 'gray',
              };
              const delta = Number(row.quantityDelta);

              return (
                <Card key={row.id} p="sm" radius="md">
                  <Stack gap={6}>
                    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
                      <Box style={{ flex: 1 }}>
                        <Text size="sm" fw={700} lh={1.3}>
                          {row.itemName}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {row.locationName}
                        </Text>
                      </Box>

                      <Box ta="right" style={{ flexShrink: 0 }}>
                        {row.usageAmount && row.usageUnit ? (
                          <Text size="sm" fw={700} c="blue.7">
                            {Number(row.usageAmount)} {row.usageUnit}
                          </Text>
                        ) : delta !== 0 ? (
                          <Text
                            size="sm"
                            fw={700}
                            c={delta > 0 ? 'teal.7' : 'red.7'}
                          >
                            {delta > 0 ? '+' : ''}
                            {delta} {row.itemUnit}
                          </Text>
                        ) : (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        )}
                      </Box>
                    </Group>

                    <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                      <Badge size="xs" color={meta.color} variant="light">
                        {meta.label}
                      </Badge>
                      <Text size="11px" c="dimmed">
                        {row.userName} •{' '}
                        {dayjs(row.createdAt).format('DD MMM YYYY, HH:mm')}
                      </Text>
                    </Group>

                    {(row.researchActivity || row.notes) && (
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {row.researchActivity || row.notes}
                      </Text>
                    )}
                  </Stack>
                </Card>
              );
            })
          )}
          {filtered.length > PAGE_SIZE && (
            <Group justify="center" mt="xs">
              <Pagination
                total={Math.ceil(filtered.length / PAGE_SIZE)}
                value={page}
                onChange={setPage}
                size="sm"
              />
            </Group>
          )}
        </Stack>

        {/* Tampilan Desktop: DataTable padat */}
        <Box visibleFrom="sm">
        <DataTable
          withTableBorder
          borderRadius="md"
          striped
          highlightOnHover
          minHeight={240}
          records={paginated}
          totalRecords={filtered.length}
          recordsPerPage={PAGE_SIZE}
          page={page}
          onPageChange={setPage}
          noRecordsText="Belum ada transaksi yang sesuai filter."
          paginationText={({ from, to, totalRecords }) =>
            `${from}–${to} dari ${totalRecords} transaksi`
          }
          columns={[
            {
              accessor: 'createdAt',
              title: 'Waktu',
              render: (row) => (
                <Text size="xs" style={{ whiteSpace: 'nowrap' }}>
                  {dayjs(row.createdAt).format('DD MMM YYYY, HH:mm')}
                </Text>
              ),
            },
            {
              accessor: 'userName',
              title: 'Periset',
              render: (row) => (
                <Text size="xs" fw={600}>
                  {row.userName}
                </Text>
              ),
            },
            {
              accessor: 'type',
              title: 'Tipe',
              render: (row) => {
                const meta = TX_TYPE_LABELS[row.type] ?? {
                  label: row.type,
                  color: 'gray',
                };
                return (
                  <Badge size="xs" color={meta.color} variant="light">
                    {meta.label}
                  </Badge>
                );
              },
            },
            {
              accessor: 'itemName',
              title: 'Barang & Lokasi',
              render: (row) => (
                <Box>
                  <Text size="xs" fw={600}>
                    {row.itemName}
                  </Text>
                  <Text size="11px" c="dimmed">
                    {row.locationName}
                  </Text>
                </Box>
              ),
            },
            {
              accessor: 'quantityDelta',
              title: 'Mutasi',
              textAlign: 'right',
              render: (row) => {
                const delta = Number(row.quantityDelta);
                if (row.usageAmount && row.usageUnit) {
                  return (
                    <Text size="xs" fw={700} c="blue.7">
                      {Number(row.usageAmount)} {row.usageUnit}
                    </Text>
                  );
                }
                if (delta === 0) {
                  return (
                    <Text size="xs" c="dimmed">
                      -
                    </Text>
                  );
                }
                return (
                  <Text
                    size="xs"
                    fw={700}
                    c={delta > 0 ? 'teal.7' : 'red.7'}
                  >
                    {delta > 0 ? '+' : ''}
                    {delta} {row.itemUnit}
                  </Text>
                );
              },
            },
            {
              accessor: 'notes',
              title: 'Kegiatan / Catatan',
              render: (row) => (
                <Text size="xs" c="dimmed" lineClamp={2}>
                  {row.researchActivity || row.notes || '-'}
                </Text>
              ),
            },
          ]}
        />
        </Box>
      </Stack>
    </Container>
  );
}
