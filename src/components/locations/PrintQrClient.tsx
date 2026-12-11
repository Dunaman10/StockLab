'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Container,
  Divider,
  Group,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconArrowLeft, IconPrinter, IconSelectAll } from '@tabler/icons-react';
import type { CabinetWithDrawers } from '@/lib/locations';

interface PrintableLabel {
  id: string;
  name: string;
  parentName: string | null;
  type: 'CABINET' | 'DRAWER';
  qrCode: string;
}

interface PrintQrClientProps {
  cabinets: CabinetWithDrawers[];
  appUrl: string;
}

export function PrintQrClient({ cabinets, appUrl }: PrintQrClientProps) {
  const allLabels = useMemo<PrintableLabel[]>(() => {
    const list: PrintableLabel[] = [];
    for (const cab of cabinets) {
      list.push({
        id: cab.id,
        name: cab.name,
        parentName: null,
        type: 'CABINET',
        qrCode: cab.qrCode,
      });
      for (const dr of cab.drawers) {
        list.push({
          id: dr.id,
          name: dr.name,
          parentName: cab.name,
          type: 'DRAWER',
          qrCode: dr.qrCode,
        });
      }
    }
    return list;
  }, [cabinets]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    allLabels.map((l) => l.id)
  );
  const [qrImages, setQrImages] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const baseUrl = appUrl.replace(/\/$/, '');

    Promise.all(
      allLabels.map(async (label) => {
        const targetUrl = `${baseUrl}/q/${encodeURIComponent(label.qrCode)}`;
        const dataUrl = await QRCode.toDataURL(targetUrl, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        return [label.id, dataUrl] as const;
      })
    ).then((entries) => {
      if (!cancelled) {
        setQrImages(Object.fromEntries(entries));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [allLabels, appUrl]);

  const selectedLabels = allLabels.filter((l) => selectedIds.includes(l.id));
  const allSelected = selectedIds.length === allLabels.length;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        {/* Kontrol Layar (Disembunyikan saat Print) */}
        <Box className="no-print">
          <Stack gap="md">
            <Group justify="space-between" wrap="wrap" gap="sm">
              <Group gap="xs">
                <Button
                  component={Link}
                  href="/locations"
                  variant="subtle"
                  leftSection={<IconArrowLeft size={16} />}
                >
                  Kembali
                </Button>
                <Box>
                  <Title order={2} size="h3">
                    Cetak Label QR Massal
                  </Title>
                  <Text size="sm" c="dimmed">
                    Pilih lemari atau laci yang akan dicetak dalam grid A4 siap
                    gunting.
                  </Text>
                </Box>
              </Group>

              <Group gap="xs">
                <Button
                  variant="light"
                  leftSection={<IconSelectAll size={16} />}
                  onClick={() =>
                    setSelectedIds(
                      allSelected ? [] : allLabels.map((l) => l.id)
                    )
                  }
                >
                  {allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}
                </Button>
                <Button
                  leftSection={<IconPrinter size={16} />}
                  disabled={selectedLabels.length === 0}
                  onClick={() => window.print()}
                >
                  Cetak Label ({selectedLabels.length})
                </Button>
              </Group>
            </Group>

            <Card p="md">
              <Stack gap="xs">
                <Text size="sm" fw={600}>
                  Pilih Lokasi ({selectedLabels.length} dari {allLabels.length}{' '}
                  dipilih)
                </Text>
                <Divider />
                <Group gap="md" wrap="wrap">
                  {allLabels.map((label) => (
                    <Checkbox
                      key={label.id}
                      checked={selectedIds.includes(label.id)}
                      onChange={() => toggleId(label.id)}
                      label={
                        <Text size="xs">
                          <Text span fw={600}>
                            {label.qrCode}
                          </Text>{' '}
                          — {label.parentName ? `${label.parentName} / ` : ''}
                          {label.name}
                        </Text>
                      }
                    />
                  ))}
                </Group>
              </Stack>
            </Card>
          </Stack>
        </Box>

        {/* Area Grid Cetak A4 */}
        {selectedLabels.length === 0 ? (
          <Card p="xl" ta="center" className="no-print">
            <Text size="sm" c="dimmed">
              Pilih minimal 1 label untuk menampilkan pratinjau cetak.
            </Text>
          </Card>
        ) : (
          <Box
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '10px',
            }}
          >
            {selectedLabels.map((label) => (
              <Box
                key={label.id}
                p="sm"
                style={{
                  border: '1px dashed #868e96',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                }}
              >
                <Group justify="space-between" w="100%" mb={6}>
                  <Group gap={4} wrap="nowrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/icons/brin-icon.png"
                      alt="BRIN"
                      width={14}
                      height={14}
                      style={{ borderRadius: '50%', objectFit: 'contain' }}
                    />
                    <Text size="10px" fw={700} c="teal.7" tt="uppercase">
                      StockLab • BRIN
                    </Text>
                  </Group>
                  <Badge
                    size="xs"
                    variant="outline"
                    color={label.type === 'CABINET' ? 'teal' : 'cyan'}
                  >
                    {label.type === 'CABINET' ? 'LEMARI' : 'LACI'}
                  </Badge>
                </Group>

                {qrImages[label.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrImages[label.id]}
                    alt={`QR ${label.qrCode}`}
                    style={{ width: 136, height: 136, display: 'block' }}
                  />
                ) : (
                  <Box w={136} h={136} />
                )}

                <Text size="sm" fw={700} mt={6} lh={1.2} c="dark.9">
                  {label.name}
                </Text>
                {label.parentName && (
                  <Text size="11px" c="dimmed" lh={1.2}>
                    {label.parentName}
                  </Text>
                )}
                <Text
                  size="xs"
                  fw={700}
                  ff="monospace"
                  mt={4}
                  px={8}
                  py={2}
                  bg="gray.1"
                  c="dark.8"
                  style={{ borderRadius: 4 }}
                >
                  {label.qrCode}
                </Text>
              </Box>
            ))}
          </Box>
        )}
      </Stack>
    </Container>
  );
}
