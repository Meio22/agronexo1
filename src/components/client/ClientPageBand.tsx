import React from 'react';

/** Petroleum title band with amber curve for the client app. */
export default function ClientPageBand({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[10px] bg-band text-band-foreground px-5 py-5 md:px-7 md:py-6">
      <svg aria-hidden className="pointer-events-none absolute -right-10 -bottom-16 h-44 w-72 text-cta/80" viewBox="0 0 300 180" fill="none">
        <path d="M10 170 C 90 40, 200 30, 300 60" stroke="currentColor" strokeWidth="10" strokeLinecap="round" />
      </svg>
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold leading-tight">{title}</h1>
          {subtitle && <div className="mt-1 text-sm text-band-muted">{subtitle}</div>}
        </div>
        {action}
      </div>
    </div>
  );
}
