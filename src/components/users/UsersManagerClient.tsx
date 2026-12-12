'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { DataTable } from 'mantine-datatable';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Modal,
  Pagination,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconEdit,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUserPlus,
} from '@tabler/icons-react';

export interface UserProfileRow {
  id: string;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'RESEARCHER';
  createdAt: string;
}

interface UsersManagerClientProps {
  initialUsers: UserProfileRow[];
  currentUserId: string;
}

export function UsersManagerClient({
  initialUsers,
  currentUserId,
}: UsersManagerClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<UserProfileRow[]>(initialUsers);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  const [formOpened, { open: openForm, close: closeForm }] =
    useDisclosure(false);
  const [editingUser, setEditingUser] = useState<UserProfileRow | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'RESEARCHER'>('RESEARCHER');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserProfileRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshUsers = async () => {
    const res = await fetch('/api/users');
    if (res.ok) {
      const json = await res.json();
      setUsers(json.data ?? []);
    }
    router.refresh();
  };

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('RESEARCHER');
    openForm();
  };

  const handleOpenEdit = (user: UserProfileRow) => {
    setEditingUser(user);
    setFullName(user.fullName);
    setEmail(user.email);
    setPassword('');
    setRole(user.role);
    openForm();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      notifications.show({
        title: 'Validasi',
        message: 'Nama lengkap minimal 2 karakter.',
        color: 'orange',
      });
      return;
    }

    if (!editingUser && password.length < 6) {
      notifications.show({
        title: 'Validasi',
        message: 'Kata sandi minimal 6 karakter.',
        color: 'orange',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users';
      const method = editingUser ? 'PATCH' : 'POST';
      const payload = editingUser
        ? {
            fullName: fullName.trim(),
            role,
            ...(password.trim() ? { password: password.trim() } : {}),
          }
        : {
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            role,
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
        title: 'Berhasil',
        message: editingUser
          ? 'Data pengguna diperbarui.'
          : 'Pengguna baru berhasil ditambahkan.',
        color: 'teal',
      });
      closeForm();
      await refreshUsers();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        notifications.show({
          title: 'Gagal menghapus',
          message: json.error ?? 'Terjadi kesalahan.',
          color: 'red',
        });
        return;
      }

      notifications.show({
        title: 'Terhapus',
        message: `Akun ${deleteTarget.fullName} berhasil dihapus.`,
        color: 'teal',
      });
      setDeleteTarget(null);
      await refreshUsers();
    } finally {
      setDeleting(false);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Box>
            <Title order={2} size="h3">
              Kelola Pengguna
            </Title>
            <Text size="sm" c="dimmed">
              Tambah atau ubah akun Periset dan Admin Lab. Akun Admin tidak
              dapat dihapus.
            </Text>
          </Box>

          <Button leftSection={<IconUserPlus size={16} />} onClick={handleOpenAdd}>
            Tambah Pengguna
          </Button>
        </Group>

        <TextInput
          placeholder="Cari nama atau email pengguna..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            setPage(1);
          }}
        />

        {/* Tampilan Mobile: Kartu pengguna */}
        <Stack gap="xs" hiddenFrom="sm">
          {filtered.length === 0 ? (
            <Card p="lg" ta="center">
              <Text size="sm" c="dimmed">
                Belum ada pengguna.
              </Text>
            </Card>
          ) : (
            filtered
              .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
              .map((u) => (
                <Card key={u.id} p="sm" radius="md">
                  <Group justify="space-between" wrap="nowrap" gap="xs">
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Group gap={6} wrap="wrap">
                        <Text size="sm" fw={700} truncate>
                          {u.fullName}
                        </Text>
                        <Badge
                          size="xs"
                          color={u.role === 'ADMIN' ? 'teal' : 'cyan'}
                          variant="light"
                        >
                          {u.role === 'ADMIN' ? 'Admin' : 'Periset'}
                        </Badge>
                      </Group>
                      <Text size="xs" c="dimmed" truncate>
                        {u.email}
                      </Text>
                    </Box>

                    <Group gap={4} wrap="nowrap">
                      <ActionIcon
                        variant="light"
                        color="teal"
                        size="lg"
                        onClick={() => handleOpenEdit(u)}
                        aria-label={`Edit ${u.fullName}`}
                      >
                        <IconEdit size={16} />
                      </ActionIcon>
                      {u.role !== 'ADMIN' && (
                        <ActionIcon
                          variant="light"
                          color="red"
                          size="lg"
                          onClick={() => setDeleteTarget(u)}
                          aria-label={`Hapus ${u.fullName}`}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      )}
                    </Group>
                  </Group>
                </Card>
              ))
          )}
          {filtered.length > PAGE_SIZE && (
            <Group justify="center" mt="xs">
              <Pagination
                total={Math.ceil(filtered.length / PAGE_SIZE)}
                value={page}
                onChange={setPage}
                size="sm"
              />
            </Group>
          )}
        </Stack>

        {/* Tampilan Desktop: DataTable */}
        <Box visibleFrom="sm">
        <DataTable
          withTableBorder
          borderRadius="md"
          striped
          highlightOnHover
          minHeight={200}
          records={filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
          totalRecords={filtered.length}
          recordsPerPage={PAGE_SIZE}
          page={page}
          onPageChange={setPage}
          noRecordsText="Belum ada pengguna."
          columns={[
            {
              accessor: 'fullName',
              title: 'Nama Lengkap',
              render: (u) => (
                <Group gap="xs">
                  <Text size="sm" fw={600}>
                    {u.fullName}
                  </Text>
                  {u.id === currentUserId && (
                    <Badge size="xs" color="gray" variant="outline">
                      Anda
                    </Badge>
                  )}
                </Group>
              ),
            },
            {
              accessor: 'email',
              title: 'Email',
              render: (u) => <Text size="sm">{u.email}</Text>,
            },
            {
              accessor: 'role',
              title: 'Peran',
              render: (u) => (
                <Badge
                  size="sm"
                  color={u.role === 'ADMIN' ? 'teal' : 'cyan'}
                  variant="light"
                >
                  {u.role === 'ADMIN' ? 'Admin Lab' : 'Periset'}
                </Badge>
              ),
            },
            {
              accessor: 'createdAt',
              title: 'Terdaftar',
              render: (u) => (
                <Text size="xs" c="dimmed">
                  {dayjs(u.createdAt).format('DD MMM YYYY')}
                </Text>
              ),
            },
            {
              accessor: 'actions',
              title: 'Aksi',
              textAlign: 'right',
              render: (u) => (
                <Group gap={4} justify="flex-end" wrap="nowrap">
                  <Tooltip label="Edit Pengguna">
                    <ActionIcon
                      variant="subtle"
                      color="teal"
                      onClick={() => handleOpenEdit(u)}
                      aria-label={`Edit ${u.fullName}`}
                    >
                      <IconEdit size={16} />
                    </ActionIcon>
                  </Tooltip>
                  {u.role !== 'ADMIN' ? (
                    <Tooltip label="Hapus Periset">
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        onClick={() => setDeleteTarget(u)}
                        aria-label={`Hapus ${u.fullName}`}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  ) : (
                    <Tooltip label="Akun Admin tidak dapat dihapus">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        disabled
                        aria-label="Admin tidak dapat dihapus"
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </Group>
              ),
            },
          ]}
        />
        </Box>
      </Stack>

      {/* Modal Tambah / Edit Pengguna */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={editingUser ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
        centered
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            <TextInput
              label="Nama Lengkap"
              placeholder="Contoh: Dr. Budi Santoso"
              required
              value={fullName}
              onChange={(e) => setFullName(e.currentTarget.value)}
            />

            <TextInput
              label="Email"
              type="email"
              placeholder="nama@brin.go.id"
              required
              disabled={Boolean(editingUser)}
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />

            <Select
              label="Peran (Role)"
              data={[
                { value: 'RESEARCHER', label: 'Periset (Researcher)' },
                { value: 'ADMIN', label: 'Admin Lab' },
              ]}
              value={role}
              disabled={editingUser?.id === currentUserId}
              onChange={(v) =>
                setRole((v as 'ADMIN' | 'RESEARCHER') ?? 'RESEARCHER')
              }
            />

            <PasswordInput
              label={
                editingUser
                  ? 'Reset Kata Sandi (Opsional)'
                  : 'Kata Sandi Awal'
              }
              placeholder={
                editingUser
                  ? 'Kosongkan jika tidak ingin mengubah'
                  : 'Minimal 6 karakter'
              }
              required={!editingUser}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
            />

            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={closeForm}>
                Batal
              </Button>
              <Button
                type="submit"
                leftSection={
                  editingUser ? <IconEdit size={16} /> : <IconPlus size={16} />
                }
                loading={saving}
              >
                {editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus Periset */}
      <Modal
        opened={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Pengguna?"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            Apakah Anda yakin ingin menghapus akun{' '}
            <Text span fw={700}>
              {deleteTarget?.fullName}
            </Text>{' '}
            ({deleteTarget?.email})?
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button
              color="red"
              loading={deleting}
              onClick={handleConfirmDelete}
            >
              Hapus Akun
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}
