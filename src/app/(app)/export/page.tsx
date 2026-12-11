import { ExportClient } from '@/components/export/ExportClient';
import { requireAdmin } from '@/lib/auth';

export default async function ExportPage() {
  await requireAdmin();

  return <ExportClient />;
}
