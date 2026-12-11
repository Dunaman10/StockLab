'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconKey, IconUser } from '@tabler/icons-react';
import { createClient } from '@/lib/supabase/client';

interface ProfileSettingsClientProps {
  initialFullName: string;
  email: string;
  role: 'ADMIN' | 'RESEARCHER';
}

export function ProfileSettingsClient({
  initialFullName,
  email,
  role,
}: ProfileSettingsClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      notifications.show({
        title: 'Validasi',
        message: 'Nama lengkap minimal 2 karakter.',
        color: 'orange',
      });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal menyimpan',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Profil Diperbarui',
        message: 'Nama profil Anda berhasil disimpan.',
        color: 'teal',
      });
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      notifications.show({
        title: 'Validasi',
        message: 'Kata sandi baru minimal 6 karakter.',
        color: 'orange',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      notifications.show({
        title: 'Validasi',
        message: 'Konfirmasi kata sandi tidak cocok.',
        color: 'orange',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        notifications.show({
          title: 'Gagal mengubah kata sandi',
          message: error.message,
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Kata Sandi Diperbarui',
        message: 'Kata sandi Anda berhasil diubah.',
        color: 'teal',
      });
      setNewPassword('');
      setConfirmPassword('');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Container size="sm" px={0}>
      <Stack gap="md">
        <Box>
          <Title order={2} size="h3">
            Profil & Kata Sandi
          </Title>
          <Text size="sm" c="dimmed">
            Kelola informasi akun dan keamanan kata sandi Anda.
          </Text>
        </Box>

        <Card p="lg" radius="md">
          <form onSubmit={handleSaveProfile}>
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <Group gap="xs">
                  <IconUser size={18} color="var(--mantine-color-teal-6)" />
                  <Text fw={700} size="sm">
                    Informasi Profil
                  </Text>
                </Group>
                <Badge color={role === 'ADMIN' ? 'teal' : 'cyan'} variant="light">
                  {role === 'ADMIN' ? 'Admin Lab' : 'Periset'}
                </Badge>
              </Group>

              <TextInput label="Email" value={email} disabled />

              <TextInput
                label="Nama Lengkap"
                placeholder="Masukkan nama lengkap Anda"
                required
                value={fullName}
                onChange={(e) => setFullName(e.currentTarget.value)}
              />

              <Group justify="flex-end">
                <Button
                  type="submit"
                  leftSection={<IconCheck size={16} />}
                  loading={savingProfile}
                >
                  Simpan Profil
                </Button>
              </Group>
            </Stack>
          </form>
        </Card>

        <Card p="lg" radius="md">
          <form onSubmit={handleChangePassword}>
            <Stack gap="md">
              <Group gap="xs">
                <IconKey size={18} color="var(--mantine-color-cyan-6)" />
                <Text fw={700} size="sm">
                  Ganti Kata Sandi
                </Text>
              </Group>

              <PasswordInput
                label="Kata Sandi Baru"
                placeholder="Minimal 6 karakter"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.currentTarget.value)}
              />

              <PasswordInput
                label="Konfirmasi Kata Sandi Baru"
                placeholder="Ulangi kata sandi baru"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.currentTarget.value)}
              />

              <Group justify="flex-end">
                <Button
                  type="submit"
                  color="cyan"
                  leftSection={<IconKey size={16} />}
                  loading={savingPassword}
                >
                  Perbarui Kata Sandi
                </Button>
              </Group>
            </Stack>
          </form>
        </Card>
      </Stack>
    </Container>
  );
}
