'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconClipboardCheck } from '@tabler/icons-react';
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
  const [drafts, setDrafts] = useState<Record<string, OpnameDraft>>({});
  const [saving, setSaving] = useState(false);

  const locationItems = useMemo(() => {
    if (!selectedLocationId) return [];
    return allItems.filter((i) => i.locationId === selectedLocationId);
  }, [allItems, selectedLocationId]);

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

        <Card p="md" radius="md">
          <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
            <Select
              label="Pilih Lemari / Laci yang Dicek"
              searchable
              data={locationOptions}
              value={selectedLocationId}
              onChange={(val) => {
                setSelectedLocationId(val);
                setDrafts({});
              }}
              w={{ base: '100%', sm: 360 }}
            />

            <Group gap="xs">
              <IconClipboardCheck size={18} color="var(--mantine-color-teal-6)" />
              <Text size="sm" fw={600}>
                {locationItems.length} item di lokasi • {discrepancies.length}{' '}
                berselisih
              </Text>
            </Group>
          </Group>
        </Card>

        <Card p={0} radius="md" style={{ overflowX: 'auto' }}>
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
                locationItems.map((item) => {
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
      </Stack>
    </Container>
  );
}
