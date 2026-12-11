'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Box, Button, Card, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconArrowBackUp, IconTool } from '@tabler/icons-react';

export interface BorrowedToolItem {
  itemId: string;
  itemName: string;
  unit: string;
  locationName: string;
  borrowedQty: number;
}

interface BorrowedToolsCardProps {
  initialTools: BorrowedToolItem[];
}

export function BorrowedToolsCard({ initialTools }: BorrowedToolsCardProps) {
  const router = useRouter();
  const [tools, setTools] = useState<BorrowedToolItem[]>(initialTools);
  const [returningId, setReturningId] = useState<string | null>(null);

  const handleQuickReturn = async (tool: BorrowedToolItem) => {
    setReturningId(tool.itemId);
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientTxId: crypto.randomUUID(),
          itemId: tool.itemId,
          type: 'RETURN',
          quantityDelta: 1,
          notes: 'Pengembalian cepat 1-ketukan dari Beranda',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal mengembalikan',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Alat dikembalikan',
        message: `1 ${tool.unit} ${tool.itemName} berhasil dikembalikan.`,
        color: 'teal',
      });

      setTools((prev) =>
        prev
          .map((t) =>
            t.itemId === tool.itemId
              ? { ...t, borrowedQty: t.borrowedQty - 1 }
              : t
          )
          .filter((t) => t.borrowedQty > 0)
      );
      router.refresh();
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
              Alat yang Sedang Saya Pinjam
            </Text>
          </Group>
          <Badge color={tools.length > 0 ? 'indigo' : 'gray'} variant="light">
            {tools.length} alat
          </Badge>
        </Group>

        {tools.length === 0 ? (
          <Text size="xs" c="dimmed">
            Tidak ada alat yang sedang Anda pinjam saat ini.
          </Text>
        ) : (
          <Stack gap="xs">
            {tools.map((tool) => (
              <Card key={tool.itemId} p="sm" radius="sm" bg="gray.0">
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <Box style={{ flex: 1 }}>
                    <Text size="sm" fw={600} lh={1.3}>
                      {tool.itemName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      Dipinjam: {tool.borrowedQty} {tool.unit} •{' '}
                      {tool.locationName}
                    </Text>
                  </Box>

                  <Button
                    size="xs"
                    h={44}
                    color="teal"
                    variant="light"
                    leftSection={<IconArrowBackUp size={16} />}
                    loading={returningId === tool.itemId}
                    onClick={() => handleQuickReturn(tool)}
                  >
                    Kembalikan 1{tool.unit === 'pcs' ? '' : ` ${tool.unit}`}
                  </Button>
                </Group>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
