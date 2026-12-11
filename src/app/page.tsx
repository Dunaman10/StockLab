import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const hdrs = await headers();
  const ua = hdrs.get('user-agent') ?? '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  redirect(isMobile ? '/scan' : '/dashboard');
}
