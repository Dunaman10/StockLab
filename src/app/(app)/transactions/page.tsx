import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function TransactionsPage() {
  await requireProfile();

  return (
    <PlaceholderPage
      title="Riwayat Transaksi"
      description="Log lengkap Inventory Ledger (ambil, buka kemasan, pinjam, kembali, pindah lokasi, restock, dan penyesuaian)."
      badge="Periset & Admin"
    />
  );
}
