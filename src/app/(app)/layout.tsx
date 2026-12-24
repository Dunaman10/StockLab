import {
  AppShellLayout,
  type AppShellProfile,
} from '@/components/layout/AppShellLayout';
import { getCurrentProfile } from '@/lib/auth';

export default async function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let profile: AppShellProfile | null = null;

  try {
    const dbProfile = await getCurrentProfile();
    if (dbProfile) {
      profile = {
        id: dbProfile.id,
        fullName: dbProfile.fullName,
        email: dbProfile.email,
        role: dbProfile.role,
      };
    }
  } catch {
    // Abaikan jika DATABASE_URL atau Supabase belum dikonfigurasi pada tahap setup awal.
    profile = null;
  }

  return <AppShellLayout profile={profile}>{children}</AppShellLayout>;
}
