import { Container, SimpleGrid, Skeleton, Stack } from '@mantine/core';

export default function Loading() {
  return (
    <Container size="lg" py="md">
      <Stack gap="md">
        <Skeleton height={56} radius="md" />
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
          <Skeleton height={90} radius="md" />
          <Skeleton height={90} radius="md" />
          <Skeleton height={90} radius="md" />
          <Skeleton height={90} radius="md" />
        </SimpleGrid>
        <Skeleton height={220} radius="md" />
      </Stack>
    </Container>
  );
}
