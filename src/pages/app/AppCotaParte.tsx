import { useEffect, useState } from 'react';
import MemberAppLayout from '@/components/app/MemberAppLayout';
import { useMemberAppApi } from '@/hooks/useMemberAppApi';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Wallet, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { FaixaCota, LegendaCota } from '@/components/repasse/FaixaCota';
import { situacaoParcela, SITUACOES } from '@/lib/cota';
import { todaySaoPaulo } from '@/lib/contractInForce';

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const fmtDate = (d?: string | null) =>
  d ? format(new Date(d + (d.length === 10 ? 'T00:00:00' : '')), 'dd/MM/yyyy', { locale: ptBR }) : '—';

type Summary = {
  quota_value: number;
  total_paid: number;
  pending: number;
  paid_count: number;
  total_installments: number;
};

export default function AppCotaParte() {
  const { call } = useMemberAppApi();
  const [loading, setLoading] = useState(true);
  const [participation, setParticipation] = useState<any | null>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<Summary>({
    quota_value: 0, total_paid: 0, pending: 0, paid_count: 0, total_installments: 0,
  });

  useEffect(() => {
    (async () => {
      try {
        const d = await call('quota');
        setParticipation(d.participation);
        setPayments(d.payments || []);
        setSummary(d.summary);
      } catch (e: any) {
        toast.error(e.message);
      }
      setLoading(false);
    })();
  }, []);

  const pct = summary.quota_value > 0
    ? Math.min(100, Math.round((summary.total_paid / summary.quota_value) * 100))
    : 0;

  const hoje = todaySaoPaulo();
  const statusInfo = (p: any) => {
    const situacao = situacaoParcela(p, hoje);
    if (p.status === 'paid') {
      return { label: SITUACOES[situacao].nome, icon: CheckCircle2, cls: 'bg-green-100 text-green-700 border-green-200' };
    }
    if (situacao === 'atrasada') {
      return { label: 'Atrasada', icon: AlertCircle, cls: 'bg-red-100 text-red-700 border-red-200' };
    }
    return { label: SITUACOES[situacao].nome, icon: Clock, cls: 'bg-amber-100 text-amber-700 border-amber-200' };
  };

  return (
    <MemberAppLayout title="Cota Parte">
      {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}

      {!loading && !participation && (
        <Card>
          <CardContent className="p-6 text-center">
            <Wallet className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Você ainda não possui cota parte cadastrada nesta cooperativa.
            </p>
          </CardContent>
        </Card>
      )}

      {!loading && participation && (
        <div className="space-y-4">
          {/* Summary cards */}
          <div className="grid grid-cols-3 gap-2">
            <Card>
              <CardContent className="p-3">
                <div className="text-[11px] text-muted-foreground">Cota total</div>
                <div className="text-sm font-bold leading-tight mt-1">{fmt(summary.quota_value)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="text-[11px] text-muted-foreground">Pago</div>
                <div className="text-sm font-bold leading-tight mt-1 text-green-700">{fmt(summary.total_paid)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3">
                <div className="text-[11px] text-muted-foreground">Pendente</div>
                <div className="text-sm font-bold leading-tight mt-1 text-amber-700">{fmt(summary.pending)}</div>
              </CardContent>
            </Card>
          </div>

          {/* Progress */}
          <Card>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Progresso de quitação</span>
                <span className="font-semibold">{pct}%</span>
              </div>
              <Progress value={pct} />
              <div className="text-xs text-muted-foreground">
                {summary.paid_count} de {summary.total_installments || payments.length} parcelas pagas
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="text-sm font-semibold">Ano de {hoje.slice(0, 4)}</div>
              <FaixaCota parcelas={payments} ano={Number(hoje.slice(0, 4))} hoje={hoje} larga />
              <LegendaCota />
            </CardContent>
          </Card>

          {/* Installments */}
          <div>
            <div className="text-sm font-semibold mb-2">Parcelas</div>
            {payments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Nenhuma parcela registrada.</p>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => {
                  const s = statusInfo(p);
                  const Icon = s.icon;
                  return (
                    <Card key={p.id}>
                      <CardContent className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-sm">
                              Parcela {p.installment_number}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Vence: {fmtDate(p.due_date)}
                              {p.payment_date && ` · ${p.payment_method === 'repasse' ? 'Descontada' : 'Paga'} em ${fmtDate(p.payment_date)}`}
                              {p.status === 'descontar' && ` · Será descontada do seu próximo pagamento${Number(p.discounted_amount) > 0 ? ` (${fmt(p.discounted_amount)} já descontados)` : ''}`}
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <div className="font-semibold text-sm">{fmt(Number(p.amount || 0))}</div>
                            <Badge variant="outline" className={`mt-1 text-[10px] ${s.cls}`}>
                              <Icon className="h-3 w-3 mr-1" />
                              {s.label}
                            </Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </MemberAppLayout>
  );
}
