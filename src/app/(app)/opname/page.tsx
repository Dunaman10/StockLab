import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireAdmin } from '@/lib/auth';

export default async function OpnamePage() {
  await requireAdmin();

  return (
    <PlaceholderPage
      title="Stock Opname"
      description="Antarmuka Quick Stock Opname per lemari dan laci untuk mencocokkan stok fisik dengan catatan sistem (Khusus Admin)."
      badge="Admin Only"
    />
  );
}
