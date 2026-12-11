import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function QrLocationPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  await requireProfile();
  const { code } = await params;

  return (
    <PlaceholderPage
      title={`Lokasi QR: ${decodeURIComponent(code)}`}
      description="Halaman aksi cepat mobile-first & offline-first untuk mengambil barang, membuka kemasan, meminjam, atau memindah lokasi."
      badge="Periset & Admin"
    />
  );
}
