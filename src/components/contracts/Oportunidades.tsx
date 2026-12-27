import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusPill } from '@/components/ui/StatusPill';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useSaldo } from '@/hooks/useAlocacao';
import { supabase } from '@/integrations/supabase/client';
import { todaySaoPaulo } from '@/lib/contractInForce';
import { chamarFuncao } from '@/lib/ia';
import { cotacaoDaOportunidade, linhaSobra, sobraDosMeses, type Oportunidade } from '@/lib/oportunidades';
import type { FormVenda } from '@/lib/vendas';

interface Busca { months: number; region: string | null; items: Oportunidade[]; created_at: string }
const TOM = { alta: 'ok', 'média': 'warn', baixa: 'neutral' } as const;

export function Oportunidades({ organizationId, onCotar }: { organizationId: string; onCotar: (form: FormVenda) => void }) {
  const { currentOrganization: o } = useOrganization();
  const qc = useQueryClient(), hoje = todaySaoPaulo(), ano = Number(hoje.slice(0, 4));
  const [meses, setMeses] = useState(6);
  const [regiao, setRegiao] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [buscando, setBuscando] = useState(false);
  const controle = useRef<AbortController | null>(null);
  const saldo = useSaldo(organizationId, [ano, ano + 1]);
  const { data: busca, isPending, isError } = useQuery({
    queryKey: ['oportunidades', organizationId],
    queryFn: async () => {
      const { data, error } = await supabase.from('ai_opportunities').select('months, region, items, created_at').eq('organization_id', organizationId).maybeSingle();
      if (error) throw error;
      return data as unknown as Busca | null;
    },
  });
  const sobra = useMemo(() => (saldo.data ? sobraDosMeses(saldo.data.plano, saldo.data.alocados, hoje, meses) : []), [saldo.data, hoje, meses]);
  // Para montar a cotação vale o período da busca guardada
  const sobraDaBusca = useMemo(() => (saldo.data ? sobraDosMeses(saldo.data.plano, saldo.data.alocados, hoje, 12) : []), [saldo.data, hoje]);
  const lugar = regiao ?? busca?.region ?? [o?.city, o?.state].filter(Boolean).join('/');

  const buscar = async () => {
    const c = new AbortController();
    controle.current = c; setErro(''); setBuscando(true);
    try {
      const lista = sobra.slice(0, 15);
      const r = await chamarFuncao<Busca>('ia', { action: 'oportunidades', organization_id: organizationId, meses, regiao: lugar, sobra: lista.map(linhaSobra), produtos: lista.map((s) => s.nome) }, c.signal);
      qc.setQueryData(['oportunidades', organizationId], r);
    } catch (e) { if (!c.signal.aborted) setErro((e as Error).message); } finally { setBuscando(false); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Oportunidades com IA</CardTitle>
        <CardDescription>A IA cruza a produção sem venda com programas públicos, calendário e tipos de comprador. Ela não consulta a internet: confirme editais e prazos nos sites oficiais.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <div className="min-w-[220px] flex-1 space-y-2 sm:max-w-sm"><Label htmlFor="op-regiao">Região</Label><Input id="op-regiao" maxLength={200} value={lugar} onChange={(e) => setRegiao(e.target.value)} placeholder="Ex.: Arapiraca e municípios vizinhos" /></div>
          <div className="space-y-2"><Label htmlFor="op-meses">Olhar os próximos</Label>
            <select id="op-meses" className="block h-10 rounded-md border border-input bg-background px-3 text-sm" value={meses} onChange={(e) => setMeses(Number(e.target.value))}>{[3, 6, 12].map((m) => <option key={m} value={m}>{m} meses</option>)}</select></div>
          <Button type="submit" disabled={buscando || !sobra.length}>{buscando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}{buscando ? 'Buscando...' : busca ? 'Buscar de novo' : 'Buscar oportunidades'}</Button>
          {buscando && <Button type="button" variant="outline" onClick={() => controle.current?.abort()}>Parar</Button>}
        </form>
        {saldo.data && !sobra.length && <p className="text-sm text-muted-foreground">Não há produção sem venda nos próximos {meses} meses. Atualize a previsão em Planejamento.</p>}
        {(erro || saldo.isError || isError) && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-800">{erro || 'Não foi possível carregar os dados. Atualize a página.'}</p>}
        {!isPending && !busca && !buscando && sobra.length > 0 && <p className="text-sm text-muted-foreground">{sobra.length} {sobra.length === 1 ? 'produto tem' : 'produtos têm'} quantidade livre. Faça a primeira busca.</p>}
        {busca && <>
          <p className="text-sm text-muted-foreground">Busca de {new Date(busca.created_at).toLocaleDateString('pt-BR')}, para {busca.months} meses{busca.region ? `, em ${busca.region}` : ''}.</p>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {busca.items.map((x) => (
              <li key={x.titulo} className="flex flex-col gap-3 rounded-lg border p-4 text-sm">
                <div className="flex items-start justify-between gap-2"><h3 className="text-base font-semibold">{x.titulo}</h3><StatusPill tone={TOM[x.prioridade]}>{x.prioridade}</StatusPill></div>
                <p>{x.por_que}</p>
                <dl className="space-y-2">
                  {([['Canal', x.canal], ['Comprador', x.comprador], ['Produtos', x.produtos.join(', ')], ['Quando', x.janela], ['Como acessar', x.como_acessar], ['Esta semana', x.proximo_passo]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
                </dl>
                <Button className="mt-auto self-start" variant="outline" size="sm" disabled={!saldo.data} aria-label={`Criar cotação: ${x.titulo}`} onClick={() => onCotar(cotacaoDaOportunidade(x, sobraDaBusca))}>Criar cotação</Button>
              </li>
            ))}
          </ul>
        </>}
      </CardContent>
    </Card>
  );
}
