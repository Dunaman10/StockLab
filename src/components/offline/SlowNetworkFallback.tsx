'use client';

import { useEffect } from 'react';
import { hasOfflineView } from '@/lib/offline-nav';

const SLOW_PAGE_MS = 8000;

/** Sinyal lemah: jika halaman tak kunjung tampil, muat penuh agar versi offline bisa dipakai. */
export function SlowNetworkFallback() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (navigator.serviceWorker?.controller && hasOfflineView(window.location.pathname)) {
        window.location.reload();
      }
    }, SLOW_PAGE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
