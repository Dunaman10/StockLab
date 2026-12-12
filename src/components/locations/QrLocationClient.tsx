'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Anchor,
  Badge,
  Box,
  Breadcrumbs,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Pagination,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconArrowLeft,
  IconChevronRight,
  IconFolder,
  IconQrcode,
  IconSearch,
} from '@tabler/icons-react';
import {
  QuickActionDrawer,
  type ActionableItem,
  type LocationOption,
} from '@/components/transactions/QuickActionDrawer';
import { offlineDb } from '@/lib/offline-db';

export interface QrLocationInfo {
  id: string;
  name: string;
  type: 'CABINET' | 'DRAWER';
  qrCode: string;
  description: string | null;
}

export interface QrDrawerSummary {
  id: string;
  name: string;
  qrCode: string;
  itemCount: number;
}

interface QrLocationClientProps {
  location: QrLocationInfo;
  parentCabinet: { name: string; qrCode: string } | null;
  drawers: QrDrawerSummary[];
  initialItems: ActionableItem[];
  locationOptions: LocationOption[];
  isAdmin?: boolean;
}

function getConditionColor(status: ActionableItem['conditionStatus']): string {
  switch (status) {
    case 'BARU':
      return 'teal';
    case 'TERBUKA':
      return 'blue';
    case 'BEKAS':
      return 'orange';
    case 'HABIS':
      return 'red';
  }
}

function getConditionLabel(status: ActionableItem['conditionStatus']): string {
  switch (status) {
    case 'BARU':
      return 'Baru';
    case 'TERBUKA':
      return 'Terbuka';
    case 'BEKAS':
      return 'Bekas';
    case 'HABIS':
      return 'Habis';
  }
}

export function QrLocationClient({
  location,
  parentCabinet,
  drawers,
  initialItems,
  locationOptions,
  isAdmin = false,
}: QrLocationClientProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<ActionableItem | null>(null);
  const [drawerOpened, { open: openDrawer, close: closeDrawer }] =
    useDisclosure(false);

  const locationIds = useMemo(
    () => [location.id, ...drawers.map((d) => d.id)],
    [location.id, drawers]
  );

  const locationNameMap = useMemo(() => {
    const map = new Map<string, string>();
    map.set(location.id, location.name);
    for (const d of drawers) {
      map.set(d.id, d.name);
    }
    return map;
  }, [location.id, location.name, drawers]);

  const dexieItems = useLiveQuery(async () => {
    const rows = await offlineDb.items
      .where('locationId')
      .anyOf(locationIds)
      .sortBy('name');
    return rows;
  }, [locationIds]);

  const items: ActionableItem[] = useMemo(() => {
    if (dexieItems && dexieItems.length > 0) {
      return dexieItems.map((row) => ({
        ...row,
        locationName: locationNameMap.get(row.locationId) ?? location.name,
      }));
    }
    return initialItems;
  }, [dexieItems, initialItems, locationNameMap, location.name]);

  const PAGE_SIZE = 20;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.ownerLabel.toLowerCase().includes(q) ||
        item.locationName.toLowerCase().includes(q)
    );
  }, [items, search]);

  const paginatedItems = useMemo(() => {
    const from = (page - 1) * PAGE_SIZE;
    return filteredItems.slice(from, from + PAGE_SIZE);
  }, [filteredItems, page]);

  const handleCardClick = (item: ActionableItem) => {
    if (isAdmin) return;
    setSelectedItem(item);
    openDrawer();
  };

  const handleSuccess = () => {
    // Dexie useLiveQuery otomatis memperbarui daftar item secara reaktif
  };

  return (
    <Container size="md" px={0}>
      <Stack gap="md">
        {location.type === 'DRAWER' && parentCabinet && (
          <Breadcrumbs separator={<IconChevronRight size={14} />}>
            <Anchor
              component={Link}
              href={`/q/${encodeURIComponent(parentCabinet.qrCode)}`}
              size="sm"
              fw={600}
            >
              {parentCabinet.name}
            </Anchor>
            <Text size="sm" fw={600} c="dimmed">
              {location.name}
            </Text>
          </Breadcrumbs>
        )}

        <Card p="md" radius="md">
          <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
            <Box>
              <Group gap="xs" mb={4}>
                <Badge
                  color={location.type === 'CABINET' ? 'teal' : 'cyan'}
                  variant="light"
                >
                  {location.type === 'CABINET' ? 'LEMARI' : 'LACI'}
                </Badge>
                <Badge color="dark" variant="outline" ff="monospace">
                  {location.qrCode}
                </Badge>
              </Group>
              <Title order={2} size="h3">
                {location.name}
              </Title>
              <Text size="xs" c="dimmed" mt={2}>
                {isAdmin
                  ? `Mode Admin (lihat daftar barang) • ${items.length} item`
                  : `Ketuk barang untuk catat pemakaian cepat • ${items.length} item`}
              </Text>
            </Box>

            <Group gap="xs">
              {location.type === 'DRAWER' && parentCabinet && (
                <Button
                  component={Link}
                  href={`/q/${encodeURIComponent(parentCabinet.qrCode)}`}
                  variant="default"
                  size="sm"
                  h={44}
                  leftSection={<IconArrowLeft size={16} />}
                >
                  Ke Lemari
                </Button>
              )}
              {!isAdmin && (
                <Button
                  component={Link}
                  href="/scan"
                  variant="light"
                  color="teal"
                  size="sm"
                  h={44}
                  leftSection={<IconQrcode size={16} />}
                >
                  Scan Lagi
                </Button>
              )}
            </Group>
          </Group>
        </Card>

        {location.type === 'CABINET' && drawers.length > 0 && (
          <Stack gap="xs">
            <Text size="sm" fw={700}>
              Pilih Laci ({drawers.length})
            </Text>
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="xs">
              {drawers.map((drawer) => (
                <Card
                  key={drawer.id}
                  component={Link}
                  href={`/q/${encodeURIComponent(drawer.qrCode)}`}
                  p="md"
                  radius="md"
                  style={{ minHeight: 64, cursor: 'pointer' }}
                >
                  <Group justify="space-between" wrap="nowrap">
                    <Group gap="sm" wrap="nowrap">
                      <IconFolder
                        size={22}
                        color="var(--mantine-color-cyan-6)"
                      />
                      <Box>
                        <Text size="sm" fw={700}>
                          {drawer.name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {drawer.itemCount} item • {drawer.qrCode}
                        </Text>
                      </Box>
                    </Group>
                    <IconChevronRight size={18} color="gray" />
                  </Group>
                </Card>
              ))}
            </SimpleGrid>
            <Divider my={4} />
          </Stack>
        )}

        <TextInput
          placeholder={`Cari barang di ${location.name}...`}
          leftSection={<IconSearch size={18} />}
          size="md"
          value={search}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            setPage(1);
          }}
        />

        <Stack gap="xs">
          {filteredItems.length === 0 ? (
            <Card p="xl" ta="center">
              <Text size="sm" c="dimmed">
                {search.trim()
                  ? 'Tidak ada barang yang cocok dengan pencarian.'
                  : 'Belum ada barang di lokasi ini.'}
              </Text>
            </Card>
          ) : (
            paginatedItems.map((item) => {
              const qtyNum = Number(item.quantity);
              const minNum = Number(item.minStock);
              const isLowStock = !item.isUncountable && qtyNum <= minNum;

              return (
                <Card
                  key={item.id}
                  p="md"
                  radius="md"
                  onClick={() => handleCardClick(item)}
                  style={{
                    cursor: isAdmin ? 'default' : 'pointer',
                    minHeight: 68,
                  }}
                >
                  <Stack gap="xs">
                    <Group
                      justify="space-between"
                      align="flex-start"
                      wrap="nowrap"
                      gap="xs"
                    >
                      <Box style={{ flex: 1 }}>
                        <Text fw={700} size="md" lh={1.3}>
                          {item.name}
                        </Text>
                        <Group gap={6} mt={6} wrap="wrap">
                          <Badge
                            size="sm"
                            color={getConditionColor(item.conditionStatus)}
                            variant="light"
                          >
                            {getConditionLabel(item.conditionStatus)}
                          </Badge>
                          <Badge
                            size="sm"
                            color={
                              item.category === 'RETURNABLE' ? 'indigo' : 'gray'
                            }
                            variant="outline"
                          >
                            {item.category === 'RETURNABLE'
                              ? 'Alat Pinjam'
                              : 'Habis Pakai'}
                          </Badge>
                          {item.ownerLabel !== 'Umum Lab' && (
                            <Badge size="sm" color="yellow" variant="filled">
                              Milik: {item.ownerLabel}
                            </Badge>
                          )}
                          {location.type === 'CABINET' &&
                            item.locationName !== location.name && (
                              <Badge size="sm" color="cyan" variant="light">
                                {item.locationName}
                              </Badge>
                            )}
                          {item.openRemaining !== null && item.packageUnit && (
                            <Badge size="sm" color="blue" variant="outline">
                              Sisa terbuka: ~{Number(item.openRemaining)}{' '}
                              {item.packageUnit}
                            </Badge>
                          )}
                          {item.activeBorrowers &&
                            item.activeBorrowers.length > 0 && (
                              <Badge size="sm" color="indigo" variant="light">
                                Dipinjam: {item.activeBorrowers.join(', ')}
                              </Badge>
                            )}
                        </Group>
                      </Box>

                      <Box ta="right" style={{ flexShrink: 0 }}>
                        {item.isUncountable ? (
                          <Badge
                            size="lg"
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
                        ) : (
                          <>
                            <Text
                              fw={800}
                              size="lg"
                              c={isLowStock ? 'red.7' : 'teal.7'}
                              lh={1.1}
                            >
                              {qtyNum} {item.unit}
                            </Text>
                            {item.packageSize && item.packageUnit && (
                              <Text size="xs" c="dimmed">
                                @ {Number(item.packageSize)} {item.packageUnit}
                              </Text>
                            )}
                          </>
                        )}
                      </Box>
                    </Group>

                    {item.notes && (
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        Catatan: {item.notes}
                      </Text>
                    )}
                  </Stack>
                </Card>
              );
            })
          )}
        </Stack>

        {filteredItems.length > PAGE_SIZE && (
          <Group justify="center" mt="xs">
            <Pagination
              total={Math.ceil(filteredItems.length / PAGE_SIZE)}
              value={page}
              onChange={setPage}
              size="sm"
            />
          </Group>
        )}
      </Stack>

      <QuickActionDrawer
        item={selectedItem}
        opened={drawerOpened}
        onClose={closeDrawer}
        locationOptions={locationOptions}
        onSuccess={handleSuccess}
      />
    </Container>
  );
}
