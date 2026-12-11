'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Group,
  Text,
} from '@mantine/core';
import { IconDeviceMobile, IconDownload, IconShare } from '@tabler/icons-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'stocklab_install_banner_dismissed';

export function InstallBanner() {
  const [dismissed, setDismissed] = useState(true);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const alreadyDismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    if (alreadyDismissed) return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);

    const timer = setTimeout(() => {
      if (isIos && isSafari) {
        setIsIosSafari(true);
        setDismissed(false);
      }
    }, 0);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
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

  if (dismissed) return null;

  if (isIosSafari) {
    return (
      <Alert
        color="teal"
        variant="light"
        withCloseButton
        onClose={handleDismiss}
        icon={<IconShare size={18} />}
        title="Pasang StockLab di iPhone"
        mb="md"
        className="no-print"
      >
        <Text size="xs">
          Untuk akses lebih cepat & tahan offline: ketuk ikon{' '}
          <Text span fw={700}>
            Share
          </Text>{' '}
          (kotak panah atas) lalu pilih{' '}
          <Text span fw={700}>
            Add to Home Screen
          </Text>
          .
        </Text>
      </Alert>
    );
  }

  if (deferredPrompt) {
    return (
      <Alert
        color="teal"
        variant="light"
        withCloseButton
        onClose={handleDismiss}
        icon={<IconDeviceMobile size={18} />}
        title="Pasang Aplikasi StockLab"
        mb="md"
        className="no-print"
      >
        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
          <Text size="xs">
            Pasang StockLab di layar utama agar siap scan QR cepat dan bekerja
            offline.
          </Text>
          <Button
            size="xs"
            leftSection={<IconDownload size={14} />}
            onClick={handleInstallClick}
          >
            Pasang Aplikasi
          </Button>
        </Group>
      </Alert>
    );
  }

  return null;
}
