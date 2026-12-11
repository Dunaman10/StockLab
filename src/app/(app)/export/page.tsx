import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireAdmin } from '@/lib/auth';

export default async function ExportPage() {
  await requireAdmin();

  return (
    <PlaceholderPage
      title="Export Excel"
      description="Pemilihan periode bulan dan tahun untuk mengunduh laporan rekap bulanan StockLab dalam format .xlsx (Khusus Admin)."
      badge="Admin Only"
    />
  );
}
