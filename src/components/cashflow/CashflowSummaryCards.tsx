import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, TrendingUp, TrendingDown, ArrowRightLeft, FileText, Wallet } from 'lucide-react';

interface CashflowSummaryCardsProps {
  periodLabel: string;
  inflows: number;
  outflows: number;
  balance: number;
  receivable: number;
  payable: number;
  projectedBalance: number;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

const valueClass = 'text-lg sm:text-xl xl:text-2xl font-bold break-words leading-tight';

export const CashflowSummaryCards = ({
  periodLabel,
  inflows,
  outflows,
  balance,
  receivable,
  payable,
  projectedBalance,
}: CashflowSummaryCardsProps) => {
  const cards = [
    {
      title: `Receitas (${periodLabel})`,
      value: inflows,
      icon: <TrendingUp className="h-4 w-4 shrink-0 text-green-600" />,
      className: 'text-green-600',
    },
    {
      title: `Despesas (${periodLabel})`,
      value: outflows,
      icon: <TrendingDown className="h-4 w-4 shrink-0 text-red-600" />,
      className: 'text-red-600',
    },
    {
      title: `Saldo (${periodLabel})`,
      value: balance,
      icon: <DollarSign className={`h-4 w-4 shrink-0 ${balance >= 0 ? 'text-green-600' : 'text-red-600'}`} />,
      className: balance >= 0 ? 'text-green-600' : 'text-red-600',
    },
    {
      title: 'A Receber',
      value: receivable,
      icon: <Wallet className="h-4 w-4 shrink-0 text-blue-600" />,
      className: 'text-blue-600',
    },
    {
      title: 'A Pagar',
      value: payable,
      icon: <ArrowRightLeft className="h-4 w-4 shrink-0 text-orange-600" />,
      className: 'text-orange-600',
    },
    {
      title: 'Saldo Projetado',
      value: projectedBalance,
      icon: (
        <FileText className={`h-4 w-4 shrink-0 ${projectedBalance >= 0 ? 'text-green-600' : 'text-red-600'}`} />
      ),
      className: projectedBalance >= 0 ? 'text-green-600' : 'text-red-600',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.title} className="min-w-0">
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium leading-snug">{card.title}</CardTitle>
            {card.icon}
          </CardHeader>
          <CardContent>
            <div className={`${valueClass} ${card.className}`}>{formatCurrency(card.value)}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default CashflowSummaryCards;
