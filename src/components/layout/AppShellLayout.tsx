'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ActionIcon,
  AppShell,
  Avatar,
  Badge,
  Box,
  Group,
  Menu,
  NavLink,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconBox,
  IconClipboardCheck,
  IconFileSpreadsheet,
  IconFlask,
  IconHistory,
  IconHome,
  IconLayoutDashboard,
  IconLogout,
  IconMapPin,
  IconQrcode,
  IconWifi,
  IconWifiOff,
} from '@tabler/icons-react';
import { createClient } from '@/lib/supabase/client';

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
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: IconLayoutDashboard },
  { label: 'Scan QR', href: '/scan', icon: IconQrcode },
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
];

interface AppShellLayoutProps {
  children: React.ReactNode;
  profile?: AppShellProfile | null;
}

export function AppShellLayout({ children, profile }: AppShellLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const network = useNetwork();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const visibleNavItems = DESKTOP_NAV_ITEMS.filter(
    (item) => !item.adminOnly || !profile || profile.role === 'ADMIN'
  );

  const initials = profile?.fullName
    ? profile.fullName
        .split(' ')
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')
    : 'PL';

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      notifications.show({
        title: 'Berhasil keluar',
        message: 'Anda telah keluar dari StockLab.',
        color: 'teal',
      });
      router.push('/login');
      router.refresh();
    } catch {
      router.push('/login');
    }
  };

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{
        width: 240,
        breakpoint: 'sm',
        collapsed: { mobile: true },
      }}
      padding="md"
    >
      <AppShell.Header px="md">
        <Group h="100%" justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap">
            <ThemeIcon size={32} radius="md" variant="light" color="teal">
              <IconFlask size={18} stroke={2} />
            </ThemeIcon>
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

      <AppShell.Navbar p="sm">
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
            <Tooltip label="Keluar dari akun" position="right">
              <ActionIcon
                variant="subtle"
                color="red"
                size="lg"
                w="100%"
                onClick={handleLogout}
                aria-label="Keluar"
              >
                <Group gap="xs">
                  <IconLogout size={18} />
                  <Text size="sm" fw={500}>
                    Keluar
                  </Text>
                </Group>
              </ActionIcon>
            </Tooltip>
          )}
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main
        pb={{ base: 92, sm: 'md' }}
        bg="var(--mantine-color-gray-0)"
      >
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
        <Group
          justify="space-around"
          align="center"
          h={64}
          px="xs"
          wrap="nowrap"
        >
          <MobileNavItem
            href="/dashboard"
            label="Beranda"
            active={isActive('/dashboard')}
            icon={<IconHome size={22} stroke={1.8} />}
          />

          <UnstyledButton
            component={Link}
            href="/scan"
            aria-label="Scan QR"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 64,
              minHeight: 48,
              marginTop: -18,
            }}
          >
            <ThemeIcon
              size={52}
              radius="xl"
              color="teal"
              variant="filled"
              style={{
                boxShadow: 'var(--mantine-shadow-md)',
                border: '3px solid var(--mantine-color-body)',
              }}
            >
              <IconQrcode size={26} stroke={2} />
            </ThemeIcon>
            <Text
              size="11px"
              fw={isActive('/scan') ? 700 : 600}
              c="teal.7"
              mt={2}
            >
              Scan QR
            </Text>
          </UnstyledButton>

          <MobileNavItem
            href="/items"
            label="Inventaris"
            active={isActive('/items')}
            icon={<IconBox size={22} stroke={1.8} />}
          />

          <MobileNavItem
            href="/transactions"
            label="Riwayat"
            active={isActive('/transactions')}
            icon={<IconHistory size={22} stroke={1.8} />}
          />
        </Group>
      </Paper>
    </AppShell>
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
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 56,
        minHeight: 44,
        color: active
          ? 'var(--mantine-color-teal-7)'
          : 'var(--mantine-color-dimmed)',
      }}
    >
      {icon}
      <Text size="11px" fw={active ? 700 : 500} mt={2}>
        {label}
      </Text>
    </UnstyledButton>
  );
}
