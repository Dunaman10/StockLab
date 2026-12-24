'use client';

import { useEffect } from 'react';
import { registerServiceWorker } from '@/lib/register-sw';

export function InstallBanner() {
  useEffect(() => {
    // Pastikan Service Worker terdaftar sejak halaman pertama (/login)
    // agar browser mengenali StockLab sebagai PWA yang bisa langsung diinstal.
    void registerServiceWorker();
  }, []);

  return null;
}
