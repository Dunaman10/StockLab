'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Badge,
  Box,
  Card,
  Container,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconSearch } from '@tabler/icons-react';
import {
  QuickActionDrawer,
  type ActionableItem,
  type LocationOption,
} from '@/components/transactions/QuickActionDrawer';
import { offlineDb } from '@/lib/offline-db';

interface ItemsListClientProps {
  initialItems: ActionableItem[];
  locationOptions: LocationOption[];
}

export function ItemsListClient({
  initialItems,
  locationOptions,
}: ItemsListClientProps) {
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ActionableItem | null>(null);
  const [drawerOpened, { open: openDrawer, close: closeDrawer }] =
    useDisclosure(false);

  const locationLabelMap = useMemo(
    () => new Map(locationOptions.map((o) => [o.value, o.label])),
    [locationOptions]
  );

  const dexieItems = useLiveQuery(() => offlineDb.items.orderBy('name').toArray(), []);

  const items: ActionableItem[] = useMemo(() => {
    if (dexieItems && dexieItems.length > 0) {
      return dexieItems.map((row) => ({
        ...row,
        locationName: locationLabelMap.get(row.locationId) ?? '-',
      }));
    }
    return initialItems;
  }, [dexieItems, initialItems, locationLabelMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (locationFilter && item.locationId !== locationFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.ownerLabel.toLowerCase().includes(q) ||
        item.locationName.toLowerCase().includes(q)
      );
    });
  }, [items, search, locationFilter]);

  const handleSuccess = () => {
    // Dexie useLiveQuery otomatis memperbarui daftar item
  };

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        <Box>
          <Title order={2} size="h3">
            Inventaris Barang
          </Title>
          <Text size="sm" c="dimmed">
            Ketuk barang untuk mencatat pemakaian, peminjaman, atau pindah
            lokasi ({filtered.length} dari {items.length} item).
          </Text>
        </Box>

        <Group gap="xs" wrap="wrap">
          <TextInput
            placeholder="Cari nama barang atau pemilik..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            style={{ flex: 1, minWidth: 220 }}
          />
          <Select
            placeholder="Semua Lokasi"
            clearable
            searchable
            data={locationOptions}
            value={locationFilter}
            onChange={setLocationFilter}
            w={{ base: '100%', sm: 260 }}
          />
        </Group>

        <Stack gap="xs">
          {filtered.slice(0, 100).map((item) => {
            const qtyNum = Number(item.quantity);
            const isLow = !item.isUncountable && qtyNum <= Number(item.minStock);

            return (
              <Card
                key={item.id}
                p="sm"
                radius="md"
                onClick={() => {
                  setSelectedItem(item);
                  openDrawer();
                }}
                style={{ cursor: 'pointer', minHeight: 60 }}
              >
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <Box style={{ flex: 1 }}>
                    <Text fw={600} size="sm" lh={1.3}>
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
                      {item.openRemaining !== null && item.packageUnit && (
                        <Badge size="xs" color="blue" variant="light">
                          Sisa terbuka: ~{Number(item.openRemaining)}{' '}
                          {item.packageUnit}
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
                      <Text fw={700} size="sm" c={isLow ? 'red.7' : 'teal.7'}>
                        {qtyNum} {item.unit}
                      </Text>
                    )}
                  </Box>
                </Group>
              </Card>
            );
          })}
          {filtered.length > 100 && (
            <Text size="xs" c="dimmed" ta="center">
              Menampilkan 100 item pertama. Gunakan kolom pencarian untuk
              mempersempit hasil.
            </Text>
          )}
        </Stack>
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
