import { redirect } from 'next/navigation';
import { getSession, getUserRow } from '@/lib/session';
import { computeTargetsPatch } from '@/lib/energy-targets';
import ProfileClient from './ProfileClient';

export default async function ProfilePage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');

  const row = await getUserRow(session.user.id);
  // The layout saves updated targets in parallel with this render; show the
  // up-to-date values already, so the screen never starts from stale ones.
  const profile = row ? { ...row, ...computeTargetsPatch(row) } : null;

  return (
    <ProfileClient
      profile={profile}
      userId={session.user.id}
      email={session.user.email ?? ''}
    />
  );
}
