import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function ScanPage() {
  await requireProfile();

  return (
    <PlaceholderPage
      title="Scan QR"
      description="Pemindai QR Code dalam aplikasi (kamera belakang) untuk memindai QR Lemari atau Laci secara instan di Android, iOS, dan Desktop."
      badge="Periset & Admin"
    />
  );
}
