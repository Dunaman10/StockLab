import { PrintQrClient } from '@/components/locations/PrintQrClient';
import { requireAdmin } from '@/lib/auth';
import { getLocationsHierarchy } from '@/lib/locations';

export default async function PrintQrPage() {
  await requireAdmin();
  const cabinets = await getLocationsHierarchy();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return <PrintQrClient cabinets={cabinets} appUrl={appUrl} />;
}
