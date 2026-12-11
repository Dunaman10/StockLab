'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import {
  Button,
  Center,
  Container,
  Group,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { IconAlertTriangle, IconHome, IconRefresh } from '@tabler/icons-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('StockLab ErrorBoundary:', error);
  }, [error]);

  return (
    <Center mih="80dvh" p="md">
      <Container size={440} w="100%" px={0}>
        <Paper p="xl" radius="md" withBorder shadow="xs" ta="center">
          <Stack gap="md" align="center">
            <ThemeIcon size={56} radius="xl" variant="light" color="red">
              <IconAlertTriangle size={28} />
            </ThemeIcon>
            <Title order={2} size="h3">
              Terjadi Gangguan Sistem
            </Title>
            <Text size="sm" c="dimmed">
              Maaf, terjadi kesalahan tak terduga saat memuat halaman ini.
              Silakan coba muat ulang.
            </Text>
            <Group gap="xs">
              <Button
                leftSection={<IconRefresh size={16} />}
                h={44}
                onClick={reset}
              >
                Coba Lagi
              </Button>
              <Button
                component={Link}
                href="/dashboard"
                variant="light"
                leftSection={<IconHome size={16} />}
                h={44}
              >
                Ke Beranda
              </Button>
            </Group>
          </Stack>
        </Paper>
      </Container>
    </Center>
  );
}
