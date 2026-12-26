import { cn } from '@/lib/utils';

const base = 'h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface Props { label: string; value: string; onChange: (value: string) => void; className?: string }

export function ColumnTextFilter({ label, value, onChange, className, placeholder }: Props & { placeholder?: string }) {
  return (
    <input
      aria-label={`Filtrar por ${label}`}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(base, value && 'border-primary', className)}
    />
  );
}

export function ColumnSelectFilter({ label, value, onChange, className, options }: Props & { options: [value: string, label: string][] }) {
  return (
    <select
      aria-label={`Filtrar por ${label}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(base, value && 'border-primary', className)}
    >
      <option value="">Todos</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
