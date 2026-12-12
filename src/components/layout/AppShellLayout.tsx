'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ActionIcon,
  Alert,
  AppShell,
  Avatar,
  Badge,
  Box,
  Button,
  Drawer,
  Group,
  Menu,
  NavLink,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Tooltip,
  UnstyledButton,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconBox,
  IconClipboardCheck,
  IconCloudUpload,
  IconFileSpreadsheet,
  IconHistory,
  IconHome,
  IconLayoutDashboard,
  IconLogout,
  IconMapPin,
  IconMenu2,
  IconMoon,
  IconQrcode,
  IconSun,
  IconUserCog,
  IconUsers,
  IconWifi,
  IconWifiOff,
} from '@tabler/icons-react';
import { SyncProvider } from '@/components/offline/SyncProvider';
import { offlineDb } from '@/lib/offline-db';
import { createClient } from '@/lib/supabase/client';
import { flushPendingTransactions } from '@/lib/sync-manager';

export interface AppShellProfile {
  fullName: string;
  email: string;
  role: 'ADMIN' | 'RESEARCHER';
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof IconLayoutDashboard;
  adminOnly?: boolean;
  researcherOnly?: boolean;
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: IconLayoutDashboard },
  {
    label: 'Scan QR',
    href: '/scan',
    icon: IconQrcode,
    researcherOnly: true,
  },
  { label: 'Inventaris', href: '/items', icon: IconBox },
  { label: 'Lokasi & QR', href: '/locations', icon: IconMapPin },
  {
    label: 'Stock Opname',
    href: '/opname',
    icon: IconClipboardCheck,
    adminOnly: true,
  },
  { label: 'Riwayat Transaksi', href: '/transactions', icon: IconHistory },
  {
    label: 'Export Excel',
    href: '/export',
    icon: IconFileSpreadsheet,
    adminOnly: true,
  },
  {
    label: 'Kelola Pengguna',
    href: '/users',
    icon: IconUsers,
    adminOnly: true,
  },
];

interface AppShellLayoutProps {
  children: React.ReactNode;
  profile?: AppShellProfile | null;
}

export function AppShellLayout({ children, profile }: AppShellLayoutProps) {
  const pathname = usePathname();
  const network = useNetwork();
  const { setColorScheme } = useMantineColorScheme();
  const computedColorScheme = useComputedColorScheme('light', {
    getInitialValueInEffect: true,
  });
  const [loggingOut, setLoggingOut] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [moreMenuOpened, setMoreMenuOpened] = useState(false);

  const pendingCount = useLiveQuery(
    () => offlineDb.pendingTransactions.count(),
    [],
    0
  );

  const handleManualFlush = async () => {
    if (flushing) return;
    setFlushing(true);
    try {
      const res = await flushPendingTransactions(true);
      if (res.sentCount > 0) {
        notifications.show({
          title: 'Sinkronisasi Berhasil',
          message: `${res.sentCount} transaksi terkirim ke server.`,
          color: 'teal',
        });
      } else if (res.failedCount > 0) {
        notifications.show({
          title: 'Ada Transaksi Gagal',
          message: `${res.failedCount} transaksi ditolak server. Periksa stok/data.`,
          color: 'red',
        });
      }
    } finally {
      setFlushing(false);
    }
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const isAdmin = profile?.role === 'ADMIN';

  const visibleNavItems = DESKTOP_NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || !profile || isAdmin) &&
      (!item.researcherOnly || !isAdmin)
  );

  const initials = profile?.fullName
    ? profile.fullName
        .split(' ')
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')
    : 'PL';

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Lanjut bersihkan sesi di server
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Abaikan error jaringan saat logout
    }
    window.location.assign('/login');
  };

  return (
    <SyncProvider>
    <AppShell
      header={{ height: 56 }}
      navbar={{
        width: 240,
        breakpoint: 'sm',
        collapsed: { mobile: true },
      }}
      padding="md"
    >
      <AppShell.Header px="md" className="no-print">
        <Group h="100%" justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/brin-icon.png"
              alt="Logo BRIN"
              width={32}
              height={32}
              style={{ borderRadius: '50%', objectFit: 'contain' }}
            />
            <Box>
              <Text fw={700} size="md" lh={1.1}>
                StockLab
              </Text>
              <Text size="xs" c="dimmed" visibleFrom="sm" lh={1.1}>
                Inventaris Lab Riset BRIN
              </Text>
            </Box>
          </Group>

          <Group gap="sm" wrap="nowrap">
            <Tooltip
              label={
                computedColorScheme === 'dark' ? 'Mode Terang' : 'Mode Gelap'
              }
            >
              <ActionIcon
                variant="default"
                size="md"
                radius="md"
                onClick={() =>
                  setColorScheme(
                    computedColorScheme === 'dark' ? 'light' : 'dark'
                  )
                }
                aria-label="Ubah tema gelap atau terang"
              >
                {computedColorScheme === 'dark' ? (
                  <IconSun size={16} />
                ) : (
                  <IconMoon size={16} />
                )}
              </ActionIcon>
            </Tooltip>

            <Badge
              variant="light"
              color={network.online ? 'teal' : 'orange'}
              leftSection={
                network.online ? (
                  <IconWifi size={14} />
                ) : (
                  <IconWifiOff size={14} />
                )
              }
              size="md"
            >
              {network.online ? 'Online' : 'Offline'}
            </Badge>

            <Menu shadow="md" width={220} position="bottom-end">
              <Menu.Target>
                <UnstyledButton>
                  <Group gap="xs" wrap="nowrap">
                    <Avatar color="teal" radius="xl" size="sm">
                      {initials}
                    </Avatar>
                    <Box visibleFrom="sm">
                      <Text size="xs" fw={600} lh={1.2}>
                        {profile?.fullName ?? 'Periset Lab'}
                      </Text>
                      <Text size="10px" c="dimmed" lh={1.1}>
                        {profile?.role === 'ADMIN'
                          ? 'Admin Lab'
                          : profile?.role === 'RESEARCHER'
                            ? 'Periset'
                            : 'BRIN'}
                      </Text>
                    </Box>
                  </Group>
                </UnstyledButton>
              </Menu.Target>

              <Menu.Dropdown>
                {profile && (
                  <>
                    <Menu.Label>{profile.email}</Menu.Label>
                    <Menu.Divider />
                  </>
                )}
                <Menu.Item
                  component={Link}
                  href="/profile"
                  leftSection={<IconUserCog size={16} />}
                >
                  Profil & Password
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconLogout size={16} />}
                  onClick={handleLogout}
                >
                  Keluar
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm" className="no-print">
        <Stack gap={4} justify="space-between" h="100%">
          <Stack gap={4}>
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);

              return (
                <NavLink
                  key={item.href}
                  component={Link}
                  href={item.href}
                  label={item.label}
                  leftSection={<Icon size={18} stroke={1.8} />}
                  active={active}
                  color="teal"
                  variant="light"
                  style={{ borderRadius: 'var(--mantine-radius-md)' }}
                />
              );
            })}
          </Stack>

          {profile && (
            <Button
              variant="light"
              color="red"
              fullWidth
              leftSection={<IconLogout size={18} />}
              onClick={handleLogout}
              loading={loggingOut}
            >
              Keluar
            </Button>
          )}
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main
        pb={{ base: 92, sm: 'md' }}
        bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))"
      >
        {(!network.online || pendingCount > 0) && (
          <Alert
            color={network.online ? 'blue' : 'orange'}
            variant="light"
            mb="sm"
            py="xs"
            className="no-print"
            icon={
              network.online ? (
                <IconCloudUpload size={18} />
              ) : (
                <IconWifiOff size={18} />
              )
            }
          >
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <Text size="xs" fw={600}>
                {!network.online
                  ? pendingCount > 0
                    ? `Mode Offline • ${pendingCount} transaksi menunggu sinyal`
                    : 'Mode Offline • Membaca dari cache HP'
                  : `${pendingCount} transaksi belum terkirim`}
              </Text>
              {network.online && pendingCount > 0 && (
                <Button
                  size="xs"
                  variant="filled"
                  color="teal"
                  loading={flushing}
                  onClick={handleManualFlush}
                >
                  Kirim Sekarang
                </Button>
              )}
            </Group>
          </Alert>
        )}

        {children}
      </AppShell.Main>

      {/* Mobile Bottom Navigation Bar */}
      <Paper
        hiddenFrom="sm"
        withBorder
        shadow="md"
        radius={0}
        className="no-print"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 200,
          borderLeft: 0,
          borderRight: 0,
          borderBottom: 0,
          paddingBottom: 'env(safe-area-inset-bottom)',
          backgroundColor: 'var(--mantine-color-body)',
        }}
      >
        <Box
          style={{
            display: 'grid',
            gridTemplateColumns: isAdmin ? 'repeat(4, 1fr)' : 'repeat(5, 1fr)',
            alignItems: 'center',
            height: 62,
            paddingInline: 4,
          }}
        >
          <MobileNavItem
            href="/dashboard"
            label="Beranda"
            active={isActive('/dashboard')}
            icon={<IconHome size={20} stroke={1.8} />}
          />

          {!isAdmin && (
            <MobileNavItem
              href="/scan"
              label="Scan QR"
              active={isActive('/scan')}
              icon={<IconQrcode size={20} stroke={1.8} />}
            />
          )}

          <MobileNavItem
            href="/items"
            label="Inventaris"
            active={isActive('/items')}
            icon={<IconBox size={20} stroke={1.8} />}
          />

          <MobileNavItem
            href="/transactions"
            label="Riwayat"
            active={isActive('/transactions')}
            icon={<IconHistory size={20} stroke={1.8} />}
          />

          <UnstyledButton
            onClick={() => setMoreMenuOpened(true)}
            className="mobile-nav-item"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 48,
              paddingBlock: 6,
              borderRadius: 'var(--mantine-radius-md)',
              backgroundColor: moreMenuOpened
                ? 'light-dark(var(--mantine-color-teal-0), rgba(12, 166, 120, 0.14))'
                : 'transparent',
              color: moreMenuOpened
                ? 'light-dark(var(--mantine-color-teal-7), var(--mantine-color-teal-4))'
                : 'var(--mantine-color-dimmed)',
            }}
          >
            <IconMenu2 size={20} stroke={1.8} />
            <Text size="11px" fw={moreMenuOpened ? 700 : 500} mt={3} lh={1.1}>
              Lainnya
            </Text>
          </UnstyledButton>
        </Box>
      </Paper>

      <Drawer
        opened={moreMenuOpened}
        onClose={() => setMoreMenuOpened(false)}
        position="bottom"
        size="auto"
        title="Menu Lainnya"
        styles={{
          content: {
            borderTopLeftRadius: 'var(--mantine-radius-lg)',
            borderTopRightRadius: 'var(--mantine-radius-lg)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          },
        }}
      >
        <Stack gap={4}>
          {visibleNavItems
            .filter(
              (item) =>
                !['/dashboard', '/scan', '/items', '/transactions'].includes(
                  item.href
                )
            )
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.href}
                  component={Link}
                  href={item.href}
                  label={item.label}
                  leftSection={<Icon size={18} stroke={1.8} />}
                  active={isActive(item.href)}
                  color="teal"
                  variant="light"
                  onClick={() => setMoreMenuOpened(false)}
                  style={{ borderRadius: 'var(--mantine-radius-md)' }}
                />
              );
            })}
          <NavLink
            component={Link}
            href="/profile"
            label="Profil & Password"
            leftSection={<IconUserCog size={18} stroke={1.8} />}
            active={isActive('/profile')}
            color="teal"
            variant="light"
            onClick={() => setMoreMenuOpened(false)}
            style={{ borderRadius: 'var(--mantine-radius-md)' }}
          />
        </Stack>
      </Drawer>
    </AppShell>
    </SyncProvider>
  );
}

interface MobileNavItemProps {
  href: string;
  label: string;
  active: boolean;
  icon: React.ReactNode;
}

function MobileNavItem({ href, label, active, icon }: MobileNavItemProps) {
  return (
    <UnstyledButton
      component={Link}
      href={href}
      className="mobile-nav-item"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 48,
        paddingBlock: 6,
        borderRadius: 'var(--mantine-radius-md)',
        backgroundColor: active
          ? 'light-dark(var(--mantine-color-teal-0), rgba(12, 166, 120, 0.14))'
          : 'transparent',
        color: active
          ? 'light-dark(var(--mantine-color-teal-7), var(--mantine-color-teal-4))'
          : 'var(--mantine-color-dimmed)',
      }}
    >
      {icon}
      <Text size="11px" fw={active ? 700 : 500} mt={3} lh={1.1}>
        {label}
      </Text>
    </UnstyledButton>
  );
}
