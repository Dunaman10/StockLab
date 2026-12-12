'use client';

import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Group,
  Modal,
  Stack,
  Text,
  ThemeIcon,
} from '@mantine/core';
import {
  IconDeviceMobile,
  IconDownload,
  IconShare,
} from '@tabler/icons-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'stocklab_install_banner_dismissed';

export function InstallBanner() {
  const [opened, setOpened] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const alreadyDismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    if (alreadyDismissed) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;

    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);

    const timer = setTimeout(() => {
      if (isIos && isSafari) {
        setIsIosSafari(true);
      }
      setOpened(true);
    }, 600);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setOpened(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleDismiss = () => {
    setOpened(false);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISMISS_KEY, '1');
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      handleDismiss();
    }
    setDeferredPrompt(null);
  };

  return (
    <Modal
      opened={opened}
      onClose={handleDismiss}
      centered
      size="sm"
      radius="lg"
      withCloseButton
      className="no-print"
      title={
        <Group gap="xs">
          <ThemeIcon size={30} radius="md" color="teal" variant="light">
            {isIosSafari ? (
              <IconShare size={18} />
            ) : (
              <IconDeviceMobile size={18} />
            )}
          </ThemeIcon>
          <Text fw={700} size="sm">
            Pasang Aplikasi StockLab
          </Text>
        </Group>
      }
    >
      <Stack gap="md">
        {isIosSafari ? (
          <Text size="sm" c="dimmed" lh={1.5}>
            Pasang StockLab di layar utama iPhone agar lebih cepat dibuka dan
            tetap bisa mencatat barang saat sinyal lab lemah:
            <br />
            1. Ketuk ikon{' '}
            <Text span fw={700} c="var(--mantine-color-text)">
              Share
            </Text>{' '}
            (kotak panah atas) di Safari.
            <br />
            2. Pilih{' '}
            <Text span fw={700} c="var(--mantine-color-text)">
              Add to Home Screen
            </Text>
            .
          </Text>
        ) : deferredPrompt ? (
          <Text size="sm" c="dimmed" lh={1.5}>
            Pasang StockLab di perangkat Anda agar siap scan QR instan dan tetap
            berfungsi saat sinyal di ruang lab terputus.
          </Text>
        ) : (
          <Text size="sm" c="dimmed" lh={1.5}>
            Pasang StockLab sebagai aplikasi di perangkat Anda melalui menu
            browser (ikon{' '}
            <Text span fw={700} c="var(--mantine-color-text)">
              ⋮
            </Text>{' '}
            →{' '}
            <Text span fw={700} c="var(--mantine-color-text)">
              Install app / Add to Home screen
            </Text>
            ) untuk akses cepat & mode offline.
          </Text>
        )}

        <Box>
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={handleDismiss}>
              Nanti Saja
            </Button>
            {deferredPrompt && (
              <Button
                color="teal"
                leftSection={<IconDownload size={16} />}
                onClick={handleInstallClick}
              >
                Pasang Sekarang
              </Button>
            )}
          </Group>
        </Box>
      </Stack>
    </Modal>
  );
}
