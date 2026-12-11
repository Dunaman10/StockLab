'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  NumberInput,
  Pagination,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCheck,
  IconClipboardCheck,
  IconInfoCircle,
  IconSearch,
} from '@tabler/icons-react';
import { syncCatalog } from '@/lib/sync-manager';

export interface OpnameItemRow {
  id: string;
  locationId: string;
  name: string;
  quantity: string;
  unit: string;
  isUncountable: boolean;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
}

interface OpnameDraft {
  physicalQuantity: number;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS';
  reasonPreset: string;
  customReason: string;
}

interface OpnameClientProps {
  locationOptions: { value: string; label: string }[];
  allItems: OpnameItemRow[];
}

const REASON_PRESETS = [
  'Lupa dicatat',
  'Barang rusak/patah',
  'Salah hitung sebelumnya',
  'Lainnya (ketik manual)',
];

export function OpnameClient({
  locationOptions,
  allItems,
}: OpnameClientProps) {
  const router = useRouter();
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    locationOptions[0]?.value ?? null
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, OpnameDraft>>({});
  const [saving, setSaving] = useState(false);

  const PAGE_SIZE = 20;

  const locationItems = useMemo(() => {
    if (!selectedLocationId) return [];
    const q = search.trim().toLowerCase();
    return allItems.filter((i) => {
      if (i.locationId !== selectedLocationId) return false;
      if (!q) return true;
      return i.name.toLowerCase().includes(q);
    });
  }, [allItems, selectedLocationId, search]);

  const paginatedLocationItems = useMemo(() => {
    const from = (page - 1) * PAGE_SIZE;
    return locationItems.slice(from, from + PAGE_SIZE);
  }, [locationItems, page]);

  const getDraft = (item: OpnameItemRow): OpnameDraft => {
    return (
      drafts[item.id] ?? {
        physicalQuantity: Number(item.quantity),
        uncountableStatus: item.uncountableStatus ?? 'TERSEDIA',
        reasonPreset: 'Lupa dicatat',
        customReason: '',
      }
    );
  };

  const updateDraft = (
    item: OpnameItemRow,
    patch: Partial<OpnameDraft>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [item.id]: {
        ...getDraft(item),
        ...patch,
      },
    }));
  };

  const discrepancies = useMemo(() => {
    return locationItems.filter((item) => {
      const draft = drafts[item.id];
      if (!draft) return false;
      if (item.isUncountable) {
        return (
          draft.uncountableStatus !== (item.uncountableStatus ?? 'TERSEDIA')
        );
      }
      return draft.physicalQuantity !== Number(item.quantity);
    });
  }, [locationItems, drafts]);

  const handleSaveOpname = async () => {
    if (discrepancies.length === 0) return;

    const adjustments = discrepancies.map((item) => {
      const d = getDraft(item);
      const reason =
        d.reasonPreset === 'Lainnya (ketik manual)'
          ? d.customReason.trim() || 'Penyesuaian stok opname'
          : d.reasonPreset;

      return {
        itemId: item.id,
        ...(item.isUncountable
          ? { uncountableStatus: d.uncountableStatus }
          : { physicalQuantity: d.physicalQuantity }),
        reason,
      };
    });

    setSaving(true);
    try {
      const res = await fetch('/api/opname', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adjustments }),
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal menyimpan opname',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Stock Opname Tersimpan',
        message: `${json.savedCount} penyesuaian stok dicatat ke Inventory Ledger.`,
        color: 'teal',
      });

      setDrafts({});
      await syncCatalog();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container size="xl" px={0}>
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Box>
            <Title order={2} size="h3">
              Quick Stock Opname
            </Title>
            <Text size="sm" c="dimmed">
              Cocokkan stok fisik dengan catatan sistem. Hanya item berselisih
              yang dicatat sebagai penyesuaian.
            </Text>
          </Box>

          <Button
            leftSection={<IconCheck size={16} />}
            loading={saving}
            disabled={discrepancies.length === 0}
            onClick={handleSaveOpname}
          >
            Simpan Hasil Opname ({discrepancies.length})
          </Button>
        </Group>

        <Alert
          color="teal"
          variant="light"
          icon={<IconInfoCircle size={18} />}
        >
          <Text size="xs">
            <Text span fw={700}>
              Cara Stock Opname:
            </Text>{' '}
            1. Pilih Lemari/Laci → 2. Ubah angka{' '}
            <Text span fw={700}>
              Stok Fisik
            </Text>{' '}
            jika berbeda dengan rak → 3. Pilih alasan & klik{' '}
            <Text span fw={700}>
              Simpan Hasil Opname
            </Text>
            .
          </Text>
        </Alert>

        <Card p="md" radius="md">
          <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
            <Group gap="xs" wrap="wrap" style={{ flex: 1 }}>
              <Select
                label="Pilih Lemari / Laci yang Dicek"
                searchable
                data={locationOptions}
                value={selectedLocationId}
                onChange={(val) => {
                  setSelectedLocationId(val);
                  setPage(1);
                  setDrafts({});
                }}
                w={{ base: '100%', sm: 280 }}
              />
              <TextInput
                label="Cari Barang"
                placeholder="Ketik nama barang..."
                leftSection={<IconSearch size={16} />}
                value={search}
                onChange={(e) => {
                  setSearch(e.currentTarget.value);
                  setPage(1);
                }}
                w={{ base: '100%', sm: 240 }}
              />
            </Group>

            <Group gap="xs">
              <IconClipboardCheck size={18} color="var(--mantine-color-teal-6)" />
              <Text size="sm" fw={600}>
                {locationItems.length} item • {discrepancies.length} berselisih
              </Text>
            </Group>
          </Group>
        </Card>

        {/* Tampilan Mobile: Kartu besar mudah diisi */}
        <Stack gap="xs" hiddenFrom="sm">
          {locationItems.length === 0 ? (
            <Card p="lg" ta="center">
              <Text size="sm" c="dimmed">
                Tidak ada barang yang cocok di lokasi ini.
              </Text>
            </Card>
          ) : (
            paginatedLocationItems.map((item) => {
              const draft = getDraft(item);
              const systemQty = Number(item.quantity);
              const diff = item.isUncountable
                ? draft.uncountableStatus !==
                  (item.uncountableStatus ?? 'TERSEDIA')
                  ? 1
                  : 0
                : draft.physicalQuantity - systemQty;

              return (
                <Card key={item.id} p="md" radius="md">
                  <Stack gap="xs">
                    <Group justify="space-between" align="flex-start">
                      <Text size="sm" fw={700} style={{ flex: 1 }}>
                        {item.name}
                      </Text>
                      <Badge
                        color={
                          diff > 0 ? 'teal' : diff < 0 ? 'red' : 'gray'
                        }
                        variant={diff === 0 ? 'light' : 'filled'}
                      >
                        {item.isUncountable
                          ? diff !== 0
                            ? 'Berubah'
                            : 'Sama'
                          : `Selisih: ${diff > 0 ? `+${diff}` : diff}`}
                      </Badge>
                    </Group>

                    <Text size="xs" c="dimmed">
                      Stok Sistem:{' '}
                      <Text span fw={700}>
                        {item.isUncountable
                          ? item.uncountableStatus ?? 'TERSEDIA'
                          : `${systemQty} ${item.unit}`}
                      </Text>
                    </Text>

                    {item.isUncountable ? (
                      <SegmentedControl
                        fullWidth
                        size="sm"
                        value={draft.uncountableStatus}
                        onChange={(val) =>
                          updateDraft(item, {
                            uncountableStatus: val as
                              | 'TERSEDIA'
                              | 'SEDIKIT'
                              | 'HABIS',
                          })
                        }
                        data={[
                          { label: 'Tersedia', value: 'TERSEDIA' },
                          { label: 'Sedikit', value: 'SEDIKIT' },
                          { label: 'Habis', value: 'HABIS' },
                        ]}
                      />
                    ) : (
                      <NumberInput
                        label="Stok Fisik di Rak"
                        size="md"
                        min={0}
                        decimalScale={2}
                        value={draft.physicalQuantity}
                        onChange={(val) =>
                          updateDraft(item, {
                            physicalQuantity:
                              typeof val === 'number' ? val : 0,
                          })
                        }
                      />
                    )}

                    {diff !== 0 && (
                      <Stack gap={6}>
                        <Select
                          label="Alasan Penyesuaian"
                          size="sm"
                          data={REASON_PRESETS}
                          value={draft.reasonPreset}
                          onChange={(val) =>
                            updateDraft(item, {
                              reasonPreset: val ?? 'Lupa dicatat',
                            })
                          }
                        />
                        {draft.reasonPreset === 'Lainnya (ketik manual)' && (
                          <TextInput
                            size="sm"
                            placeholder="Ketik alasan..."
                            value={draft.customReason}
                            onChange={(e) =>
                              updateDraft(item, {
                                customReason: e.currentTarget.value,
                              })
                            }
                          />
                        )}
                      </Stack>
                    )}
                  </Stack>
                </Card>
              );
            })
          )}
        </Stack>

        {/* Tampilan Desktop: Tabel Padat */}
        <Card p={0} radius="md" visibleFrom="sm" style={{ overflowX: 'auto' }}>
          <Table striped highlightOnHover verticalSpacing="sm" miw={720}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Nama Barang</Table.Th>
                <Table.Th ta="right">Stok Sistem</Table.Th>
                <Table.Th w={170}>Stok Fisik</Table.Th>
                <Table.Th ta="center">Selisih</Table.Th>
                <Table.Th w={260}>Alasan Penyesuaian</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {locationItems.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <Text size="sm" c="dimmed" ta="center" py="lg">
                      Tidak ada barang di lokasi ini.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ) : (
                paginatedLocationItems.map((item) => {
                  const draft = getDraft(item);
                  const systemQty = Number(item.quantity);
                  const diff = item.isUncountable
                    ? draft.uncountableStatus !==
                      (item.uncountableStatus ?? 'TERSEDIA')
                      ? 1
                      : 0
                    : draft.physicalQuantity - systemQty;

                  return (
                    <Table.Tr key={item.id}>
                      <Table.Td>
                        <Text size="sm" fw={600}>
                          {item.name}
                        </Text>
                      </Table.Td>

                      <Table.Td ta="right">
                        {item.isUncountable ? (
                          <Badge variant="light" color="gray">
                            {item.uncountableStatus ?? 'TERSEDIA'}
                          </Badge>
                        ) : (
                          <Text size="sm" fw={600}>
                            {systemQty} {item.unit}
                          </Text>
                        )}
                      </Table.Td>

                      <Table.Td>
                        {item.isUncountable ? (
                          <SegmentedControl
                            size="xs"
                            value={draft.uncountableStatus}
                            onChange={(val) =>
                              updateDraft(item, {
                                uncountableStatus: val as
                                  | 'TERSEDIA'
                                  | 'SEDIKIT'
                                  | 'HABIS',
                              })
                            }
                            data={[
                              { label: 'Ada', value: 'TERSEDIA' },
                              { label: 'Tipis', value: 'SEDIKIT' },
                              { label: 'Habis', value: 'HABIS' },
                            ]}
                          />
                        ) : (
                          <NumberInput
                            size="xs"
                            min={0}
                            decimalScale={2}
                            value={draft.physicalQuantity}
                            onChange={(val) =>
                              updateDraft(item, {
                                physicalQuantity:
                                  typeof val === 'number' ? val : 0,
                              })
                            }
                          />
                        )}
                      </Table.Td>

                      <Table.Td ta="center">
                        {item.isUncountable ? (
                          diff !== 0 ? (
                            <Badge color="orange" variant="light">
                              Berubah
                            </Badge>
                          ) : (
                            <Badge color="gray" variant="light">
                              Sama
                            </Badge>
                          )
                        ) : (
                          <Badge
                            color={
                              diff > 0 ? 'teal' : diff < 0 ? 'red' : 'gray'
                            }
                            variant={diff === 0 ? 'light' : 'filled'}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </Badge>
                        )}
                      </Table.Td>

                      <Table.Td>
                        {diff !== 0 ? (
                          <Stack gap={4}>
                            <Select
                              size="xs"
                              data={REASON_PRESETS}
                              value={draft.reasonPreset}
                              onChange={(val) =>
                                updateDraft(item, {
                                  reasonPreset: val ?? 'Lupa dicatat',
                                })
                              }
                            />
                            {draft.reasonPreset ===
                              'Lainnya (ketik manual)' && (
                              <TextInput
                                size="xs"
                                placeholder="Ketik alasan..."
                                value={draft.customReason}
                                onChange={(e) =>
                                  updateDraft(item, {
                                    customReason: e.currentTarget.value,
                                  })
                                }
                              />
                            )}
                          </Stack>
                        ) : (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  );
                })
              )}
            </Table.Tbody>
          </Table>
        </Card>

        {locationItems.length > PAGE_SIZE && (
          <Group justify="center" mt="xs">
            <Pagination
              total={Math.ceil(locationItems.length / PAGE_SIZE)}
              value={page}
              onChange={setPage}
              size="sm"
            />
          </Group>
        )}
      </Stack>
    </Container>
  );
}
