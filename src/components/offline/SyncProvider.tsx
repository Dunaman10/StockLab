'use client';

import { useEffect } from 'react';
import { notifications } from '@mantine/notifications';
import { registerServiceWorker } from '@/lib/register-sw';
import {
  flushPendingTransactions,
  listMyPending,
  rememberUser,
  syncCatalog,
  type OfflineUser,
} from '@/lib/sync-manager';

const RETRY_INTERVAL_MS = 15_000;

export function SyncProvider({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: OfflineUser | null;
}) {
  useEffect(() => {
    if (user) rememberUser(user);
    void registerServiceWorker();
    // Minta browser tidak menghapus antrean saat memori HP penuh.
    void navigator.storage?.persist?.();

    const runForegroundSync = async (showToast: boolean) => {
      if (!navigator.onLine) return;

      const flushRes = await flushPendingTransactions();
      if (showToast && flushRes.sentCount > 0) {
        notifications.show({
          title: 'Sinkronisasi Berhasil',
          message: `${flushRes.sentCount} transaksi offline berhasil dikirim ke server.`,
          color: 'teal',
        });
      }

      if (flushRes.sentCount === 0) {
        await syncCatalog(false);
      }
    };

    // 1. Saat aplikasi pertama kali dimuat dalam kondisi online
    void runForegroundSync(true);

    // 2. Saat koneksi kembali online
    const handleOnline = () => {
      void runForegroundSync(true);
    };

    // 3. Saat pengguna kembali membuka tab/aplikasi PWA (Foreground Sync iOS/Android)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runForegroundSync(true);
      }
    };

    // 4. Berkala: sinyal lemah sering tidak memicu event "online" sama sekali.
    const timer = window.setInterval(async () => {
      if ((await listMyPending()).some((r) => r.status !== 'FAILED')) {
        void runForegroundSync(true);
      }
    }, RETRY_INTERVAL_MS);

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.id, user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>{children}</>;
}
