'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { DataTable } from 'mantine-datatable';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Modal,
  NumberInput,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconBolt, IconEdit, IconPlus, IconSearch } from '@tabler/icons-react';
import {
  QuickActionDrawer,
  type ActionableItem,
  type LocationOption,
} from '@/components/transactions/QuickActionDrawer';
import { offlineDb } from '@/lib/offline-db';
import { syncCatalog } from '@/lib/sync-manager';

interface ItemsListClientProps {
  /** Admin di mode offline: hanya melihat. */
  readOnly?: boolean;
  initialItems: ActionableItem[];
  locationOptions: LocationOption[];
  isAdmin: boolean;
}

const PAGE_SIZE = 25;

export function ItemsListClient({
  initialItems,
  locationOptions,
  isAdmin,
  readOnly = false,
}: ItemsListClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const [conditionFilter, setConditionFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [selectedItem, setSelectedItem] = useState<ActionableItem | null>(null);
  const [drawerOpened, { open: openDrawer, close: closeDrawer }] =
    useDisclosure(false);

  // Modal Tambah / Edit Barang (Admin)
  const [formOpened, { open: openForm, close: closeForm }] =
    useDisclosure(false);
  const [editingItem, setEditingItem] = useState<ActionableItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formLocationId, setFormLocationId] = useState<string | null>(null);
  const [formCategory, setFormCategory] = useState<'CONSUMABLE' | 'RETURNABLE'>(
    'CONSUMABLE'
  );
  const [formQuantity, setFormQuantity] = useState<number>(0);
  const [formUnit, setFormUnit] = useState('pcs');
  const [formMinStock, setFormMinStock] = useState<number>(1);
  const [formPackageSize, setFormPackageSize] = useState<number | string>('');
  const [formPackageUnit, setFormPackageUnit] = useState<string | null>(null);
  const [formIsUncountable, setFormIsUncountable] = useState(false);
  const [formUncountableStatus, setFormUncountableStatus] = useState<
    'TERSEDIA' | 'SEDIKIT' | 'HABIS'
  >('TERSEDIA');
  const [formConditionStatus, setFormConditionStatus] = useState<
    'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS'
  >('BARU');
  const [formOwnerLabel, setFormOwnerLabel] = useState('Umum Lab');
  const [formNotes, setFormNotes] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  const locationLabelMap = useMemo(
    () => new Map(locationOptions.map((o) => [o.value, o.label])),
    [locationOptions]
  );

  const dexieItems = useLiveQuery(
    () => offlineDb.items.orderBy('name').toArray(),
    []
  );

  const items: ActionableItem[] = useMemo(() => {
    if (dexieItems && dexieItems.length > 0) {
      return dexieItems.map((row) => ({
        ...row,
        locationName: locationLabelMap.get(row.locationId) ?? '-',
      }));
    }
    return initialItems;
  }, [dexieItems, initialItems, locationLabelMap]);

  const ownerOptions = useMemo(() => {
    const owners = Array.from(new Set(items.map((i) => i.ownerLabel))).sort();
    return owners.map((o) => ({ value: o, label: o }));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (locationFilter && item.locationId !== locationFilter) return false;
      if (ownerFilter && item.ownerLabel !== ownerFilter) return false;
      if (conditionFilter && item.conditionStatus !== conditionFilter)
        return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.ownerLabel.toLowerCase().includes(q) ||
        item.locationName.toLowerCase().includes(q)
      );
    });
  }, [items, search, locationFilter, ownerFilter, conditionFilter]);

  const paginatedRecords = useMemo(() => {
    const from = (page - 1) * PAGE_SIZE;
    return filtered.slice(from, from + PAGE_SIZE);
  }, [filtered, page]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormName('');
    setFormLocationId(locationOptions[0]?.value ?? null);
    setFormCategory('CONSUMABLE');
    setFormQuantity(1);
    setFormUnit('pcs');
    setFormMinStock(1);
    setFormPackageSize('');
    setFormPackageUnit(null);
    setFormIsUncountable(false);
    setFormUncountableStatus('TERSEDIA');
    setFormConditionStatus('BARU');
    setFormOwnerLabel('Umum Lab');
    setFormNotes('');
    openForm();
  };

  const handleOpenEdit = (item: ActionableItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormLocationId(item.locationId);
    setFormCategory(item.category);
    setFormQuantity(Number(item.quantity));
    setFormUnit(item.unit);
    setFormMinStock(Number(item.minStock));
    setFormPackageSize(
      item.packageSize !== null ? Number(item.packageSize) : ''
    );
    setFormPackageUnit(item.packageUnit);
    setFormIsUncountable(item.isUncountable);
    setFormUncountableStatus(item.uncountableStatus ?? 'TERSEDIA');
    setFormConditionStatus(item.conditionStatus);
    setFormOwnerLabel(item.ownerLabel);
    setFormNotes(item.notes ?? '');
    openForm();
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formLocationId) {
      notifications.show({
        title: 'Validasi',
        message: 'Nama barang dan lokasi wajib diisi.',
        color: 'orange',
      });
      return;
    }

    setSavingForm(true);
    try {
      const pkgSizeNum =
        typeof formPackageSize === 'number'
          ? formPackageSize
          : formPackageSize.trim()
            ? Number(formPackageSize)
            : null;

      const payload = {
        name: formName.trim(),
        locationId: formLocationId,
        category: formCategory,
        quantity: formIsUncountable ? 0 : formQuantity,
        unit: formUnit.trim() || 'pcs',
        minStock: formIsUncountable ? 0 : formMinStock,
        packageSize: pkgSizeNum && pkgSizeNum > 0 ? pkgSizeNum : null,
        packageUnit: pkgSizeNum && pkgSizeNum > 0 ? formPackageUnit || 'g' : null,
        isUncountable: formIsUncountable,
        uncountableStatus: formIsUncountable ? formUncountableStatus : null,
        conditionStatus: formConditionStatus,
        ownerLabel: formOwnerLabel.trim() || 'Umum Lab',
        notes: formNotes.trim() || null,
      };

      const url = editingItem ? `/api/items/${editingItem.id}` : '/api/items';
      const method = editingItem ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal menyimpan',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Berhasil',
        message: editingItem
          ? 'Data barang diperbarui.'
          : 'Barang baru ditambahkan.',
        color: 'teal',
      });

      closeForm();
      await syncCatalog();
      router.refresh();
    } finally {
      setSavingForm(false);
    }
  };

  return (
    <Container size="xl" px={0}>
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Box>
            <Title order={2} size="h3">
              Inventaris Barang
            </Title>
            <Text size="sm" c="dimmed">
              Daftar master barang laboratorium ({filtered.length} dari{' '}
              {items.length} item). Ketuk baris untuk aksi cepat.
            </Text>
          </Box>

          {isAdmin && (
            <Button leftSection={<IconPlus size={16} />} onClick={handleOpenAdd}>
              Tambah Barang
            </Button>
          )}
        </Group>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="xs">
          <TextInput
            placeholder="Cari nama barang..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => {
              setSearch(e.currentTarget.value);
              setPage(1);
            }}
          />
          <Select
            placeholder="Semua Lemari / Laci"
            clearable
            searchable
            data={locationOptions}
            value={locationFilter}
            onChange={(val) => {
              setLocationFilter(val);
              setPage(1);
            }}
          />
          <Select
            placeholder="Semua Pemilik"
            clearable
            data={ownerOptions}
            value={ownerFilter}
            onChange={(val) => {
              setOwnerFilter(val);
              setPage(1);
            }}
          />
          <Select
            placeholder="Semua Status Kemasan"
            clearable
            data={[
              { value: 'BARU', label: 'Baru' },
              { value: 'TERBUKA', label: 'Terbuka' },
              { value: 'BEKAS', label: 'Bekas' },
              { value: 'HABIS', label: 'Habis' },
            ]}
            value={conditionFilter}
            onChange={(val) => {
              setConditionFilter(val);
              setPage(1);
            }}
          />
        </SimpleGrid>

        {/* Tampilan Mobile: Kartu sentuh besar */}
        <Stack gap="xs" hiddenFrom="sm">
          {paginatedRecords.length === 0 ? (
            <Card p="lg" ta="center">
              <Text size="sm" c="dimmed">
                Tidak ada barang yang cocok.
              </Text>
            </Card>
          ) : (
            paginatedRecords.map((item) => {
              const qtyNum = Number(item.quantity);
              const isLow =
                !item.isUncountable && qtyNum <= Number(item.minStock);

              return (
                <Card
                  key={item.id}
                  p="sm"
                  radius="md"
                  onClick={() => {
                    if (readOnly) return;
                    if (isAdmin) {
                      handleOpenEdit(item);
                    } else {
                      setSelectedItem(item);
                      openDrawer();
                    }
                  }}
                  style={{ cursor: 'pointer', minHeight: 64 }}
                >
                  <Group justify="space-between" wrap="nowrap" gap="xs">
                    <Box style={{ flex: 1 }}>
                      <Text size="sm" fw={700} lh={1.3}>
                        {item.name}
                      </Text>
                      <Group gap={6} mt={4} wrap="wrap">
                        <Badge size="xs" color="cyan" variant="light">
                          {item.locationName}
                        </Badge>
                        <Badge
                          size="xs"
                          color={
                            item.conditionStatus === 'HABIS'
                              ? 'red'
                              : item.conditionStatus === 'TERBUKA'
                                ? 'blue'
                                : 'teal'
                          }
                          variant="outline"
                        >
                          {item.conditionStatus}
                        </Badge>
                        {item.ownerLabel !== 'Umum Lab' && (
                          <Badge size="xs" color="yellow" variant="filled">
                            Milik: {item.ownerLabel}
                          </Badge>
                        )}
                        {item.activeBorrowers &&
                          item.activeBorrowers.length > 0 && (
                            <Badge size="xs" color="indigo" variant="light">
                              Dipinjam: {item.activeBorrowers.join(', ')}
                            </Badge>
                          )}
                      </Group>
                    </Box>

                    <Box ta="right" style={{ flexShrink: 0 }}>
                      {item.isUncountable ? (
                        <Badge
                          color={
                            item.uncountableStatus === 'HABIS' ? 'red' : 'teal'
                          }
                        >
                          {item.uncountableStatus ?? 'TERSEDIA'}
                        </Badge>
                      ) : (
                        <Text fw={800} size="md" c={isLow ? 'red.7' : 'teal.7'}>
                          {qtyNum} {item.unit}
                        </Text>
                      )}
                    </Box>
                  </Group>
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
          records={paginatedRecords}
          totalRecords={filtered.length}
          recordsPerPage={PAGE_SIZE}
          page={page}
          onPageChange={setPage}
          noRecordsText="Tidak ada barang yang cocok."
          paginationText={({ from, to, totalRecords }) =>
            `${from}–${to} dari ${totalRecords} barang`
          }
          onRowClick={({ record }) => {
            if (readOnly) return;
            if (isAdmin) {
              handleOpenEdit(record);
            } else {
              setSelectedItem(record);
              openDrawer();
            }
          }}
          columns={[
            {
              accessor: 'name',
              title: 'Nama Barang',
              render: (item) => (
                <Box>
                  <Text size="sm" fw={600}>
                    {item.name}
                  </Text>
                  {item.ownerLabel !== 'Umum Lab' && (
                    <Badge size="xs" color="yellow" variant="filled" mt={2}>
                      Milik: {item.ownerLabel}
                    </Badge>
                  )}
                </Box>
              ),
            },
            {
              accessor: 'locationName',
              title: 'Lokasi',
              render: (item) => (
                <Badge size="sm" color="cyan" variant="light">
                  {item.locationName}
                </Badge>
              ),
            },
            {
              accessor: 'quantity',
              title: 'Stok',
              textAlign: 'right',
              render: (item) => {
                const qtyNum = Number(item.quantity);
                const isLow =
                  !item.isUncountable && qtyNum <= Number(item.minStock);

                if (item.isUncountable) {
                  return (
                    <Badge
                      color={
                        item.uncountableStatus === 'HABIS'
                          ? 'red'
                          : item.uncountableStatus === 'SEDIKIT'
                            ? 'orange'
                            : 'teal'
                      }
                    >
                      {item.uncountableStatus ?? 'TERSEDIA'}
                    </Badge>
                  );
                }

                return (
                  <Box ta="right">
                    <Text fw={700} size="sm" c={isLow ? 'red.7' : 'teal.7'}>
                      {qtyNum} {item.unit}
                    </Text>
                    {item.packageSize && item.packageUnit && (
                      <Text size="11px" c="dimmed">
                        @ {Number(item.packageSize)} {item.packageUnit}
                      </Text>
                    )}
                  </Box>
                );
              },
            },
            {
              accessor: 'conditionStatus',
              title: 'Status',
              render: (item) => (
                <Stack gap={2}>
                  <Badge
                    size="xs"
                    color={
                      item.conditionStatus === 'HABIS'
                        ? 'red'
                        : item.conditionStatus === 'TERBUKA'
                          ? 'blue'
                          : item.conditionStatus === 'BEKAS'
                            ? 'orange'
                            : 'teal'
                    }
                    variant="light"
                  >
                    {item.conditionStatus}
                  </Badge>
                  {item.openRemaining !== null && item.packageUnit && (
                    <Text size="10px" c="dimmed">
                      Sisa ~{Number(item.openRemaining)} {item.packageUnit}
                    </Text>
                  )}
                </Stack>
              ),
            },
            {
              accessor: 'actions',
              title: 'Aksi',
              textAlign: 'right',
              render: (item) => (
                <Group
                  gap={4}
                  justify="flex-end"
                  wrap="nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isAdmin && !readOnly && (
                    <Tooltip label="Catat Pemakaian / Pinjam">
                      <ActionIcon
                        variant="light"
                        color="teal"
                        onClick={() => {
                          setSelectedItem(item);
                          openDrawer();
                        }}
                        aria-label={`Aksi ${item.name}`}
                      >
                        <IconBolt size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  {isAdmin && (
                    <Tooltip label="Edit Master Barang">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        onClick={() => handleOpenEdit(item)}
                        aria-label={`Edit ${item.name}`}
                      >
                        <IconEdit size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </Group>
              ),
            },
          ]}
        />
        </Box>
      </Stack>

      <QuickActionDrawer
        item={selectedItem}
        opened={drawerOpened}
        onClose={closeDrawer}
        locationOptions={locationOptions}
        // Daftar diperbarui sendiri dari IndexedDB; SyncProvider memuat ulang halaman saat ada sinyal.
        onSuccess={() => {}}
      />

      {/* Modal Tambah / Edit Barang (Admin) */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={editingItem ? 'Edit Master Barang' : 'Tambah Barang Baru'}
        size="lg"
        centered
      >
        <form onSubmit={handleSaveMaster}>
          <Stack gap="sm">
            <TextInput
              label="Nama Barang / Bahan"
              required
              value={formName}
              onChange={(e) => setFormName(e.currentTarget.value)}
            />

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <Select
                label="Lokasi (Lemari / Laci)"
                searchable
                required
                data={locationOptions}
                value={formLocationId}
                onChange={setFormLocationId}
              />
              <Select
                label="Kategori"
                data={[
                  { value: 'CONSUMABLE', label: 'Habis Pakai (Consumable)' },
                  { value: 'RETURNABLE', label: 'Alat Pinjam (Returnable)' },
                ]}
                value={formCategory}
                onChange={(v) =>
                  setFormCategory((v as 'CONSUMABLE' | 'RETURNABLE') ?? 'CONSUMABLE')
                }
              />
            </SimpleGrid>

            <Switch
              label='Barang Tidak Terhitung (misal "banyak")'
              checked={formIsUncountable}
              onChange={(e) => setFormIsUncountable(e.currentTarget.checked)}
            />

            {formIsUncountable ? (
              <Select
                label="Status Ketersediaan"
                data={[
                  { value: 'TERSEDIA', label: 'Tersedia' },
                  { value: 'SEDIKIT', label: 'Sedikit' },
                  { value: 'HABIS', label: 'Habis' },
                ]}
                value={formUncountableStatus}
                onChange={(v) =>
                  setFormUncountableStatus(
                    (v as 'TERSEDIA' | 'SEDIKIT' | 'HABIS') ?? 'TERSEDIA'
                  )
                }
              />
            ) : (
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                <NumberInput
                  label="Jumlah Stok"
                  min={0}
                  decimalScale={2}
                  value={formQuantity}
                  onChange={(v) =>
                    setFormQuantity(typeof v === 'number' ? v : 0)
                  }
                />
                <TextInput
                  label="Satuan Wadah"
                  placeholder="pcs / botol / dus"
                  value={formUnit}
                  onChange={(e) => setFormUnit(e.currentTarget.value)}
                />
                <NumberInput
                  label="Batas Min. Stok"
                  min={0}
                  decimalScale={2}
                  value={formMinStock}
                  onChange={(v) =>
                    setFormMinStock(typeof v === 'number' ? v : 0)
                  }
                />
              </SimpleGrid>
            )}

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <NumberInput
                label="Ukuran Kemasan (Opsional)"
                placeholder="Misal: 500"
                min={0}
                decimalScale={2}
                value={formPackageSize}
                onChange={setFormPackageSize}
              />
              <Select
                label="Satuan Kemasan"
                placeholder="Pilih g / kg / ml / L"
                clearable
                data={['g', 'kg', 'ml', 'L']}
                value={formPackageUnit}
                onChange={setFormPackageUnit}
              />
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <Select
                label="Status Kondisi"
                data={[
                  { value: 'BARU', label: 'Baru' },
                  { value: 'TERBUKA', label: 'Terbuka' },
                  { value: 'BEKAS', label: 'Bekas' },
                  { value: 'HABIS', label: 'Habis' },
                ]}
                value={formConditionStatus}
                onChange={(v) =>
                  setFormConditionStatus(
                    (v as 'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS') ?? 'BARU'
                  )
                }
              />
              <TextInput
                label="Kepemilikan"
                placeholder="Umum Lab / Pak Hubby"
                value={formOwnerLabel}
                onChange={(e) => setFormOwnerLabel(e.currentTarget.value)}
              />
            </SimpleGrid>

            <Textarea
              label="Catatan (Opsional)"
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.currentTarget.value)}
            />

            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={closeForm}>
                Batal
              </Button>
              <Button type="submit" loading={savingForm}>
                Simpan Barang
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Container>
  );
}
