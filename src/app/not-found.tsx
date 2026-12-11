import Link from 'next/link';
import {
  Button,
  Center,
  Container,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { IconHome, IconSearchOff } from '@tabler/icons-react';

export default function NotFound() {
  return (
    <Center mih="80dvh" p="md">
      <Container size={420} w="100%" px={0}>
        <Paper p="xl" radius="md" withBorder shadow="xs" ta="center">
          <Stack gap="md" align="center">
            <ThemeIcon size={56} radius="xl" variant="light" color="orange">
              <IconSearchOff size={28} />
            </ThemeIcon>
            <Title order={2} size="h3">
              Halaman Tidak Ditemukan (404)
            </Title>
            <Text size="sm" c="dimmed">
              Maaf, halaman atau rute yang Anda buka tidak tersedia di StockLab.
            </Text>
            <Button
              component={Link}
              href="/dashboard"
              leftSection={<IconHome size={16} />}
              h={44}
            >
              Kembali ke Beranda
            </Button>
          </Stack>
        </Paper>
      </Container>
    </Center>
  );
}
