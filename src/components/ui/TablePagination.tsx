import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  page: number; setPage: (p: number) => void; pageSize: number; setPageSize: (s: number) => void;
  total: number; totalPages: number;
}

export function TablePagination({ page, setPage, pageSize, setPageSize, total, totalPages }: Props) {
  if (total === 0) return null;
  const ini = (page - 1) * pageSize + 1;
  const fim = Math.min(page * pageSize, total);
  const nums: (number | '…')[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) nums.push(p);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-2 py-3 text-sm">
      <span className="text-muted-foreground">Mostrando {ini}–{fim} de {total}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft className="h-4 w-4" /> Anterior
        </Button>
        {nums.map((n, i) => n === '…'
          ? <span key={`e${i}`} className="px-2 text-muted-foreground">…</span>
          : <Button key={n} variant={n === page ? 'default' : 'ghost'} size="sm" onClick={() => setPage(n)}>{n}</Button>)}
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          Próxima <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Por página</span>
        <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
          <SelectTrigger className="h-8 w-20"><SelectValue /></SelectTrigger>
          <SelectContent>{[10, 20, 50, 100].map((s) => <SelectItem key={s} value={String(s)}>{s}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </div>
  );
}
