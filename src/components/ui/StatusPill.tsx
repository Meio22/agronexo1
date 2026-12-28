import { cn } from '@/lib/utils';
import type { Tone } from '@/lib/memberList';

const TONES: Record<Tone, string> = {
  ok: 'bg-green-100 text-green-800',
  warn: 'bg-yellow-100 text-yellow-800',
  bad: 'bg-red-100 text-red-800',
  brand: 'bg-primary/10 text-primary',
  neutral: 'bg-muted text-muted-foreground',
};

export function StatusPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={cn('inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs', TONES[tone])}>{children}</span>;
}
