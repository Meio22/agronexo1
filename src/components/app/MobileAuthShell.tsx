import React, { useState } from 'react';

interface Props {
  orgName: string;
  appLabel: string;
  logoUrl?: string | null;
  highlights?: string[];
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Login layout for the installable apps: petroleum top/side + white form card. */
export default function MobileAuthShell({ orgName, appLabel, logoUrl, highlights, children, footer }: Props) {
  const [logoFailed, setLogoFailed] = useState(false);
  const initials = orgName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const logo = logoUrl && !logoFailed ? (
    <img src={logoUrl} alt={orgName} onError={() => setLogoFailed(true)}
      className="h-16 md:h-20 w-auto min-w-[64px] max-w-[200px] object-contain rounded-2xl bg-white p-2 shadow-sm" />
  ) : (
    <div className="h-16 w-16 md:h-20 md:w-20 rounded-2xl bg-cta text-cta-foreground flex items-center justify-center text-xl font-bold">{initials || 'AN'}</div>
  );

  return (
    <div className="min-h-dvh flex flex-col md:grid md:grid-cols-2 bg-background">
      <aside
        className="relative overflow-hidden bg-band text-band-foreground flex flex-col items-center justify-center text-center px-6 pb-14 md:pb-10 md:p-10"
        style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}
      >
        <svg aria-hidden className="pointer-events-none absolute -left-16 -bottom-28 h-48 w-[28rem] md:h-80 md:w-[36rem] text-cta/80" viewBox="0 0 300 180" fill="none">
          <path d="M0 170 C 90 40, 200 30, 300 60" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        </svg>
        <div className="relative flex flex-col items-center gap-3 md:gap-5">
          {logo}
          <div>
            <p className="text-[11px] uppercase tracking-widest text-band-muted">{appLabel}</p>
            <h2 className="mt-1 text-base md:text-2xl font-bold leading-snug max-w-sm md:max-w-md">{orgName}</h2>
          </div>
          {highlights && (
            <ul className="hidden md:block space-y-2 text-sm text-band-muted">
              {highlights.map((h) => <li key={h}>{h}</li>)}
            </ul>
          )}
        </div>
      </aside>

      <main
        className="relative -mt-8 md:mt-0 flex-1 rounded-t-3xl md:rounded-none bg-background flex flex-col items-center md:justify-center px-5 pt-7 md:p-6"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="w-full max-w-sm flex-1 md:flex-none flex flex-col gap-6">
          {children}
          {footer && <div className="mt-auto md:mt-0 space-y-3">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
