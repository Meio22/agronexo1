import logoLight from '@/assets/agronexo-logo.svg';
import logoDark from '@/assets/agronexo-logo-dark.svg';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  /** "light" = white wordmark for dark backgrounds; "dark" = petroleum wordmark for light backgrounds */
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  className?: string;
}

export const BRAND_NAME = 'Agronexo';
export const BRAND_TAGLINE = 'Inteligência que conecta a Agricultura Familiar';

export function BrandLogo({ variant = 'dark', showTagline = false, className }: BrandLogoProps) {
  return (
    <div className={cn('flex flex-col', className)}>
      <img src={variant === 'light' ? logoLight : logoDark} alt={BRAND_NAME} className="h-auto w-full" />
      {showTagline && (
        <span className={cn('mt-1 text-xs font-medium leading-snug', variant === 'light' ? 'text-sidebar-foreground/80' : 'text-muted-foreground')}>
          {BRAND_TAGLINE}
        </span>
      )}
    </div>
  );
}
