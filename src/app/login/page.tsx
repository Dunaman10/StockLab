'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Alert,
  Box,
  Button,
  Center,
  Container,
  Divider,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconLock, IconMail } from '@tabler/icons-react';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/client';

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Hubungi Admin Lab atau periksa kotak masuk Anda.';
  }
  if (lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat.';
  }
  return `Gagal masuk ke sistem: ${message}`;
}

function LoginFormContent() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/dashboard';

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    searchParams.get('error') === 'no-profile'
      ? 'Akun ini belum memiliki profil StockLab. Hubungi Admin Lab.'
      : null
  );

  const form = useForm({
    initialValues: {
      email: '',
      password: '',
    },
    validate: {
      email: (value) => {
        const res = loginSchema.shape.email.safeParse(value);
        return res.success ? null : res.error.issues[0]?.message;
      },
      password: (value) => {
        const res = loginSchema.shape.password.safeParse(value);
        return res.success ? null : res.error.issues[0]?.message;
      },
    },
  });

  const handleSubmit = async (values: typeof form.values) => {
    setErrorMsg(null);
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMsg(mapAuthError(error.message));
        return;
      }

      notifications.show({
        title: 'Berhasil masuk',
        message: 'Selamat datang di StockLab.',
        color: 'teal',
      });

      // Hanya izinkan tujuan di situs ini (tolak mis. "//situs-lain.com").
      const target = new URL(nextPath, window.location.origin);
      window.location.assign(
        target.origin === window.location.origin ? target.href : '/dashboard'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menghubungi layanan autentikasi.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

  const fillDemoAccount = (role: 'ADMIN' | 'RESEARCHER') => {
    if (role === 'ADMIN') {
      form.setValues({
        email:
          process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL || 'admin@stocklab.id',
        password:
          process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD || 'AdminStockLab123!',
      });
    } else {
      form.setValues({
        email:
          process.env.NEXT_PUBLIC_DEMO_RESEARCHER_EMAIL ||
          'periset@stocklab.id',
        password:
          process.env.NEXT_PUBLIC_DEMO_RESEARCHER_PASSWORD ||
          'PerisetStockLab123!',
      });
    }
    setErrorMsg(null);
  };

  return (
    <Center
      mih="100dvh"
      bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))"
      p="md"
    >
      <Container size={420} w="100%" px={0}>
        <Paper radius="md" p="xl" withBorder shadow="sm">
          <Stack gap="lg">
            <Stack gap="xs" align="center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/icon-512x512.png"
                alt="Logo StockLab"
                width={56}
                height={56}
                style={{ objectFit: 'contain' }}
              />
              <Box ta="center">
                <Title order={2} size="h3">
                  Masuk ke StockLab
                </Title>
                <Text size="sm" c="dimmed" mt={4}>
                  Sistem Inventaris Laboratorium Riset BRIN
                </Text>
              </Box>
            </Stack>

            {errorMsg && (
              <Alert
                color="red"
                variant="light"
                icon={<IconAlertCircle size={18} />}
                title="Gagal Masuk"
              >
                {errorMsg}
              </Alert>
            )}

            <form onSubmit={form.onSubmit(handleSubmit)}>
              <Stack gap="md">
                <TextInput
                  label="Email"
                  placeholder="nama@brin.go.id"
                  type="email"
                  autoComplete="email"
                  leftSection={<IconMail size={16} />}
                  required
                  {...form.getInputProps('email')}
                />

                <PasswordInput
                  label="Kata Sandi"
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  leftSection={<IconLock size={16} />}
                  required
                  {...form.getInputProps('password')}
                />

                <Button
                  type="submit"
                  fullWidth
                  size="md"
                  loading={loading}
                  mt="xs"
                >
                  Masuk
                </Button>
              </Stack>
            </form>

            {isDemoMode && (
              <Stack gap="xs">
                <Divider label="Mode Demo Klien" labelPosition="center" />
                <Group grow gap="xs">
                  <Button
                    type="button"
                    variant="light"
                    color="teal"
                    size="xs"
                    onClick={() => fillDemoAccount('ADMIN')}
                  >
                    Isi Akun Demo Admin
                  </Button>
                  <Button
                    type="button"
                    variant="light"
                    color="cyan"
                    size="xs"
                    onClick={() => fillDemoAccount('RESEARCHER')}
                  >
                    Isi Akun Demo Periset
                  </Button>
                </Group>
              </Stack>
            )}

            <Text size="xs" c="dimmed" ta="center" lh={1.5}>
              Sesi login tersimpan otomatis di perangkat Anda agar siap digunakan
              untuk pemindaian QR cepat di laboratorium.
            </Text>
          </Stack>
        </Paper>
      </Container>
    </Center>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginFormContent />
    </Suspense>
  );
}
