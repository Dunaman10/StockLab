import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireAdmin } from '@/lib/auth';

export default async function ManageLocationsPage() {
  await requireAdmin();

  return (
    <PlaceholderPage
      title="Kelola Lokasi & Cetak QR"
      description="Tambah, ubah, dan cetak label QR Code massal untuk 14 lemari serta laci penyimpanan (Khusus Admin)."
      badge="Admin Only"
    />
  );
}
