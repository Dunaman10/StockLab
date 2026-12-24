'use client';

import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Container, Group, Stack, Text } from '@mantine/core';
import { PendingQueue } from '@/components/offline/PendingQueue';
import { SyncProvider } from '@/components/offline/SyncProvider';
import { QrLocationClient } from '@/components/locations/QrLocationClient';
import { QrScannerClient } from '@/components/scan/QrScannerClient';
import { offlineDb } from '@/lib/offline-db';
import { getRememberedUser } from '@/lib/sync-manager';

const noSubscribe = () => () => {};

export function OfflineShell() {
  // URL asli (mis. /q/LM-01) tetap terbaca walau yang disajikan halaman ini.
  const path = useSyncExternalStore(noSubscribe, () => window.location.pathname, () => null);
  const locations = useLiveQuery(() => offlineDb.locations.toArray(), []);
  const items = useLiveQuery(() => offlineDb.items.toArray(), [], []);

  if (path === null || !locations) return null;

  const user = getRememberedUser();
  const code = path.startsWith('/q/') ? decodeURIComponent(path.slice(3)).toUpperCase() : null;
  const location = locations.find((l) => l.qrCode.toUpperCase() === code);
  const byId = new Map(locations.map((l) => [l.id, l]));
  const parent = location?.parentId ? byId.get(location.parentId) : null;

  return (
    <SyncProvider user={user}>
      {/* Semua tautan dimuat penuh: navigasi internal Next butuh server. */}
      <Container
        size="md"
        py="md"
        onClickCapture={(e) => {
          const link = (e.target as HTMLElement).closest('a[href]');
          if (!link) return;
          e.preventDefault();
          e.stopPropagation();
          window.location.assign(link.getAttribute('href')!);
        }}
      >
        <Stack gap="sm">
          <Group justify="space-between">
            <Text fw={700}>StockLab • Mode Offline</Text>
            <Group gap="xs">
              <Button component="a" href="/scan" size="xs" variant="light">
                Scan QR
              </Button>
              <Button size="xs" variant="default" onClick={() => window.location.reload()}>
                Muat ulang
              </Button>
            </Group>
          </Group>
          <PendingQueue />
          {locations.length === 0 ? (
            <Text size="sm">
              Data barang belum tersimpan di HP ini. Buka StockLab sekali saat ada sinyal.
            </Text>
          ) : location ? (
            <QrLocationClient
              location={location}
              parentCabinet={parent ? { name: parent.name, qrCode: parent.qrCode } : null}
              drawers={locations
                .filter((l) => l.parentId === location.id)
                .map((d) => ({ id: d.id, name: d.name, qrCode: d.qrCode, itemCount: items.filter((i) => i.locationId === d.id).length }))}
              initialItems={[]}
              locationOptions={locations.map((l) => ({
                value: l.id,
                label: `${l.name} (${l.qrCode})`,
              }))}
              isAdmin={user?.role === 'ADMIN'}
            />
          ) : (
            <>
              {code && <Text size="sm">Kode {code} tidak ada di data tersimpan.</Text>}
              <QrScannerClient />
            </>
          )}
        </Stack>
      </Container>
    </SyncProvider>
  );
}
