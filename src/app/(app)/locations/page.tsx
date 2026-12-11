import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function LocationsPage() {
  await requireProfile();

  return (
    <PlaceholderPage
      title="Lokasi & QR"
      description="Daftar 14 lemari dan laci penyimpanan beserta kode QR masing-masing lokasi."
      badge="Periset & Admin"
    />
  );
}
