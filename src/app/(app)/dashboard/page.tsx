import { Alert, Container, Stack } from '@mantine/core';
import { IconShieldLock } from '@tabler/icons-react';
import { PlaceholderPage } from '@/components/common/PlaceholderPage';
import { requireProfile } from '@/lib/auth';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireProfile();
  const { error } = await searchParams;

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        {error === 'forbidden' && (
          <Alert
            color="orange"
            variant="light"
            icon={<IconShieldLock size={18} />}
            title="Akses Terbatas"
          >
            Halaman tersebut hanya dapat diakses oleh Admin Lab.
          </Alert>
        )}

        <PlaceholderPage
          title="Dashboard"
          description="Ringkasan stok menipis, barang yang sedang dipinjam, status sinkronisasi offline, dan aktivitas transaksi terbaru laboratorium."
          badge="Periset & Admin"
        />
      </Stack>
    </Container>
  );
}
