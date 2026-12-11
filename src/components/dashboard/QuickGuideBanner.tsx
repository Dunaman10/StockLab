'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Group,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import {
  IconClipboardCheck,
  IconFileSpreadsheet,
  IconHelp,
  IconMapPin,
  IconQrcode,
} from '@tabler/icons-react';

interface QuickGuideBannerProps {
  isAdmin: boolean;
}

const GUIDE_DISMISS_KEY = 'stocklab_quick_guide_dismissed';

export function QuickGuideBanner({ isAdmin }: QuickGuideBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (window.localStorage.getItem(GUIDE_DISMISS_KEY) === '1') {
        setDismissed(true);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    window.localStorage.setItem(GUIDE_DISMISS_KEY, '1');
  };

  if (dismissed) return null;

  return (
    <Alert
      color="teal"
      variant="light"
      withCloseButton
      onClose={handleDismiss}
      icon={<IconHelp size={18} />}
      title={
        isAdmin
          ? 'Panduan Cepat Admin Lab'
          : 'Cara Pakai Cepat StockLab (3 Langkah)'
      }
    >
      {isAdmin ? (
        <Stack gap="xs">
          <Text size="xs">
            Tugas Admin adalah mengelola master barang, lokasi & stiker QR,
            audit stok fisik (Opname), serta mengunduh rekap bulanan Excel.
          </Text>
          <Group gap="xs" wrap="wrap">
            <Button
              component={Link}
              href="/locations"
              size="xs"
              variant="white"
              color="teal"
              leftSection={<IconMapPin size={14} />}
            >
              1. Atur Lokasi & Cetak QR
            </Button>
            <Button
              component={Link}
              href="/opname"
              size="xs"
              variant="white"
              color="teal"
              leftSection={<IconClipboardCheck size={14} />}
            >
              2. Audit Stock Opname
            </Button>
            <Button
              component={Link}
              href="/export"
              size="xs"
              variant="white"
              color="teal"
              leftSection={<IconFileSpreadsheet size={14} />}
            >
              3. Unduh Rekap Excel
            </Button>
          </Group>
        </Stack>
      ) : (
        <Stack gap="xs">
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
            <Group gap="xs" align="flex-start" wrap="nowrap">
              <Badge circle size="sm" color="teal">
                1
              </Badge>
              <Text size="xs">
                Tekan <Text span fw={700}>Scan QR</Text> lalu arahkan ke stiker
                QR di lemari atau laci.
              </Text>
            </Group>
            <Group gap="xs" align="flex-start" wrap="nowrap">
              <Badge circle size="sm" color="teal">
                2
              </Badge>
              <Text size="xs">
                <Text span fw={700}>Ketuk barang</Text> yang ingin diambil,
                dibuka, atau dipinjam.
              </Text>
            </Group>
            <Group gap="xs" align="flex-start" wrap="nowrap">
              <Badge circle size="sm" color="teal">
                3
              </Badge>
              <Text size="xs">
                Tekan <Text span fw={700}>Simpan</Text> — tetap aman tercatat
                meski sinyal lab lemah.
              </Text>
            </Group>
          </SimpleGrid>
          <Group>
            <Button
              component={Link}
              href="/scan"
              size="xs"
              leftSection={<IconQrcode size={14} />}
            >
              Mulai Scan QR
            </Button>
          </Group>
        </Stack>
      )}
    </Alert>
  );
}
