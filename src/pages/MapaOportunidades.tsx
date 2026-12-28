import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPinned, Search, Settings2 } from 'lucide-react';
import FichaPlayer from '@/components/mercado/FichaPlayer';
import HistoricoTab from '@/components/mercado/HistoricoTab';
import ListaCompradores from '@/components/mercado/ListaCompradores';
import MapaPlayers, { FAIXAS } from '@/components/mercado/MapaPlayers';
import PesquisarPrecosDialog from '@/components/mercado/PesquisarPrecosDialog';
import PrecosTab from '@/components/mercado/PrecosTab';
import RegistrarPrecoDialog from '@/components/mercado/RegistrarPrecoDialog';
import TerritorioDialog from '@/components/mercado/TerritorioDialog';
import { PageBand } from '@/components/layout/PageBand';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/KpiCard';
import { Label } from '@/components/ui/label';
import { LoadError } from '@/components/ui/LoadError';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import CampanhaForm from '@/components/vendas/prospeccao/CampanhaForm';
import LeadDialog from '@/components/vendas/prospeccao/LeadDialog';
import { useMapaOportunidades } from '@/hooks/useMapaOportunidades';
import { useOrganizationId } from '@/hooks/useOrganizationId';
import { CATEGORIAS, OUTROS, temRaio, temTerritorio } from '@/lib/mercado';
import { ETAPAS, NOTA_QUALIFICADO } from '@/lib/prospeccao';

const ABAS = ['mapa', 'precos', 'historico'];
const VAZIO = { categoria: 'todas', cidade: 'todas', etapa: 'todas', produto: 'todos', nota: '', fora: false };

export default function MapaOportunidades() {
  const org = useOrganizationId();
  // Trocar de cooperativa recomeça a tela: filtro e seleção de uma não valem para a outra
  return <Tela key={org ?? ''} org={org} />;
}

function Tela({ org }: { org: string | null }) {
  const { dados, isError, refetch } = useMapaOportunidades(org);
  const [params, setParams] = useSearchParams(), aba = ABAS.includes(params.get('aba') ?? '') ? params.get('aba')! : 'mapa';
  const [f, setF] = useState(VAZIO), [sel, setSel] = useState<string | null>(null), [detalhe, setDetalhe] = useState<string | null>(null), [produtoHist, setProdutoHist] = useState('');
  const [janela, setJanela] = useState<{ t: 'territorio' | 'buscar' | 'registrar' | 'pesquisar'; produto?: string; lead?: string } | null>(null), [rodando, setRodando] = useState(false);
  const recarregar = useCallback(() => refetch(), [refetch]), fechar = () => setJanela(null);

  const visiveis = useMemo(() => (dados?.players ?? []).filter((p) =>
    (f.fora || p.dentro !== false) && (f.categoria === 'todas' || p.categoria === f.categoria) && (f.cidade === 'todas' || p.cidade === f.cidade) && (f.etapa === 'todas' || p.etapa === f.etapa)
    && (f.produto === 'todos' || p.produtos.includes(f.produto)) && (!Number(f.nota) || (p.score ?? -1) >= Number(f.nota))), [dados, f]);
  const cidades = useMemo(() => [...new Set((dados?.players ?? []).filter((p) => f.fora || p.dentro !== false).map((p) => p.cidade).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'pt-BR')), [dados, f.fora]);
  const pendentes = useMemo(() => (dados?.players ?? []).filter((p) => !p.lead.triado_em).map((p) => p.id), [dados]);

  const perfil = dados?.perfil ?? null, noMapa = dados?.players.filter((p) => p.dentro !== false) ?? [], fora = (dados?.players.length ?? 0) - noMapa.length;
  const escolhido = visiveis.find((p) => p.id === sel), leadAberto = dados?.players.find((p) => p.id === detalhe)?.lead ?? null, semLocal = visiveis.filter((p) => p.lat == null).length, aprox = visiveis.some((p) => p.aproximado);
  const territorio = !temTerritorio(perfil) ? 'Defina o município de partida e o raio para ver só os compradores que você consegue atender.'
    : temRaio(perfil) ? `Até ${perfil!.raio_km} km de ${perfil!.base_municipio ?? 'sua base'}.` : perfil!.municipios?.length ? `${perfil!.municipios.length} municípios atendidos.` : `Atuação em ${perfil!.ufs!.join(', ')}. Defina o município de partida e o raio para medir distâncias.`;

  return (
    <div>
      <PageBand eyebrow="Inteligência de mercado" title="Mapa de Oportunidades" description={<>Quem compra perto da cooperativa, a que preço e em que época vender. {dados && territorio}</>}
        actions={dados && <><Button onClick={() => setJanela({ t: 'buscar' })}><Search />Buscar compradores</Button><Button variant="band" onClick={() => setJanela({ t: 'territorio' })}><Settings2 />{temRaio(perfil) ? 'Mudar território' : 'Definir território'}</Button></>} />
      {isError ? <LoadError what="o mapa de oportunidades" onRetry={recarregar} /> : !dados ? <p className="text-muted-foreground">Carregando...</p> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Compradores no território" value={noMapa.length} detail={fora ? `mais ${fora} fora dele` : undefined} />
            <KpiCard label={`Com nota ${NOTA_QUALIFICADO} ou mais`} value={noMapa.filter((p) => (p.score ?? 0) >= NOTA_QUALIFICADO).length} detail={pendentes.length ? `${pendentes.length} ainda sem análise da IA` : 'todos analisados pela IA'} />
            <KpiCard label="Produtos com preço levantado" value={new Set(dados.precos.filter((p) => p.dentro && dados.produtos.some((x) => x.id === p.product_id)).map((p) => p.product_id)).size} detail={`de ${dados.produtos.length} produtos ativos`} />
            <KpiCard label="Em contato ou negociação" value={noMapa.filter((p) => ['contato', 'negociacao'].includes(p.etapa)).length} detail={`${noMapa.filter((p) => p.etapa === 'convertido').length} ganhos`} />
          </div>

          <Tabs value={aba} onValueChange={(v) => setParams({ aba: v }, { replace: true })}>
            <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="mapa">Mapa e compradores</TabsTrigger><TabsTrigger value="precos">Preços</TabsTrigger><TabsTrigger value="historico">Melhores períodos</TabsTrigger></TabsList>

            <TabsContent value="mapa" className="mt-4 space-y-4">
              {!dados.players.length ? (
                <div className="space-y-3 rounded-[10px] border bg-card p-8 text-center"><MapPinned className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden /><p className="font-bold">Nenhum comprador ainda</p><p className="mx-auto max-w-[50ch] text-sm text-muted-foreground">Busque supermercados, hortifrutis e outros estabelecimentos da região. A IA dá uma nota para cada um conforme os seus produtos.</p><Button onClick={() => setJanela({ t: 'buscar' })}><Search />Buscar compradores</Button></div>
              ) : <>
                <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_7rem_auto]">
                  <Filtro id="f-cat" rotulo="Categoria" valor={f.categoria} todas={['todas', 'Todas']} opcoes={[...CATEGORIAS, OUTROS].map((c) => [c, c])} muda={(categoria) => setF({ ...f, categoria })} />
                  <Filtro id="f-cid" rotulo="Cidade" valor={f.cidade} todas={['todas', 'Todas']} opcoes={cidades.map((c) => [c, c])} muda={(cidade) => setF({ ...f, cidade })} />
                  <Filtro id="f-prod" rotulo="Produto em foco" valor={f.produto} todas={['todos', 'Todos']} opcoes={dados.produtos.map((p) => [p.name, p.name])} muda={(produto) => setF({ ...f, produto })} />
                  <Filtro id="f-eta" rotulo="Etapa do funil" valor={f.etapa} todas={['todas', 'Todas']} opcoes={ETAPAS.map((e) => [e.id, e.titulo])} muda={(etapa) => setF({ ...f, etapa })} />
                  <div><Label htmlFor="f-nota">Nota mínima</Label><Input id="f-nota" type="number" min={0} max={100} placeholder="0" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} /></div>
                  {fora > 0 && <label className="flex h-10 items-center gap-2 text-sm"><Checkbox checked={f.fora} onCheckedChange={(v) => setF({ ...f, fora: !!v })} />Mostrar fora do território</label>}
                </div>
                <div className={escolhido ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}>
                  <div className="space-y-2">
                    <MapaPlayers players={visiveis} perfil={perfil} sel={escolhido ? sel : null} onSel={setSel} />
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{FAIXAS.map((x) => <li key={x.texto} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: x.cor }} aria-hidden />{x.texto}</li>)}{aprox && <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-dashed border-muted-foreground" aria-hidden />Tracejado: posição aproximada (centro da cidade)</li>}{!!semLocal && <li>{semLocal} sem cidade, só na lista. Abra a ficha para informar</li>}</ul>
                  </div>
                  {escolhido && <FichaPlayer player={escolhido} produtos={dados.produtos} precos={dados.precos.filter((p) => p.lead_id === escolhido.id)} organizationId={org!} ufPadrao={dados.cidades[0]?.uf ?? ''} onFechar={() => setSel(null)} onDetalhe={() => setDetalhe(escolhido.id)} onPreco={() => setJanela({ t: 'registrar', lead: escolhido.id })} onMudou={recarregar} />}
                </div>
                <h2 className="text-lg font-bold">Compradores <span className="font-normal text-muted-foreground">({visiveis.length})</span></h2>
                {visiveis.length ? <ListaCompradores players={visiveis} sel={sel} onSel={setSel} />
                  : <p className="rounded-[10px] border bg-card p-6 text-center text-sm text-muted-foreground">Nenhum comprador com esses filtros. <Button variant="link" className="h-auto p-0" onClick={() => setF(VAZIO)}>Limpar filtros</Button></p>}
              </>}
            </TabsContent>
            <TabsContent value="precos" className="mt-4"><PrecosTab dados={dados} onRegistrar={(produto) => setJanela({ t: 'registrar', produto })} onPesquisar={(produto) => setJanela({ t: 'pesquisar', produto })} onMudou={recarregar} /></TabsContent>
            <TabsContent value="historico" className="mt-4"><HistoricoTab dados={dados} organizationId={org!} produto={produtoHist} onProduto={setProdutoHist} onMudou={recarregar} /></TabsContent>
          </Tabs>

          <LeadDialog lead={leadAberto} produtos={dados.produtos} organizationId={org} onClose={() => setDetalhe(null)} onChange={recarregar} />
          {janela?.t === 'territorio' && <TerritorioDialog perfil={perfil} organizationId={org!} onFechar={fechar} onSalvo={recarregar} />}
          {janela?.t === 'registrar' && <RegistrarPrecoDialog dados={dados} organizationId={org!} produtoInicial={janela.produto} leadInicial={janela.lead} onFechar={fechar} onSalvo={recarregar} />}
          {janela?.t === 'pesquisar' && <PesquisarPrecosDialog dados={dados} organizationId={org!} produtoInicial={janela.produto} onFechar={fechar} onSalvo={recarregar} />}
          <Dialog open={janela?.t === 'buscar'} onOpenChange={(o) => !o && !rodando && fechar()}>
            <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
              <DialogHeader><DialogTitle>Buscar compradores no território</DialogTitle><DialogDescription>Procura no Google Maps, uma cidade por vez, tira os repetidos e dá a nota de cada um. Os compradores também aparecem em Vendas, na aba Prospecção IA.</DialogDescription></DialogHeader>
              {janela?.t === 'buscar' && <CampanhaForm produtos={dados.produtos} pendentes={pendentes} onFim={recarregar} onRodando={setRodando} cidadeInicial={f.cidade !== 'todas' ? f.cidade : dados.cidades[0] && temRaio(perfil) ? dados.cidades[0].nome : ''} estadoInicial={dados.cidades[0]?.uf ?? ''}
                tiposIniciais={f.categoria !== 'todas' && f.categoria !== OUTROS ? [f.categoria] : ['Supermercados', 'Hortifrutis']} focoInicial={f.produto !== 'todos' ? [f.produto] : []} cidades={dados.cidades.slice(0, 300).map((c) => c.nome)} />}
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}

function Filtro({ id, rotulo, valor, todas, opcoes, muda }: { id: string; rotulo: string; valor: string; todas: [string, string]; opcoes: [string, string][]; muda: (v: string) => void }) {
  return <div className="min-w-0"><Label htmlFor={id}>{rotulo}</Label><Select value={valor} onValueChange={muda}><SelectTrigger id={id}><SelectValue /></SelectTrigger><SelectContent>{[todas, ...opcoes].map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>;
}
