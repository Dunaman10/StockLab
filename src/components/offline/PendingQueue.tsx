'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconCloudUpload, IconWifiOff } from '@tabler/icons-react';
import { offlineDb } from '@/lib/offline-db';
import {
  discardTransaction,
  flushPendingTransactions,
  listMyPending,
  retryTransaction,
} from '@/lib/sync-manager';

const TYPE_LABELS: Record<string, string> = {
  IN: 'Restok',
  OUT_USE: 'Ambil',
  BORROW: 'Pinjam',
  RETURN: 'Kembali',
  OPEN_BOTTLE: 'Buka kemasan',
  FINISH_BOTTLE: 'Botol habis',
  TRANSFER: 'Pindah lokasi',
  OPNAME_ADJUST: 'Opname',
};

/** Status koneksi dan daftar transaksi yang masih tersimpan di HP. */
export function PendingQueue() {
  const { online } = useNetwork();
  const [sending, setSending] = useState(false);
  const rows = useLiveQuery(
    async () =>
      Promise.all(
        (await listMyPending()).map(async (r) => ({
          ...r,
          itemName: (await offlineDb.items.get(r.itemId))?.name ?? 'Barang',
        }))
      ),
    [],
    []
  );

  if (online && rows.length === 0) return null;

  const handleSend = async () => {
    setSending(true);
    try {
      const res = await flushPendingTransactions();
      notifications.show(
        res.needsLogin
          ? { message: 'Sesi habis. Masuk lagi agar antrean terkirim; data tetap aman di HP.', color: 'orange' }
          : res.sentCount > 0
            ? { message: `${res.sentCount} transaksi terkirim.`, color: 'teal' }
            : { message: 'Belum terkirim. Akan dicoba lagi otomatis.', color: 'orange' }
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Alert
      color={online ? 'blue' : 'orange'}
      variant="light"
      mb="sm"
      py="xs"
      className="no-print"
      icon={online ? <IconCloudUpload size={18} /> : <IconWifiOff size={18} />}
    >
      <Stack gap="xs">
        <Group justify="space-between" gap="xs">
          <Text size="xs" fw={600}>
            {rows.length === 0
              ? 'Mode Offline • Membaca dari cache HP'
              : `${rows.length} transaksi tersimpan di HP, belum terkirim`}
          </Text>
          {online && rows.some((r) => r.status !== 'FAILED') && (
            <Button size="xs" color="teal" loading={sending} onClick={handleSend}>
              Kirim Sekarang
            </Button>
          )}
        </Group>

        {rows.map((r) => (
          <Group key={r.clientTxId} justify="space-between" gap="xs" wrap="nowrap">
            <Text size="xs" c={r.status === 'FAILED' ? 'red' : undefined}>
              {TYPE_LABELS[r.type] ?? r.type}: {r.itemName}
              {r.status === 'FAILED' ? ` — ditolak: ${r.errorMessage}` : ''}
            </Text>
            {r.status === 'FAILED' && (
              <Group gap={4} wrap="nowrap">
                <Button size="compact-xs" variant="light" onClick={() => void retryTransaction(r.clientTxId)}>
                  Coba lagi
                </Button>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="red"
                  onClick={() => {
                    if (window.confirm('Hapus transaksi ini? Data tidak akan dikirim.')) {
                      void discardTransaction(r.clientTxId);
                    }
                  }}
                >
                  Hapus
                </Button>
              </Group>
            )}
          </Group>
        ))}
      </Stack>
    </Alert>
  );
}
