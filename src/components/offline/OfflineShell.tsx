'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Box,
  Button,
  Card,
  Container,
  Group,
  Paper,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { IconBox, IconHome, IconMapPin, IconQrcode } from '@tabler/icons-react';
import { BorrowedToolsCard } from '@/components/dashboard/BorrowedToolsCard';
import { ItemsListClient } from '@/components/items/ItemsListClient';
import { QrLocationClient } from '@/components/locations/QrLocationClient';
import { PendingQueue } from '@/components/offline/PendingQueue';
import { SyncProvider } from '@/components/offline/SyncProvider';
import { QrScannerClient } from '@/components/scan/QrScannerClient';
import { offlineDb } from '@/lib/offline-db';
import { hasOfflineView } from '@/lib/offline-nav';
import {
  CATALOG_SYNCED_EVENT,
  getLastSyncTime,
  getRememberedUser,
} from '@/lib/sync-manager';

const NAVIGATE_EVENT = 'stocklab:navigate';

const TABS = [
  { href: '/dashboard', label: 'Beranda', icon: IconHome },
  { href: '/scan', label: 'Scan QR', icon: IconQrcode },
  { href: '/items', label: 'Barang', icon: IconBox },
  { href: '/locations', label: 'Lokasi', icon: IconMapPin },
];

/** Pindah tampilan tanpa meminta apa pun ke server, jadi instan walau sinyal buruk. */
function go(href: string) {
  window.history.pushState(null, '', href);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}

function openCode(code: string) {
  go(`/q/${encodeURIComponent(code)}`);
}

function subscribe(events: string[]) {
  return (onChange: () => void) => {
    events.forEach((e) => window.addEventListener(e, onChange));
    return () => events.forEach((e) => window.removeEventListener(e, onChange));
  };
}

const subscribePath = subscribe(['popstate', NAVIGATE_EVENT]);
const subscribeSync = subscribe([CATALOG_SYNCED_EVENT]);

export function OfflineShell() {
  // URL asli (mis. /q/LM-01) tetap terbaca walau yang disajikan halaman ini.
  const path = useSyncExternalStore(subscribePath, () => window.location.pathname, () => null);
  const lastSync = useSyncExternalStore(subscribeSync, getLastSyncTime, () => 0);
  const { online } = useNetwork();
  const locations = useLiveQuery(() => offlineDb.locations.toArray(), []);
  const items = useLiveQuery(() => offlineDb.items.orderBy('name').toArray(), []);
  const borrows = useLiveQuery(() => offlineDb.myBorrows.toArray(), []);

  const byId = useMemo(() => new Map(locations?.map((l) => [l.id, l])), [locations]);
  const locationLabel = useCallback(
    (id: string) => {
      const location = byId.get(id);
      const parent = location?.parentId ? byId.get(location.parentId) : null;
      if (!location) return '-';
      return parent ? `${parent.name} / ${location.name}` : location.name;
    },
    [byId]
  );
  const locationOptions = useMemo(
    () => (locations ?? []).map((l) => ({ value: l.id, label: locationLabel(l.id) })),
    [locations, locationLabel]
  );
  const borrowedTools = useMemo(
    () =>
      (borrows ?? []).map((borrow) => {
        const item = items?.find((i) => i.id === borrow.itemId);
        return {
          itemId: borrow.itemId,
          itemName: item?.name ?? 'Barang',
          unit: item?.unit ?? '',
          locationName: item ? locationLabel(item.locationId) : '-',
          borrowerName: '',
          borrowedSince: '',
          borrowedQty: borrow.qty,
        };
      }),
    [borrows, items, locationLabel]
  );

  if (path === null || !locations || !items || !borrows) return null;

  const user = getRememberedUser();
  const isAdmin = user?.role === 'ADMIN';
  const code = path.startsWith('/q/') ? decodeURIComponent(path.slice(3)).toUpperCase() : null;
  const location = locations.find((l) => l.qrCode.toUpperCase() === code);
  const parent = location?.parentId ? byId.get(location.parentId) : null;
  const itemCount = (locationId: string) =>
    items.filter((i) => i.locationId === locationId).length;

  let view: React.ReactNode;
  if (locations.length === 0) {
    view = (
      <Text size="sm">
        Data barang belum tersimpan di HP ini. Buka StockLab sekali saat ada sinyal.
      </Text>
    );
  } else if (location) {
    view = (
      <QrLocationClient
        key={location.id}
        location={location}
        parentCabinet={parent ? { name: parent.name, qrCode: parent.qrCode } : null}
        drawers={locations
          .filter((l) => l.parentId === location.id)
          .map((d) => ({ id: d.id, name: d.name, qrCode: d.qrCode, itemCount: itemCount(d.id) }))}
        initialItems={[]}
        locationOptions={locationOptions}
        isAdmin={isAdmin}
      />
    );
  } else if (path === '/items') {
    view = (
      <ItemsListClient
        initialItems={[]}
        locationOptions={locationOptions}
        isAdmin={false}
        readOnly={isAdmin}
      />
    );
  } else if (path === '/locations') {
    view = (
      <Stack gap="xs">
        <Title order={2} size="h3">
          Lemari & Laci
        </Title>
        {locations
          .filter((l) => l.type === 'CABINET')
          .map((cabinet) => (
            <Card key={cabinet.id} p="sm" radius="md" withBorder>
              <Stack gap={6}>
                <Button variant="light" h={44} justify="space-between" fullWidth onClick={() => openCode(cabinet.qrCode)}>
                  {cabinet.name} ({cabinet.qrCode})
                </Button>
                {locations
                  .filter((d) => d.parentId === cabinet.id)
                  .map((d) => (
                    <Button key={d.id} variant="default" h={44} fullWidth onClick={() => openCode(d.qrCode)}>
                      {d.name} • {itemCount(d.id)} item
                    </Button>
                  ))}
              </Stack>
            </Card>
          ))}
      </Stack>
    );
  } else if (path === '/dashboard' || path === '/') {
    view = isAdmin ? (
      <Text size="sm">Ringkasan dan fitur Admin membutuhkan internet.</Text>
    ) : (
      <BorrowedToolsCard initialTools={borrowedTools} title="Alat yang Sedang Saya Pinjam" />
    );
  } else if (path === '/scan' || code) {
    view = (
      <>
        {code && <Text size="sm">Kode {code} tidak ada di data tersimpan.</Text>}
        <QrScannerClient onCode={openCode} />
      </>
    );
  } else {
    view = <Text size="sm">Halaman ini membutuhkan internet. Pilih menu di bawah.</Text>;
  }

  return (
    <SyncProvider user={user} refreshPages={false}>
      <Container
        size="md"
        py="md"
        pb={96}
        onClickCapture={(e) => {
          // Tautan ke halaman yang punya versi offline ditangani di tempat.
          const href = (e.target as HTMLElement).closest('a[href]')?.getAttribute('href');
          if (!href || !hasOfflineView(href)) return;
          e.preventDefault();
          e.stopPropagation();
          go(href);
        }}
      >
        <Stack gap="sm">
          <Group justify="space-between" wrap="nowrap">
            <Box>
              <Text fw={700}>StockLab • Data di HP</Text>
              <Text size="xs" c="dimmed">
                {online ? 'Terhubung' : 'Tanpa sinyal'}
                {lastSync > 0 &&
                  ` • diperbarui ${new Date(lastSync).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}`}
              </Text>
            </Box>
            {online && (
              <Button size="xs" variant="default" onClick={() => window.location.reload()}>
                Versi lengkap
              </Button>
            )}
          </Group>
          <PendingQueue />
          {view}
        </Stack>
      </Container>

      <Paper
        withBorder
        radius={0}
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 200,
          display: 'grid',
          gridTemplateColumns: `repeat(${TABS.length}, 1fr)`,
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {TABS.map(({ href, label, icon: Icon }) => (
          <UnstyledButton
            key={href}
            onClick={() => go(href)}
            aria-current={path === href ? 'page' : undefined}
            py={8}
            c={path === href ? 'teal' : 'dimmed'}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minHeight: 56 }}
          >
            <Icon size={20} stroke={1.8} />
            <Text size="11px" fw={path === href ? 700 : 500}>
              {label}
            </Text>
          </UnstyledButton>
        ))}
      </Paper>
    </SyncProvider>
  );
}
