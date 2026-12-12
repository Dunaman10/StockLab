'use client';

import { useEffect } from 'react';

export function InstallBanner() {
  useEffect(() => {
    // Pastikan Service Worker terdaftar sejak halaman pertama (/login)
    // agar browser mengenali StockLab sebagai PWA yang bisa langsung diinstal.
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Abaikan jika gagal pada mode incognito / browser tertentu
      });
    }
  }, []);

  return null;
}
