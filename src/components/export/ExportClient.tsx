'use client';

import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { MonthPickerInput, type DateValue } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { IconCalendar, IconDownload, IconFileSpreadsheet } from '@tabler/icons-react';

interface ExportPreview {
  month: string;
  periodLabel: string;
  totalTransactions: number;
  totalItems: number;
  totalCabinets: number;
}

export function ExportClient() {
  const [selectedMonth, setSelectedMonth] = useState<DateValue>(() => new Date());
  const [preview, setPreview] = useState<ExportPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const monthKey = selectedMonth
    ? dayjs(selectedMonth).format('YYYY-MM')
    : dayjs().format('YYYY-MM');

  useEffect(() => {
    let cancelled = false;
    const loadPreview = async () => {
      setLoadingPreview(true);
      try {
        const res = await fetch(
          `/api/export/excel?month=${encodeURIComponent(monthKey)}&preview=1`
        );
        if (res.ok && !cancelled) {
          const json = (await res.json()) as ExportPreview;
          setPreview(json);
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };
    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await fetch(
        `/api/export/excel?month=${encodeURIComponent(monthKey)}`
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        notifications.show({
          title: 'Gagal mengunduh',
          message: json.error ?? 'Terjadi kesalahan saat membuat file Excel.',
          color: 'red',
        });
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Rekap_StockLab_${monthKey}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      notifications.show({
        title: 'Berhasil diunduh',
        message: `File Rekap_StockLab_${monthKey}.xlsx siap digunakan.`,
        color: 'teal',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Container size="md" px={0}>
      <Stack gap="md">
        <Box>
          <Title order={2} size="h3">
            Export Rekap Bulanan Excel
          </Title>
          <Text size="sm" c="dimmed">
            Unduh laporan multi-sheet siap cetak berisi stok per lemari dan Log
            Transaksi Bulanan.
          </Text>
        </Box>

        <Card p="lg" radius="md">
          <Stack gap="md">
            <MonthPickerInput
              label="Pilih Periode Bulan & Tahun"
              placeholder="Pilih bulan"
              leftSection={<IconCalendar size={16} />}
              value={selectedMonth}
              onChange={setSelectedMonth}
              maxDate={new Date()}
              w={{ base: '100%', sm: 300 }}
            />

            <Card p="md" radius="sm" bg="gray.0">
              {loadingPreview ? (
                <Group gap="xs">
                  <Loader size="xs" />
                  <Text size="xs" c="dimmed">
                    Menghitung ringkasan periode...
                  </Text>
                </Group>
              ) : preview ? (
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                  <Box>
                    <Text size="xs" c="dimmed">
                      Transaksi Bulan Terpilih
                    </Text>
                    <Text size="lg" fw={800} c="teal.7">
                      {preview.totalTransactions} transaksi
                    </Text>
                  </Box>
                  <Box>
                    <Text size="xs" c="dimmed">
                      Jumlah Sheet Lemari
                    </Text>
                    <Text size="lg" fw={800}>
                      {preview.totalCabinets} sheet
                    </Text>
                  </Box>
                  <Box>
                    <Text size="xs" c="dimmed">
                      Total Master Barang
                    </Text>
                    <Text size="lg" fw={800}>
                      {preview.totalItems} item
                    </Text>
                  </Box>
                </SimpleGrid>
              ) : null}
            </Card>

            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <Group gap="xs">
                <IconFileSpreadsheet
                  size={18}
                  color="var(--mantine-color-teal-6)"
                />
                <Badge variant="light" color="teal" ff="monospace">
                  Rekap_StockLab_{monthKey}.xlsx
                </Badge>
              </Group>

              <Button
                size="md"
                h={44}
                leftSection={<IconDownload size={18} />}
                loading={downloading}
                onClick={handleDownload}
              >
                Unduh Rekap Excel (.xlsx)
              </Button>
            </Group>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
