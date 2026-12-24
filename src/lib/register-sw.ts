/**
 * Service worker hanya aktif di build produksi; di `next dev` cache-nya akan
 * membuat perubahan kode tidak terlihat.
 */
export async function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    if (process.env.NODE_ENV !== 'production') {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
      return;
    }
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    // Segarkan halaman offline setiap kali aplikasi dibuka saat ada sinyal.
    if (navigator.onLine) reg.active?.postMessage('refresh-shell');
  } catch {
    // Mis. mode penyamaran: aplikasi tetap jalan tanpa dukungan offline.
  }
}
