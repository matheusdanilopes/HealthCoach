import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import LessonsClient from './LessonsClient';

export default async function LearnPage() {
  const session = await getSession();
  if (!session?.user) redirect('/login');
  return <LessonsClient userId={session.user.id} />;
}
