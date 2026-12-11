'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Accordion,
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Container,
  Divider,
  Group,
  Loader,
  Modal,
  ScrollArea,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconArrowsExchange,
  IconBox,
  IconEdit,
  IconExternalLink,
  IconFolderPlus,
  IconPlus,
  IconPrinter,
  IconQrcode,
  IconSearch,
} from '@tabler/icons-react';
import type { CabinetWithDrawers, DrawerWithCount } from '@/lib/locations';

interface LocationItemSummary {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  ownerLabel: string;
  isUncountable: boolean;
}

interface LocationsManagerClientProps {
  initialCabinets: CabinetWithDrawers[];
  isAdmin: boolean;
}

export function LocationsManagerClient({
  initialCabinets,
  isAdmin,
}: LocationsManagerClientProps) {
  const router = useRouter();
  const [cabinets, setCabinets] = useState<CabinetWithDrawers[]>(initialCabinets);
  const [search, setSearch] = useState('');

  // Modal Tambah/Edit Lokasi
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<'CABINET' | 'DRAWER'>('CABINET');
  const [formParentId, setFormParentId] = useState<string | null>(null);
  const [formParentName, setFormParentName] = useState<string>('');
  const [formName, setFormName] = useState('');
  const [formQrCode, setFormQrCode] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Modal Pindahkan Item ke Laci
  const [moveOpened, { open: openMove, close: closeMove }] = useDisclosure(false);
  const [moveCabinet, setMoveCabinet] = useState<CabinetWithDrawers | null>(null);
  const [cabinetItems, setCabinetItems] = useState<LocationItemSummary[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [targetDrawerId, setTargetDrawerId] = useState<string | null>(null);
  const [movingItems, setMovingItems] = useState(false);

  const refreshData = async () => {
    const res = await fetch('/api/locations');
    if (res.ok) {
      const json = await res.json();
      setCabinets(json.data ?? []);
    }
    router.refresh();
  };

  const suggestCabinetQr = () => {
    let max = 0;
    for (const c of cabinets) {
      const m = c.qrCode.match(/^LM-(\d+)$/i);
      if (m && Number(m[1]) > max) max = Number(m[1]);
    }
    return `LM-${String(max + 1).padStart(2, '0')}`;
  };

  const suggestDrawerQr = (cabinet: CabinetWithDrawers) => {
    let max = 0;
    for (const d of cabinet.drawers) {
      const m = d.qrCode.match(/-LC-(\d+)$/i);
      if (m && Number(m[1]) > max) max = Number(m[1]);
    }
    return `${cabinet.qrCode}-LC-${String(max + 1).padStart(2, '0')}`;
  };

  const handleOpenAddCabinet = () => {
    setEditingId(null);
    setFormType('CABINET');
    setFormParentId(null);
    setFormParentName('');
    setFormName('');
    setFormQrCode(suggestCabinetQr());
    setFormDescription('');
    openForm();
  };

  const handleOpenAddDrawer = (cabinet: CabinetWithDrawers) => {
    setEditingId(null);
    setFormType('DRAWER');
    setFormParentId(cabinet.id);
    setFormParentName(cabinet.name);
    setFormName('');
    setFormQrCode(suggestDrawerQr(cabinet));
    setFormDescription('');
    openForm();
  };

  const handleOpenEdit = (loc: CabinetWithDrawers | DrawerWithCount, parentName?: string) => {
    setEditingId(loc.id);
    setFormType(loc.type);
    setFormParentId(loc.parentId);
    setFormParentName(parentName ?? '');
    setFormName(loc.name);
    setFormQrCode(loc.qrCode);
    setFormDescription(loc.description ?? '');
    openForm();
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      notifications.show({
        title: 'Validasi',
        message: 'Nama lokasi wajib diisi.',
        color: 'orange',
      });
      return;
    }

    setSavingForm(true);
    try {
      const url = editingId ? `/api/locations/${editingId}` : '/api/locations';
      const method = editingId ? 'PATCH' : 'POST';
      const payload = editingId
        ? {
            name: formName.trim(),
            qrCode: formQrCode.trim().toUpperCase(),
            description: formDescription.trim() || null,
          }
        : {
            name: formName.trim(),
            type: formType,
            parentId: formParentId,
            qrCode: formQrCode.trim().toUpperCase() || undefined,
            description: formDescription.trim() || null,
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal menyimpan',
          message: json.error ?? 'Terjadi kesalahan saat menyimpan lokasi.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Berhasil',
        message: editingId
          ? 'Data lokasi diperbarui.'
          : `${formType === 'CABINET' ? 'Lemari' : 'Laci'} baru ditambahkan.`,
        color: 'teal',
      });
      closeForm();
      await refreshData();
    } finally {
      setSavingForm(false);
    }
  };

  const handleOpenMoveItems = async (cabinet: CabinetWithDrawers) => {
    setMoveCabinet(cabinet);
    setSelectedItemIds([]);
    setItemSearch('');
    setTargetDrawerId(cabinet.drawers[0]?.id ?? null);
    openMove();

    setLoadingItems(true);
    try {
      const res = await fetch(`/api/locations/${cabinet.id}`);
      if (res.ok) {
        const json = await res.json();
        setCabinetItems(json.data ?? []);
      } else {
        setCabinetItems([]);
      }
    } finally {
      setLoadingItems(false);
    }
  };

  const handleSubmitMove = async () => {
    if (!targetDrawerId || selectedItemIds.length === 0) return;
    setMovingItems(true);
    try {
      const res = await fetch('/api/locations/move-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemIds: selectedItemIds,
          targetLocationId: targetDrawerId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal memindahkan',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Berhasil dipindahkan',
        message: `${json.movedCount} item berhasil dipindahkan ke laci.`,
        color: 'teal',
      });
      closeMove();
      await refreshData();
    } finally {
      setMovingItems(false);
    }
  };

  const filteredCabinets = cabinets.filter((cab) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    if (
      cab.name.toLowerCase().includes(q) ||
      cab.qrCode.toLowerCase().includes(q)
    ) {
      return true;
    }
    return cab.drawers.some(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.qrCode.toLowerCase().includes(q)
    );
  });

  const filteredCabinetItems = cabinetItems.filter((item) => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.ownerLabel.toLowerCase().includes(q)
    );
  });

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Box>
            <Title order={2} size="h3">
              Lokasi & Dual QR
            </Title>
            <Text size="sm" c="dimmed">
              Hierarki Lemari dan Laci penyimpanan laboratorium beserta kode QR.
            </Text>
          </Box>

          <Group gap="xs">
            {isAdmin && (
              <>
                <Button
                  component={Link}
                  href="/locations/print-qr"
                  variant="light"
                  color="teal"
                  leftSection={<IconPrinter size={16} />}
                >
                  Cetak Label QR
                </Button>
                <Button
                  leftSection={<IconPlus size={16} />}
                  onClick={handleOpenAddCabinet}
                >
                  Tambah Lemari
                </Button>
              </>
            )}
          </Group>
        </Group>

        <TextInput
          placeholder="Cari nama lemari, laci, atau kode QR (misal LM-01)..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />

        {filteredCabinets.length === 0 ? (
          <Card p="xl" ta="center">
            <Text c="dimmed" size="sm">
              Belum ada data lokasi yang cocok.
            </Text>
          </Card>
        ) : (
          <Accordion variant="separated" radius="md" multiple>
            {filteredCabinets.map((cab) => (
              <Accordion.Item key={cab.id} value={cab.id}>
                <Accordion.Control>
                  <Group justify="space-between" wrap="wrap" pr="sm" gap="xs">
                    <Group gap="sm">
                      <Badge
                        color="teal"
                        variant="light"
                        size="lg"
                        leftSection={<IconQrcode size={14} />}
                      >
                        {cab.qrCode}
                      </Badge>
                      <Box>
                        <Text fw={700} size="sm">
                          {cab.name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {cab.drawers.length} laci • {cab.totalItemCount} total
                          item
                          {cab.drawers.length > 0 &&
                            ` (${cab.itemCount} langsung di lemari)`}
                        </Text>
                      </Box>
                    </Group>
                  </Group>
                </Accordion.Control>

                <Accordion.Panel>
                  <Stack gap="sm">
                    <Group justify="space-between" wrap="wrap" gap="xs">
                      <Group gap="xs">
                        <Button
                          component={Link}
                          href={`/q/${encodeURIComponent(cab.qrCode)}`}
                          size="xs"
                          variant="light"
                          leftSection={<IconExternalLink size={14} />}
                        >
                          Buka Halaman QR
                        </Button>
                        {isAdmin && (
                          <>
                            <Button
                              size="xs"
                              variant="default"
                              leftSection={<IconEdit size={14} />}
                              onClick={() => handleOpenEdit(cab)}
                            >
                              Edit Lemari
                            </Button>
                            <Button
                              size="xs"
                              variant="light"
                              color="cyan"
                              leftSection={<IconFolderPlus size={14} />}
                              onClick={() => handleOpenAddDrawer(cab)}
                            >
                              Tambah Laci
                            </Button>
                            {cab.drawers.length > 0 && cab.itemCount > 0 && (
                              <Button
                                size="xs"
                                variant="light"
                                color="orange"
                                leftSection={<IconArrowsExchange size={14} />}
                                onClick={() => handleOpenMoveItems(cab)}
                              >
                                Pindahkan Item ke Laci ({cab.itemCount})
                              </Button>
                            )}
                          </>
                        )}
                      </Group>
                    </Group>

                    <Divider label="Daftar Laci" labelPosition="left" />

                    {cab.drawers.length === 0 ? (
                      <Text size="xs" c="dimmed" fs="italic">
                        Belum ada laci di dalam {cab.name}. Semua {cab.itemCount}{' '}
                        item berada langsung di level lemari.
                      </Text>
                    ) : (
                      <Stack gap="xs">
                        {cab.drawers.map((drawer) => (
                          <Card key={drawer.id} p="sm" radius="sm" bg="gray.0">
                            <Group justify="space-between" wrap="wrap" gap="xs">
                              <Group gap="sm">
                                <Badge color="cyan" variant="outline" size="md">
                                  {drawer.qrCode}
                                </Badge>
                                <Box>
                                  <Text size="sm" fw={600}>
                                    {drawer.name}
                                  </Text>
                                  <Text size="xs" c="dimmed">
                                    {drawer.itemCount} item
                                  </Text>
                                </Box>
                              </Group>

                              <Group gap="xs">
                                <Button
                                  component={Link}
                                  href={`/q/${encodeURIComponent(drawer.qrCode)}`}
                                  size="xs"
                                  variant="subtle"
                                  leftSection={<IconBox size={14} />}
                                >
                                  Lihat Isi
                                </Button>
                                {isAdmin && (
                                  <Tooltip label="Edit Laci">
                                    <ActionIcon
                                      variant="subtle"
                                      color="gray"
                                      onClick={() =>
                                        handleOpenEdit(drawer, cab.name)
                                      }
                                      aria-label={`Edit ${drawer.name}`}
                                    >
                                      <IconEdit size={16} />
                                    </ActionIcon>
                                  </Tooltip>
                                )}
                              </Group>
                            </Group>
                          </Card>
                        ))}
                      </Stack>
                    )}
                  </Stack>
                </Accordion.Panel>
              </Accordion.Item>
            ))}
          </Accordion>
        )}
      </Stack>

      {/* Modal Tambah / Edit Lemari atau Laci */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={
          editingId
            ? `Edit ${formType === 'CABINET' ? 'Lemari' : 'Laci'}`
            : formType === 'CABINET'
              ? 'Tambah Lemari Baru'
              : `Tambah Laci di ${formParentName}`
        }
        centered
      >
        <form onSubmit={handleSaveLocation}>
          <Stack gap="md">
            <TextInput
              label={formType === 'CABINET' ? 'Nama Lemari' : 'Nama Laci'}
              placeholder={
                formType === 'CABINET'
                  ? 'Contoh: Lemari 13'
                  : 'Contoh: Laci 1 — Bahan Oksida'
              }
              required
              value={formName}
              onChange={(e) => setFormName(e.currentTarget.value)}
            />

            <TextInput
              label="Kode QR"
              description="Otomatis dibuat sistem, dapat disesuaikan jika perlu."
              placeholder={formType === 'CABINET' ? 'LM-13' : 'LM-01-LC-01'}
              required
              value={formQrCode}
              onChange={(e) => setFormQrCode(e.currentTarget.value.toUpperCase())}
            />

            <Textarea
              label="Keterangan (Opsional)"
              placeholder="Catatan singkat isi lemari atau laci..."
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.currentTarget.value)}
            />

            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={closeForm}>
                Batal
              </Button>
              <Button type="submit" loading={savingForm}>
                Simpan
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      {/* Modal Pindahkan Item ke Laci */}
      <Modal
        opened={moveOpened}
        onClose={closeMove}
        title={`Pindahkan Item dari ${moveCabinet?.name ?? ''}`}
        size="lg"
        centered
      >
        <Stack gap="md">
          <Select
            label="Pilih Laci Tujuan"
            placeholder="Pilih laci..."
            data={
              moveCabinet?.drawers.map((d) => ({
                value: d.id,
                label: `${d.name} (${d.qrCode})`,
              })) ?? []
            }
            value={targetDrawerId}
            onChange={setTargetDrawerId}
            required
          />

          <TextInput
            placeholder="Cari item di lemari ini..."
            leftSection={<IconSearch size={16} />}
            value={itemSearch}
            onChange={(e) => setItemSearch(e.currentTarget.value)}
          />

          {loadingItems ? (
            <Group justify="center" py="lg">
              <Loader size="sm" />
              <Text size="sm" c="dimmed">
                Memuat daftar item...
              </Text>
            </Group>
          ) : filteredCabinetItems.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="md">
              Tidak ada item di level lemari ini.
            </Text>
          ) : (
            <Stack gap="xs">
              <Group justify="space-between">
                <Text size="xs" c="dimmed">
                  {selectedItemIds.length} dari {filteredCabinetItems.length}{' '}
                  item dipilih
                </Text>
                <Button
                  size="xs"
                  variant="subtle"
                  onClick={() => {
                    if (selectedItemIds.length === filteredCabinetItems.length) {
                      setSelectedItemIds([]);
                    } else {
                      setSelectedItemIds(filteredCabinetItems.map((i) => i.id));
                    }
                  }}
                >
                  {selectedItemIds.length === filteredCabinetItems.length
                    ? 'Batal Pilih Semua'
                    : 'Pilih Semua'}
                </Button>
              </Group>

              <ScrollArea.Autosize mah={280} offsetScrollbars>
                <Stack gap={6}>
                  {filteredCabinetItems.map((item) => {
                    const checked = selectedItemIds.includes(item.id);
                    return (
                      <Card
                        key={item.id}
                        p="xs"
                        radius="sm"
                        withBorder
                        onClick={() =>
                          setSelectedItemIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id]
                          )
                        }
                        style={{ cursor: 'pointer' }}
                      >
                        <Group justify="space-between" wrap="nowrap">
                          <Group gap="xs" wrap="nowrap">
                            <Checkbox
                              checked={checked}
                              onChange={() => {}}
                              tabIndex={-1}
                            />
                            <Box>
                              <Text size="sm" fw={500}>
                                {item.name}
                              </Text>
                              <Text size="xs" c="dimmed">
                                {item.isUncountable
                                  ? 'Banyak'
                                  : `${Number(item.quantity)} ${item.unit}`}{' '}
                                • {item.ownerLabel}
                              </Text>
                            </Box>
                          </Group>
                        </Group>
                      </Card>
                    );
                  })}
                </Stack>
              </ScrollArea.Autosize>
            </Stack>
          )}

          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeMove}>
              Batal
            </Button>
            <Button
              loading={movingItems}
              disabled={!targetDrawerId || selectedItemIds.length === 0}
              onClick={handleSubmitMove}
            >
              Pindahkan ({selectedItemIds.length})
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}
