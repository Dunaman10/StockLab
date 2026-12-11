import { ProfileSettingsClient } from '@/components/profile/ProfileSettingsClient';
import { requireProfile } from '@/lib/auth';

export default async function ProfilePage() {
  const profile = await requireProfile();

  return (
    <ProfileSettingsClient
      initialFullName={profile.fullName}
      email={profile.email}
      role={profile.role}
    />
  );
}
