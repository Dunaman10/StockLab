import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function ItemsPage() {
  await requireProfile();

  return (
    <PlaceholderPage
      title="Inventaris Barang"
      description="Daftar dan pengelolaan master barang laboratorium (~617 item) beserta filter lemari, laci, pemilik, dan status stok."
      badge="Periset & Admin"
    />
  );
}
