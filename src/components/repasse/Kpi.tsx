import { Card, CardContent } from '@/components/ui/card';

export const Kpi = ({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) => (
  <Card><CardContent className="p-4"><div className="text-sm text-muted-foreground">{titulo}</div><div className="text-2xl font-bold">{valor}</div><div className="text-xs text-muted-foreground">{detalhe}</div></CardContent></Card>
);
