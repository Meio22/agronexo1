import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarRange } from 'lucide-react';

const MONTHS = [
  { value: '01', label: 'Janeiro' },
  { value: '02', label: 'Fevereiro' },
  { value: '03', label: 'Março' },
  { value: '04', label: 'Abril' },
  { value: '05', label: 'Maio' },
  { value: '06', label: 'Junho' },
  { value: '07', label: 'Julho' },
  { value: '08', label: 'Agosto' },
  { value: '09', label: 'Setembro' },
  { value: '10', label: 'Outubro' },
  { value: '11', label: 'Novembro' },
  { value: '12', label: 'Dezembro' },
];

interface MonthMultiSelectProps {
  months: string[];
  onChange: (months: string[]) => void;
}

export const MonthMultiSelect = ({ months, onChange }: MonthMultiSelectProps) => {
  const [open, setOpen] = useState(false);

  const label = useMemo(() => {
    if (months.length === 0) return 'Todos os meses';
    if (months.length === 1) return MONTHS.find((m) => m.value === months[0])?.label ?? '1 mês';
    return `${months.length} meses selecionados`;
  }, [months]);

  const toggle = (value: string) => {
    onChange(months.includes(value) ? months.filter((m) => m !== value) : [...months, value].sort());
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-start font-normal">
          <CalendarRange className="mr-2 h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 pointer-events-auto" align="start">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">Meses</span>
          <Button variant="ghost" size="sm" onClick={() => onChange([])} disabled={months.length === 0}>
            Limpar
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {MONTHS.map((month) => (
            <label key={month.value} className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={months.includes(month.value)} onCheckedChange={() => toggle(month.value)} />
              <span className="truncate">{month.label}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};
