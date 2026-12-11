'use client';

import { useEffect } from 'react';
import { notifications } from '@mantine/notifications';
import {
  flushPendingTransactions,
  syncCatalog,
} from '@/lib/sync-manager';

export function SyncProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Daftarkan Service Worker untuk caching shell & static assets (tanpa Background Sync API)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Abaikan jika SW gagal didaftarkan pada mode tertentu
      });
    }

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
    void runForegroundSync(false);

    // 2. Saat koneksi kembali online
    const handleOnline = () => {
      void runForegroundSync(true);
    };

    // 3. Saat pengguna kembali membuka tab/aplikasi PWA (Foreground Sync iOS/Android)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void runForegroundSync(true);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return <>{children}</>;
}
