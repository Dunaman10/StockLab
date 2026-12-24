import { OfflineShell } from '@/components/offline/OfflineShell';

// Halaman statis tanpa data server: disimpan service worker dan diisi dari IndexedDB.
export default function OfflinePage() {
  return <OfflineShell />;
}
