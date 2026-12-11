import { QrScannerClient } from '@/components/scan/QrScannerClient';
import { requireProfile } from '@/lib/auth';

export default async function ScanPage() {
  await requireProfile();

  return <QrScannerClient />;
}
