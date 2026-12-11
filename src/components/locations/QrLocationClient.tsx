'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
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
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconArrowLeft,
  IconChevronRight,
  IconFolder,
  IconQrcode,
  IconSearch,
} from '@tabler/icons-react';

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

export interface QrItemSummary {
  id: string;
  name: string;
  category: 'CONSUMABLE' | 'RETURNABLE';
  quantity: string;
  unit: string;
  packageSize: string | null;
  packageUnit: string | null;
  conditionStatus: 'BARU' | 'TERBUKA' | 'BEKAS' | 'HABIS';
  isUncountable: boolean;
  uncountableStatus: 'TERSEDIA' | 'SEDIKIT' | 'HABIS' | null;
  ownerLabel: string;
  minStock: string;
  notes: string | null;
  locationName: string;
}

interface QrLocationClientProps {
  location: QrLocationInfo;
  parentCabinet: { name: string; qrCode: string } | null;
  drawers: QrDrawerSummary[];
  items: QrItemSummary[];
}

function getConditionColor(status: QrItemSummary['conditionStatus']): string {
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

export function QrLocationClient({
  location,
  parentCabinet,
  drawers,
  items,
}: QrLocationClientProps) {
  const [search, setSearch] = useState('');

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
                {items.length} item tercatat
                {location.type === 'CABINET' &&
                  drawers.length > 0 &&
                  ` • ${drawers.length} laci`}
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
          onChange={(e) => setSearch(e.currentTarget.value)}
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
            filteredItems.map((item) => {
              const qtyNum = Number(item.quantity);
              const minNum = Number(item.minStock);
              const isLowStock = !item.isUncountable && qtyNum <= minNum;

              return (
                <Card key={item.id} p="md" radius="md">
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
                            {item.conditionStatus}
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
                            <Badge size="sm" color="grape" variant="light">
                              Milik: {item.ownerLabel}
                            </Badge>
                          )}
                          {location.type === 'CABINET' &&
                            item.locationName !== location.name && (
                              <Badge size="sm" color="cyan" variant="light">
                                {item.locationName}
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
      </Stack>
    </Container>
  );
}
