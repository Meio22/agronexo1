import { useSearchParams } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { AssinaturasTab } from '@/components/gestor/financeiro/AssinaturasTab';
import { BoletosTab } from '@/components/gestor/financeiro/BoletosTab';
import { NotasTab } from '@/components/gestor/financeiro/NotasTab';
import { Badge } from '@/components/ui/badge';
import { LoadError } from '@/components/ui/LoadError';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAssinaturas, useBoletos, useConfigFiscal, useCoops, useNotas, usePlanos, useStatusIntegracao } from '@/hooks/useCobrancas';

const GestorFinanceiro = () => {
  const [params, setParams] = useSearchParams();
  const tab = ['boletos', 'notas'].find((t) => t === params.get('tab')) ?? 'assinaturas';
  const consultas = { coops: useCoops(), planos: usePlanos(), assinaturas: useAssinaturas(), boletos: useBoletos(), notas: useNotas(), config: useConfigFiscal() };
  const { data: status } = useStatusIntegracao();
  const todas = Object.values(consultas);
  const falhou = todas.some((q) => q.isError && q.data === undefined);
  const { coops, planos, assinaturas, boletos, notas, config } = consultas;
  const pronto = coops.data && planos.data && assinaturas.data && boletos.data && notas.data && config.data !== undefined;
  const faltas = status && [
    !status.asaas && 'a chave do Asaas (boletos e notas não podem ser emitidos)',
    !status.webhook && 'o token do webhook (pagamentos e notas não são atualizados sozinhos)',
    !status.email && 'o SMTP dos boletos e notas (só o e-mail do próprio Asaas será enviado)',
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold"><Wallet className="h-6 w-6" /> Financeiro {status?.asaas && !status.erro && status.ambiente === 'sandbox' && <Badge variant="warn">Ambiente de teste do Asaas</Badge>}</h1>
        <p className="text-sm text-muted-foreground">Assinaturas das cooperativas, boletos e notas fiscais emitidos pelo Asaas.</p>
      </div>
      {status?.asaas && status.erro && <div role="alert" className="rounded-lg border border-destructive bg-card p-4 text-sm"><b>Configuração do Asaas:</b> {status.erro}</div>}
      {!!faltas?.length && (
        <div role="alert" className="rounded-lg border bg-card p-4 text-sm"><b>Falta configurar nos secrets do Supabase:</b><ul className="mt-1 list-disc pl-5">{faltas.map((x) => <li key={String(x)}>{x}</li>)}</ul></div>
      )}
      {falhou && <LoadError what="as cobranças" onRetry={() => Promise.all(todas.map((q) => q.refetch()))} />}
      {!falhou && !pronto && <div className="py-8 text-center text-muted-foreground">Carregando...</div>}
      {pronto && (
        <Tabs value={tab} onValueChange={(t) => setParams({ tab: t })}>
          <TabsList><TabsTrigger value="assinaturas">Assinaturas</TabsTrigger><TabsTrigger value="boletos">Boletos e Cobranças</TabsTrigger><TabsTrigger value="notas">Notas Fiscais</TabsTrigger></TabsList>
          <TabsContent value="assinaturas"><AssinaturasTab coops={coops.data} planos={planos.data} assinaturas={assinaturas.data} status={status} /></TabsContent>
          <TabsContent value="boletos"><BoletosTab coops={coops.data} planos={planos.data} assinaturas={assinaturas.data} boletos={boletos.data} notas={notas.data} config={config.data!} ambiente={status?.ambiente} /></TabsContent>
          <TabsContent value="notas"><NotasTab coops={coops.data} planos={planos.data} assinaturas={assinaturas.data} boletos={boletos.data} notas={notas.data} config={config.data!} ambiente={status?.ambiente} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default GestorFinanceiro;
