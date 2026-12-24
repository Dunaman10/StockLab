import { SlowNetworkFallback } from '@/components/offline/SlowNetworkFallback';
import { Container, SimpleGrid, Skeleton, Stack } from '@mantine/core';

export default function AppLoading() {
  return (
    <>
      <SlowNetworkFallback />
    <Container size="lg" px={0}>
      <Stack gap="md">
        <Skeleton height={72} radius="md" />
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
          <Skeleton height={88} radius="md" />
          <Skeleton height={88} radius="md" />
          <Skeleton height={88} radius="md" />
          <Skeleton height={88} radius="md" />
        </SimpleGrid>
        <Skeleton height={240} radius="md" />
      </Stack>
    </Container>
    </>
  );
}
