'use client';

import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Drawer,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Tabs,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconArrowsExchange,
  IconCheck,
  IconDropletOff,
  IconMinus,
  IconPlus,
} from '@tabler/icons-react';
import { submitTransactionOfflineAware } from '@/lib/sync-manager';
import { getCompatibleUnits } from '@/lib/units';

export interface ActionableItem {
  id: string;
  locationId: string;
  name: string;
  category: 'CONSUMABLE' | 'RETURNABLE';
  quantity: string;
  unit: string;
  packageSize: string | null;
  packageUnit: string | null;
  openRemaining: string | null;
  conditionStatus: 'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS';
  isUncountable: boolean;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
  ownerLabel: string;
  minStock: string;
  notes: string | null;
  locationName: string;
  activeBorrowers?: string[];
}

export interface LocationOption {
  value: string;
  label: string;
}

interface QuickActionDrawerProps {
  item: ActionableItem | null;
  opened: boolean;
  onClose: () => void;
  locationOptions: LocationOption[];
  onSuccess: (updatedItem: ActionableItem | null, actionType: string) => void;
}

export function QuickActionDrawer({
  item,
  opened,
  onClose,
  locationOptions,
  onSuccess,
}: QuickActionDrawerProps) {
  if (!item) return null;

  const isChemical = Boolean(item.packageSize && item.packageUnit);
  const currentQtyNum = Number(item.quantity);

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      size="auto"
      withCloseButton
      styles={{
        content: {
          borderTopLeftRadius: 'var(--mantine-radius-lg)',
          borderTopRightRadius: 'var(--mantine-radius-lg)',
          maxWidth: 640,
          marginInline: 'auto',
          paddingBottom: 'env(safe-area-inset-bottom)',
        },
      }}
      title={
        <Box>
          <Text fw={700} size="md" lh={1.2}>
            {item.name}
          </Text>
          <Group gap={6} mt={4}>
            <Badge size="xs" color="teal" variant="light">
              {item.isUncountable
                ? item.uncountableStatus ?? 'TERSEDIA'
                : `Stok: ${currentQtyNum} ${item.unit}`}
            </Badge>
            {isChemical && (
              <Badge size="xs" color="blue" variant="light">
                @ {Number(item.packageSize)} {item.packageUnit}
              </Badge>
            )}
            {item.openRemaining !== null && item.packageUnit && (
              <Badge size="xs" color="cyan" variant="outline">
                Sisa terbuka: ~{Number(item.openRemaining)} {item.packageUnit}
              </Badge>
            )}
          </Group>
        </Box>
      }
    >
      <QuickActionDrawerContent
        key={item.id}
        item={item}
        locationOptions={locationOptions}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    </Drawer>
  );
}

interface QuickActionDrawerContentProps {
  item: ActionableItem;
  locationOptions: LocationOption[];
  onClose: () => void;
  onSuccess: (updatedItem: ActionableItem | null, actionType: string) => void;
}

function QuickActionDrawerContent({
  item,
  locationOptions,
  onClose,
  onSuccess,
}: QuickActionDrawerContentProps) {
  const compatibleUnits = getCompatibleUnits(item.packageUnit);
  const isChemical = Boolean(item.packageSize && item.packageUnit);
  const currentQtyNum = Number(item.quantity);

  const [activeTab, setActiveTab] = useState<string | null>('action');
  const [qty, setQty] = useState<number>(1);
  const [usageAmount, setUsageAmount] = useState<number | string>('');
  const [usageUnit, setUsageUnit] = useState<string>(
    compatibleUnits[0] ?? item.packageUnit ?? 'g'
  );
  const [returnableMode, setReturnableMode] = useState<'BORROW' | 'RETURN'>(
    'BORROW'
  );
  const [myBorrowedQty, setMyBorrowedQty] = useState<number>(0);

  useEffect(() => {
    if (item.category !== 'RETURNABLE') return;
    let cancelled = false;
    fetch('/api/transactions?mine=1&limit=100')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.data) return;
        let active = 0;
        for (const tx of json.data as Array<{
          itemId: string;
          type: string;
          quantityDelta: string;
        }>) {
          if (tx.itemId !== item.id) continue;
          const abs = Math.abs(Number(tx.quantityDelta));
          if (tx.type === 'BORROW') active += abs;
          else if (tx.type === 'RETURN') active -= abs;
        }
        setMyBorrowedQty(Math.max(0, active));
      })
      .catch(() => {
        // Abaikan jika offline
      });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.category]);
  const [uncountableVal, setUncountableVal] = useState<
    'TERSEDIA' | 'SEDIKIT' | 'HABIS'
  >(item.uncountableStatus ?? 'TERSEDIA');
  const [researchActivity, setResearchActivity] = useState('');
  const [targetLocationId, setTargetLocationId] = useState<string | null>(null);
  const [transferNotes, setTransferNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submitTransaction = async (
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setSubmitting(true);
    try {
      const result = await submitTransactionOfflineAware({
        itemId: item.id,
        type: payload.type as
          | 'IN'
          | 'OUT_USE'
          | 'BORROW'
          | 'RETURN'
          | 'OPEN_BOTTLE'
          | 'FINISH_BOTTLE'
          | 'TRANSFER'
          | 'OPNAME_ADJUST',
        quantityDelta:
          typeof payload.quantityDelta === 'number'
            ? payload.quantityDelta
            : undefined,
        usageAmount:
          typeof payload.usageAmount === 'number' ? payload.usageAmount : null,
        usageUnit:
          typeof payload.usageUnit === 'string' ? payload.usageUnit : null,
        toLocationId:
          typeof payload.toLocationId === 'string'
            ? payload.toLocationId
            : null,
        uncountableStatus:
          (payload.uncountableStatus as 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null) ??
          null,
        researchActivity:
          typeof payload.researchActivity === 'string'
            ? payload.researchActivity
            : null,
        notes: typeof payload.notes === 'string' ? payload.notes : null,
      });

      if (result.queued) {
        notifications.show({
          title: 'Antrean Offline',
          message: 'Tersimpan di HP — otomatis terkirim saat sinyal kembali.',
          color: 'orange',
        });
      } else {
        notifications.show({
          title: 'Tersimpan',
          message: successMsg,
          color: 'teal',
        });
      }

      const updated: ActionableItem | null = result.item
        ? {
            ...item,
            locationId: result.item.locationId,
            quantity: result.item.quantity,
            openRemaining: result.item.openRemaining,
            conditionStatus: result.item.conditionStatus,
            uncountableStatus: result.item.uncountableStatus,
          }
        : null;

      onSuccess(updated, String(payload.type));
      onClose();
    } catch (err) {
      notifications.show({
        title: 'Gagal menyimpan',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat mencatat transaksi.',
        color: 'red',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimaryAction = async () => {
    if (item.isUncountable) {
      await submitTransaction(
        {
          type: 'OUT_USE',
          uncountableStatus: uncountableVal,
          researchActivity: researchActivity.trim() || null,
        },
        `Status ${item.name} diperbarui menjadi ${uncountableVal}.`
      );
      return;
    }

    if (isChemical) {
      const numericUsage =
        typeof usageAmount === 'number'
          ? usageAmount
          : usageAmount.trim()
            ? Number(usageAmount)
            : null;

      await submitTransaction(
        {
          type: numericUsage && numericUsage > 0 ? 'OUT_USE' : 'OPEN_BOTTLE',
          usageAmount: numericUsage && numericUsage > 0 ? numericUsage : null,
          usageUnit: numericUsage && numericUsage > 0 ? usageUnit : null,
          researchActivity: researchActivity.trim() || null,
        },
        numericUsage && numericUsage > 0
          ? `Pemakaian ${numericUsage} ${usageUnit} ${item.name} dicatat.`
          : `${item.name} ditandai sudah dibuka.`
      );
      return;
    }

    if (item.category === 'RETURNABLE') {
      await submitTransaction(
        {
          type: returnableMode,
          quantityDelta: qty,
          researchActivity: researchActivity.trim() || null,
        },
        returnableMode === 'BORROW'
          ? `Peminjaman ${qty} ${item.unit} ${item.name} dicatat.`
          : `Pengembalian ${qty} ${item.unit} ${item.name} dicatat.`
      );
      return;
    }

    await submitTransaction(
      {
        type: 'OUT_USE',
        quantityDelta: qty,
        researchActivity: researchActivity.trim() || null,
      },
      `Pengambilan ${qty} ${item.unit} ${item.name} dicatat.`
    );
  };

  const handleFinishBottle = async () => {
    await submitTransaction(
      {
        type: 'FINISH_BOTTLE',
        researchActivity: researchActivity.trim() || null,
      },
      `1 ${item.unit} ${item.name} ditandai habis.`
    );
  };

  const handleTransfer = async () => {
    if (!targetLocationId) return;
    await submitTransaction(
      {
        type: 'TRANSFER',
        toLocationId: targetLocationId,
        notes: transferNotes.trim() || null,
      },
      `${item.name} berhasil dipindahkan.`
    );
  };

  const filteredLocationOptions = locationOptions.filter(
    (opt) => opt.value !== item.locationId
  );

  return (
    <Tabs value={activeTab} onChange={setActiveTab} variant="pills" mt="xs">
      <Tabs.List grow mb="md">
        <Tabs.Tab value="action">Catat Pemakaian</Tabs.Tab>
        <Tabs.Tab
          value="transfer"
          leftSection={<IconArrowsExchange size={15} />}
        >
          Pindah Lokasi
        </Tabs.Tab>
      </Tabs.List>

      <Tabs.Panel value="action">
        <Stack gap="md">
          {item.activeBorrowers && item.activeBorrowers.length > 0 && (
            <Alert color="indigo" variant="light" py="xs">
              <Text size="xs">
                <Text span fw={700}>
                  Sedang dipinjam oleh:
                </Text>{' '}
                {item.activeBorrowers.join(', ')}
              </Text>
            </Alert>
          )}
          {item.isUncountable ? (
            <Stack gap="xs">
              <Text size="xs" fw={600} c="dimmed">
                Status Ketersediaan Barang
              </Text>
              <SegmentedControl
                fullWidth
                size="md"
                value={uncountableVal}
                onChange={(val) =>
                  setUncountableVal(val as 'TERSEDIA' | 'SEDIKIT' | 'HABIS')
                }
                data={[
                  { label: 'Tersedia', value: 'TERSEDIA' },
                  { label: 'Sedikit', value: 'SEDIKIT' },
                  { label: 'Habis', value: 'HABIS' },
                ]}
              />
            </Stack>
          ) : isChemical ? (
            <Stack gap="sm">
              <Group align="flex-end" gap="xs" wrap="nowrap">
                <NumberInput
                  label="Jumlah dipakai (opsional)"
                  placeholder="Kosongkan jika hanya buka segel"
                  decimalScale={2}
                  min={0}
                  size="md"
                  value={usageAmount}
                  onChange={setUsageAmount}
                  style={{ flex: 1 }}
                />
                {compatibleUnits.length > 0 && (
                  <SegmentedControl
                    size="md"
                    value={usageUnit}
                    onChange={setUsageUnit}
                    data={compatibleUnits.map((u) => ({ label: u, value: u }))}
                  />
                )}
              </Group>
            </Stack>
          ) : (
            <Stack gap="sm">
              {item.category === 'RETURNABLE' && (
                <Stack gap={4}>
                  <SegmentedControl
                    fullWidth
                    size="md"
                    value={returnableMode}
                    onChange={(v) => setReturnableMode(v as 'BORROW' | 'RETURN')}
                    data={[
                      { label: 'Pinjam Alat', value: 'BORROW' },
                      {
                        label:
                          myBorrowedQty > 0
                            ? `Kembalikan (${myBorrowedQty})`
                            : 'Kembalikan Alat',
                        value: 'RETURN',
                        disabled: myBorrowedQty <= 0,
                      },
                    ]}
                  />
                  {myBorrowedQty <= 0 && (
                    <Text size="11px" c="dimmed">
                      Anda tidak memiliki pinjaman aktif untuk alat ini.
                    </Text>
                  )}
                </Stack>
              )}

              <Box>
                <Text size="xs" fw={600} c="dimmed" mb={6}>
                  Jumlah ({item.unit})
                </Text>
                <Group gap="sm" align="center" wrap="nowrap">
                  <ActionIcon
                    size={48}
                    variant="light"
                    color="teal"
                    onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                    aria-label="Kurangi jumlah"
                  >
                    <IconMinus size={22} />
                  </ActionIcon>

                  <NumberInput
                    value={qty}
                    onChange={(val) =>
                      setQty(typeof val === 'number' && val >= 1 ? val : 1)
                    }
                    min={1}
                    max={
                      item.category === 'RETURNABLE' &&
                      returnableMode === 'RETURN'
                        ? Math.max(1, myBorrowedQty)
                        : Math.max(1, currentQtyNum)
                    }
                    size="md"
                    styles={{
                      input: { textAlign: 'center', fontWeight: 700, height: 48 },
                    }}
                    style={{ flex: 1 }}
                  />

                  <ActionIcon
                    size={48}
                    variant="light"
                    color="teal"
                    onClick={() => setQty((prev) => prev + 1)}
                    aria-label="Tambah jumlah"
                  >
                    <IconPlus size={22} />
                  </ActionIcon>
                </Group>
              </Box>
            </Stack>
          )}

          <TextInput
            label="Kegiatan Riset / Catatan (Opsional)"
            placeholder="Contoh: Uji sampel komposit / praktikum"
            size="md"
            value={researchActivity}
            onChange={(e) => setResearchActivity(e.currentTarget.value)}
          />

          <Button
            fullWidth
            size="md"
            h={48}
            leftSection={<IconCheck size={18} />}
            loading={submitting}
            onClick={handlePrimaryAction}
          >
            {item.isUncountable
              ? 'Simpan Status'
              : isChemical
                ? 'Catat Pemakaian / Tandai Dibuka'
                : item.category === 'RETURNABLE'
                  ? returnableMode === 'BORROW'
                    ? 'Simpan Peminjaman'
                    : 'Simpan Pengembalian'
                  : 'Simpan Pengambilan'}
          </Button>

          {isChemical && (
            <Button
              fullWidth
              size="md"
              h={44}
              color="red"
              variant="light"
              leftSection={<IconDropletOff size={18} />}
              loading={submitting}
              disabled={currentQtyNum <= 0}
              onClick={handleFinishBottle}
            >
              Tandai Botol Habis (-1 {item.unit})
            </Button>
          )}
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="transfer">
        <Stack gap="md">
          <Select
            label="Pindahkan ke Lemari / Laci"
            placeholder="Pilih lokasi tujuan..."
            searchable
            size="md"
            data={filteredLocationOptions}
            value={targetLocationId}
            onChange={setTargetLocationId}
          />

          <TextInput
            label="Catatan Perpindahan (Opsional)"
            placeholder="Contoh: Dipindah karena rak penuh"
            size="md"
            value={transferNotes}
            onChange={(e) => setTransferNotes(e.currentTarget.value)}
          />

          <Button
            fullWidth
            size="md"
            h={48}
            color="cyan"
            leftSection={<IconArrowsExchange size={18} />}
            loading={submitting}
            disabled={!targetLocationId}
            onClick={handleTransfer}
          >
            Simpan Perpindahan Lokasi
          </Button>
        </Stack>
      </Tabs.Panel>
    </Tabs>
  );
}
