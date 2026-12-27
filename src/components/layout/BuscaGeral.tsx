import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { buscar, type Achado } from '@/lib/busca';
import { fetchAll } from '@/lib/fetchAll';
import { canalDe } from '@/lib/vendas';
import { formatProductLabel } from '@/utils/productKey';

interface Props { organizationId: string | undefined; paginas: { label: string; path: string }[]; canAccess: (p: string) => boolean }

async function carregar(org: string, pode: (p: string) => boolean): Promise<{ itens: Achado[]; faltou: boolean }> {
  type L = Record<string, string | null>;
  const ler = (pagina: string, f: () => Promise<Achado[]>) => (pode(pagina) ? f() : Promise.resolve([]));
  const r = await Promise.allSettled([
    ler('/members', async () => (await fetchAll<L>((a, b) => supabase.from('members').select('id, name, registration_number, cpf').eq('organization_id', org).order('id').range(a, b)))
      .map((m) => ({ id: m.id!, grupo: 'Cooperados', titulo: m.name ?? '', detalhe: m.registration_number ? `matrícula ${m.registration_number}` : undefined, extra: m.cpf ?? '', para: `/members?busca=${encodeURIComponent(m.name ?? '')}` }))),
    ler('/members', async () => (await fetchAll<L>((a, b) => supabase.from('products').select('id, name, unit').eq('organization_id', org).eq('is_active', true).order('id').range(a, b)))
      .map((p) => ({ id: p.id!, grupo: 'Produtos', titulo: formatProductLabel(p.name, p.unit), detalhe: 'ver quem produz', para: `/members?produto=${encodeURIComponent(p.name ?? '')}` }))),
    ler('/contracts', async () => (await fetchAll<L>((a, b) => supabase.from('contracts').select('id, name, numero, canal, type').eq('organization_id', org).order('id').range(a, b)))
      .map((c) => ({ id: c.id!, grupo: 'Contratos', titulo: c.name ?? '', detalhe: [canalDe(c as { canal: string | null; type: string }), c.numero].filter(Boolean).join(' · '), para: `/contracts/${c.id}` }))),
    ler('/vendas', async () => (await fetchAll<L>((a, b) => supabase.from('nfe_destinatarios').select('id, nome, documento, municipio').eq('organization_id', org).order('id').range(a, b)))
      .map((c) => ({ id: c.id!, grupo: 'Clientes', titulo: c.nome ?? '', detalhe: c.municipio ?? undefined, extra: c.documento ?? '', para: `/vendas?aba=clientes&busca=${encodeURIComponent(c.nome ?? '')}` }))),
    ler('/compras-coletivas', async () => (await fetchAll<L>((a, b) => supabase.from('purchase_campaigns').select('id, name').eq('organization_id', org).order('id').range(a, b)))
      .map((c) => ({ id: c.id!, grupo: 'Compras coletivas', titulo: c.name ?? '', para: `/compras-coletivas?compra=${c.id}` }))),
    ler('/documentos-cooperativa', async () => (await fetchAll<L>((a, b) => supabase.from('cooperative_documents').select('id, name').eq('organization_id', org).order('id').range(a, b)))
      .map((d) => ({ id: d.id!, grupo: 'Documentos', titulo: d.name ?? '', para: '/documentos-cooperativa' }))),
  ]);
  return { itens: r.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])), faltou: r.some((x) => x.status === 'rejected') };
}

export function BuscaGeral({ organizationId, paginas, canAccess }: Props) {
  const navigate = useNavigate();
  const [aberta, setAberta] = useState(false);
  const [q, setQ] = useState('');
  const acesso = ['/members', '/contracts', '/vendas', '/compras-coletivas', '/documentos-cooperativa'].filter(canAccess).join();
  const { data, isError, isLoading } = useQuery({ queryKey: ['busca-geral', organizationId, acesso], enabled: aberta && !!organizationId, staleTime: 60_000, queryFn: () => carregar(organizationId!, canAccess) });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setQ(''); setAberta((a) => !a); } };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const grupos = useMemo(() => buscar([...paginas.map((p) => ({ id: p.path, grupo: 'Páginas', titulo: p.label, para: p.path })), ...(data?.itens ?? [])], q), [paginas, data, q]);
  const curta = q.trim().length < 2;
  return <>
    <button type="button" aria-label="Buscar" onClick={() => { setQ(''); setAberta(true); }} className="flex h-9 shrink-0 items-center gap-2 rounded-md px-2 text-sm text-band-muted hover:bg-band-2 hover:text-band-foreground xl:w-64 xl:border xl:border-band-muted/40 xl:px-3">
      <Search className="h-4 w-4" /><span className="hidden xl:inline">Buscar</span><kbd className="ml-auto hidden text-xs xl:inline">Ctrl K</kbd>
    </button>
    <Dialog open={aberta} onOpenChange={setAberta}>
      <DialogContent className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Buscar no sistema</DialogTitle>
        <DialogDescription className="sr-only">Procure cooperados, produtos, contratos, clientes, compras, documentos e páginas.</DialogDescription>
        <Command shouldFilter={false}>
          <CommandInput value={q} onValueChange={setQ} placeholder="Nome, produto, contrato, CPF ou CNPJ" className="pr-8" />
          <CommandList className="max-h-[60vh]">
            {!grupos.length && <p role="status" className="p-4 text-sm text-muted-foreground">{curta ? 'Digite ao menos 2 letras.' : isLoading ? 'Buscando...' : 'Nada encontrado nas páginas que você acessa.'}</p>}
            {(isError || data?.faltou) && <p role="alert" className="px-4 py-2 text-sm text-destructive">Parte dos dados não carregou. Feche e tente de novo.</p>}
            {grupos.map((g) => <CommandGroup key={g.grupo} heading={g.grupo}>{g.itens.map((x) => (
              <CommandItem key={x.id} value={`${g.grupo}-${x.id}`} className="py-2.5" onSelect={() => { setAberta(false); navigate(x.para); }}><span className="min-w-0 flex-1 truncate">{x.titulo}</span>{x.detalhe && <span className="ml-3 text-xs opacity-80">{x.detalhe}</span>}</CommandItem>
            ))}</CommandGroup>)}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  </>;
}
