'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Card, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconArrowBackUp, IconTool } from '@tabler/icons-react';
import { submitTransactionOfflineAware } from '@/lib/sync-manager';

export interface BorrowedToolItem {
  itemId: string;
  itemName: string;
  unit: string;
  locationName: string;
  borrowerName: string;
  borrowedSince: string;
  borrowedQty: number;
}

interface BorrowedToolsCardProps {
  initialTools: BorrowedToolItem[];
  title?: string;
  showBorrower?: boolean;
  canReturn?: boolean;
}

export function BorrowedToolsCard({
  initialTools,
  title = 'Alat yang Sedang Dipinjam',
  showBorrower = false,
  canReturn = true,
}: BorrowedToolsCardProps) {
  const router = useRouter();
  const [tools, setTools] = useState<BorrowedToolItem[]>(initialTools);
  const [source, setSource] = useState(initialTools);
  if (source !== initialTools) {
    setSource(initialTools);
    setTools(initialTools);
  }
  const [returningId, setReturningId] = useState<string | null>(null);

  const handleQuickReturn = async (tool: BorrowedToolItem) => {
    setReturningId(tool.itemId);
    try {
      const res = await submitTransactionOfflineAware({
        itemId: tool.itemId,
        type: 'RETURN',
        quantityDelta: 1,
        notes: 'Pengembalian cepat 1-ketukan dari Dashboard',
      });

      if (res.queued) {
        notifications.show({
          title: 'Antrean Offline',
          message: 'Tersimpan di HP — otomatis terkirim saat sinyal kembali.',
          color: 'orange',
        });
      } else {
        notifications.show({
          title: 'Alat dikembalikan',
          message: `1 ${tool.unit} ${tool.itemName} berhasil dikembalikan.`,
          color: 'teal',
        });
      }

      setTools((prev) =>
        prev
          .map((t) =>
            t.itemId === tool.itemId
              ? { ...t, borrowedQty: t.borrowedQty - 1 }
              : t
          )
          .filter((t) => t.borrowedQty > 0)
      );
      if (!res.queued) router.refresh();
    } catch (err) {
      notifications.show({
        title: 'Gagal mengembalikan',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
        color: 'red',
      });
    } finally {
      setReturningId(null);
    }
  };

  return (
    <Card p="md" radius="md">
      <Stack gap="sm">
        <Group justify="space-between" align="center">
          <Group gap="xs">
            <IconTool size={18} color="var(--mantine-color-indigo-6)" />
            <Text fw={700} size="sm">
              {title}
            </Text>
          </Group>
          <Badge color={tools.length > 0 ? 'indigo' : 'gray'} variant="light">
            {tools.length} alat
          </Badge>
        </Group>

        {tools.length === 0 ? (
          <Text size="xs" c="dimmed">
            Tidak ada alat yang sedang dipinjam saat ini.
          </Text>
        ) : (
          <Stack gap="xs">
            {tools.map((tool, idx) => (
              <Card
                key={`${tool.itemId}-${tool.borrowerName}-${idx}`}
                p="sm"
                radius="sm"
                withBorder
              >
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <Box style={{ flex: 1 }}>
                    <Text size="sm" fw={600} lh={1.3}>
                      {tool.itemName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {showBorrower ? `${tool.borrowerName} • ` : ''}
                      {tool.borrowedQty} {tool.unit} • {tool.locationName}
                      {tool.borrowedSince ? ` • Sejak ${tool.borrowedSince}` : ''}
                    </Text>
                  </Box>

                  {canReturn && (
                    <Button
                      size="xs"
                      h={44}
                      color="teal"
                      variant="light"
                      leftSection={<IconArrowBackUp size={16} />}
                      loading={returningId === tool.itemId}
                      onClick={() => handleQuickReturn(tool)}
                    >
                      Tandai Kembali
                    </Button>
                  )}
                </Group>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
