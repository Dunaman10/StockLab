'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { notifications } from '@mantine/notifications';
import { registerServiceWorker } from '@/lib/register-sw';
import {
  flushPendingTransactions,
  rememberUser,
  syncCatalog,
  type OfflineUser,
} from '@/lib/sync-manager';

const RETRY_INTERVAL_MS = 15_000;

export function SyncProvider({
  children,
  user,
  refreshPages = true,
}: {
  children: React.ReactNode;
  user?: OfflineUser | null;
  /** Matikan untuk halaman offline, yang datanya hanya dari HP. */
  refreshPages?: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    if (user) rememberUser(user);
    void registerServiceWorker();
    // Minta browser tidak menghapus antrean saat memori HP penuh.
    void navigator.storage?.persist?.();

    // Halaman server (dashboard, riwayat) perlu dimuat ulang setelah sempat terputus.
    let stale = false;
    let running = false;

    const autoSync = async (force: boolean) => {
      if (running || !navigator.onLine) return;
      running = true;
      try {
        const flushRes = await flushPendingTransactions();
        if (flushRes.sentCount > 0) {
          notifications.show({
            title: 'Sinkronisasi Berhasil',
            message: `${flushRes.sentCount} transaksi offline berhasil dikirim ke server.`,
            color: 'teal',
          });
        }
        const ok = await syncCatalog(force || flushRes.sentCount > 0);
        if (!ok) {
          stale = true;
        } else if (stale || flushRes.sentCount > 0) {
          stale = false;
          if (refreshPages) router.refresh();
        }
      } finally {
        running = false;
      }
    };

    // 1. Saat aplikasi pertama kali dimuat
    void autoSync(true);

    // 2. Saat koneksi kembali, atau pengguna kembali membuka aplikasi
    const handleOnline = () => void autoSync(true);
    const handleOffline = () => {
      stale = true;
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void autoSync(true);
    };

    // 3. Berkala: sinyal lemah sering tidak memicu event "online" sama sekali.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void autoSync(false);
    }, RETRY_INTERVAL_MS);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.id, user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>{children}</>;
}
