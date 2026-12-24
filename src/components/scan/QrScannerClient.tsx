'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Alert,
  Box,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCamera,
  IconCameraOff,
  IconKeyboard,
  IconQrcode,
  IconRefresh,
} from '@tabler/icons-react';

function extractLocationCode(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Cek apakah berupa URL yang mengandung /q/[code]
  const urlMatch = trimmed.match(/\/q\/([^/?#]+)/i);
  if (urlMatch && urlMatch[1]) {
    return decodeURIComponent(urlMatch[1]).trim().toUpperCase();
  }

  // Cek kode langsung seperti LM-01, LM-01-LC-02, LM-BUKU
  if (/^[A-Za-z0-9_-]{2,64}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return null;
}

export function QrScannerClient() {
  const pathname = usePathname();
  const scannerId = 'stocklab-qr-reader';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const navigatedRef = useRef(false);
  const isMountedRef = useRef(true);

  const [cameraState, setCameraState] = useState<
    'starting' | 'active' | 'error'
  >('starting');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Abaikan error cleanup kamera saat berpindah halaman
      } finally {
        scannerRef.current = null;
      }
    }

    // Pastikan seluruh track kamera benar-benar dimatikan agar lampu kamera mati
    const container = document.getElementById(scannerId);
    const videoEl = container?.querySelector('video');
    const stream = videoEl?.srcObject as MediaStream | null | undefined;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      if (videoEl) videoEl.srcObject = null;
    }
  }, []);

  const startScanner = useCallback(async () => {
    navigatedRef.current = false;
    setCameraState('starting');
    setCameraError(null);

    await stopScanner();

    try {
      const html5QrCode = new Html5Qrcode(scannerId);
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
        },
        async (decodedText) => {
          if (navigatedRef.current) return;
          const code = extractLocationCode(decodedText);
          if (!code) {
            notifications.show({
              title: 'QR tidak dikenali',
              message: 'Pastikan Anda memindai stiker QR StockLab.',
              color: 'orange',
            });
            return;
          }

          navigatedRef.current = true;
          await stopScanner();
          // Navigasi penuh: saat sinyal putus/lambat, service worker menyajikan versi offline.
          window.location.assign(`/q/${encodeURIComponent(code)}`);
        },
        () => {
          // Abaikan frame tanpa QR
        }
      );

      if (!isMountedRef.current) {
        await stopScanner();
        return;
      }

      setCameraState('active');
    } catch (err) {
      setCameraState('error');
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser Anda, lalu tekan "Coba Lagi".'
        );
      } else if (
        typeof window !== 'undefined' &&
        window.location.protocol !== 'https:' &&
        window.location.hostname !== 'localhost'
      ) {
        setCameraError(
          'Kamera web di iOS/Android memerlukan koneksi HTTPS. Gunakan input kode manual di bawah.'
        );
      } else {
        setCameraError(
          'Kamera tidak dapat diakses pada perangkat ini. Anda tetap dapat memasukkan kode lokasi secara manual di bawah.'
        );
      }
    }
  }, [stopScanner]);

  useEffect(() => {
    if (pathname !== '/scan') {
      void stopScanner();
    }
  }, [pathname, stopScanner]);

  useEffect(() => {
    isMountedRef.current = true;
    const timer = setTimeout(() => {
      void startScanner();
    }, 150);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void stopScanner();
      }
    };

    const handlePageHide = () => {
      void stopScanner();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      isMountedRef.current = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      void stopScanner();
    };
  }, [startScanner, stopScanner]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractLocationCode(manualCode);
    if (!code) {
      notifications.show({
        title: 'Kode tidak valid',
        message: 'Masukkan kode lokasi seperti LM-01 atau LM-01-LC-02.',
        color: 'orange',
      });
      return;
    }

    await stopScanner();
    // Navigasi penuh: saat sinyal putus/lambat, service worker menyajikan versi offline.
          window.location.assign(`/q/${encodeURIComponent(code)}`);
  };

  return (
    <Container size="sm" px={0}>
      <Stack gap="md">
        <Box>
          <Title order={2} size="h3">
            Scan QR Lemari / Laci
          </Title>
          <Text size="sm" c="dimmed">
            Arahkan kamera belakang ke stiker QR StockLab untuk membuka daftar
            barang secara instan.
          </Text>
        </Box>

        <Card p="sm" radius="md">
          <Stack gap="sm">
            <Box
              id={scannerId}
              w="100%"
              mih={280}
              bg="dark.9"
              style={{
                borderRadius: 'var(--mantine-radius-md)',
                overflow: 'hidden',
              }}
            />

            {cameraState === 'starting' && (
              <Text size="xs" c="dimmed" ta="center">
                Menyalakan kamera belakang...
              </Text>
            )}

            {cameraState === 'error' && cameraError && (
              <Alert
                color="orange"
                variant="light"
                icon={<IconCameraOff size={18} />}
                title="Kamera Tidak Tersedia"
              >
                <Stack gap="xs">
                  <Text size="xs">{cameraError}</Text>
                  <Button
                    size="xs"
                    variant="light"
                    color="orange"
                    leftSection={<IconRefresh size={14} />}
                    onClick={() => void startScanner()}
                    w="fit-content"
                  >
                    Coba Nyalakan Kamera Lagi
                  </Button>
                </Stack>
              </Alert>
            )}

            {cameraState === 'active' && (
              <Group justify="center" gap="xs">
                <IconCamera size={16} color="var(--mantine-color-teal-6)" />
                <Text size="xs" c="teal.7" fw={600}>
                  Kamera aktif — arahkan ke QR Code
                </Text>
              </Group>
            )}
          </Stack>
        </Card>

        <Divider label="Atau masukkan kode manual" labelPosition="center" />

        <Card p="md" radius="md">
          <form onSubmit={handleManualSubmit}>
            <Stack gap="sm">
              <Group gap="xs">
                <IconKeyboard size={18} />
                <Text size="sm" fw={600}>
                  Input Manual Kode QR
                </Text>
              </Group>

              <Group align="flex-end" gap="xs" wrap="nowrap">
                <TextInput
                  placeholder="Contoh: LM-01 atau LM-01-LC-02"
                  leftSection={<IconQrcode size={16} />}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.currentTarget.value)}
                  style={{ flex: 1 }}
                  size="md"
                />
                <Button type="submit" size="md" h={44}>
                  Buka
                </Button>
              </Group>
            </Stack>
          </form>
        </Card>
      </Stack>
    </Container>
  );
}
