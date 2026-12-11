import { LocationsManagerClient } from '@/components/locations/LocationsManagerClient';
import { requireProfile } from '@/lib/auth';
import { getLocationsHierarchy } from '@/lib/locations';

export default async function LocationsPage() {
  const profile = await requireProfile();
  const cabinets = await getLocationsHierarchy();

  return (
    <LocationsManagerClient
      initialCabinets={cabinets}
      isAdmin={profile.role === 'ADMIN'}
    />
  );
}
