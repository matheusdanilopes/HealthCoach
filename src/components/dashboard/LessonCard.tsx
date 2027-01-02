'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { lessonOfDay } from '@/lib/lessons';
import { useReadLessons } from '@/lib/use-read-lessons';

/** The day's one-minute lesson; disappears once all have been read. */
export default function LessonCard({ userId, today }: { userId: string; today: string }) {
  const { read } = useReadLessons(userId);
  const lesson = read && lessonOfDay(today, read);
  if (!lesson) return null;
  return (
    <Link
      href={`/aprender#${lesson.id}`}
      className="flex items-center gap-3 rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800/60 p-4 active:scale-[0.99] transition-transform"
    >
      <span className="h-10 w-10 rounded-2xl bg-sky-50 dark:bg-sky-950/30 flex items-center justify-center text-[20px] flex-shrink-0" aria-hidden>{lesson.emoji}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">Lição de 1 minuto</span>
        <span className="block text-[14px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">{lesson.title}</span>
      </span>
      <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 flex-shrink-0" />
    </Link>
  );
}
