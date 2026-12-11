import { Badge, Card, Container, Group, Stack, Text, Title } from '@mantine/core';

interface PlaceholderPageProps {
  title: string;
  description: string;
  badge?: string;
}

export function PlaceholderPage({
  title,
  description,
  badge = 'Segera Hadir',
}: PlaceholderPageProps) {
  return (
    <Container size="lg" px={0}>
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Title order={2} size="h3">
            {title}
          </Title>
          <Badge color="teal" variant="light" size="md">
            {badge}
          </Badge>
        </Group>

        <Card p="lg" radius="md">
          <Stack gap="xs">
            <Text fw={600} size="sm">
              Halaman {title}
            </Text>
            <Text size="sm" c="dimmed">
              {description}
            </Text>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
