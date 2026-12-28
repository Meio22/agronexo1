import React from 'react';
import { cn } from '@/lib/utils';

interface PageBandProps {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/** Petroleum title band with the amber curve, from the Agronexo prototype. Presentation only. */
export function PageBand({ eyebrow, title, description, actions, className }: PageBandProps) {
  return (
    <section className={cn('relative -mx-6 -mt-6 mb-6 md:-mx-8 overflow-hidden bg-band px-6 pb-7 pt-2 text-band-foreground md:px-8', className)}>
      <div className="relative z-10 max-w-3xl">
        {eyebrow && <p className="text-sm font-bold text-warning">{eyebrow}</p>}
        <h1 className="mt-0.5 text-[2rem] font-bold leading-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-[62ch] text-[0.96875rem] text-band-muted">{description}</p>}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      <svg className="pointer-events-none absolute bottom-0 right-0 z-0 hidden h-[9.375rem] w-[21.25rem] lg:block" viewBox="0 0 340 150" aria-hidden="true">
        <path d="M340 34 C 250 40, 210 120, 120 118 S 30 150, 10 150" fill="none" stroke="hsl(var(--warning))" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </section>
  );
}
