import React from 'react';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  detail?: string;
  /** Com onClick o indicador vira botão que filtra a lista. */
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
}

export function KpiCard({ label, value, detail, onClick, active, disabled }: KpiCardProps) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-3xl font-bold tabular-nums">{value}</span>
      {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
    </>
  );
  const base = 'flex flex-col gap-1 rounded-lg border bg-card p-4 text-left text-card-foreground';
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(base, 'transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60', active && 'border-primary ring-1 ring-primary')}
    >
      {body}
    </button>
  );
}
