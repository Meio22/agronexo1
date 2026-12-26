import { Badge } from '@/components/ui/badge';
import type { NFeStatus } from '@/hooks/useNFeDocuments';

const variants: Record<NFeStatus, string> = {
  rascunho: 'bg-gray-100 text-gray-800 border-gray-300',
  enviada: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  processando: 'bg-blue-100 text-blue-800 border-blue-300',
  autorizada: 'bg-green-100 text-green-800 border-green-300',
  rejeitada: 'bg-red-100 text-red-800 border-red-300',
  cancelada: 'bg-gray-100 text-gray-800 border-gray-300',
  denegada: 'bg-orange-100 text-orange-800 border-orange-300',
};

const labels: Record<NFeStatus, string> = {
  rascunho: 'Rascunho',
  enviada: 'Enviada',
  processando: 'Processando',
  autorizada: 'Autorizada',
  rejeitada: 'Rejeitada',
  cancelada: 'Cancelada',
  denegada: 'Denegada',
};

export function NFeStatusBadge({ status }: { status: NFeStatus }) {
  return (
    <Badge variant="outline" className={variants[status] || 'bg-gray-100'}>
      {labels[status] || status}
    </Badge>
  );
}

