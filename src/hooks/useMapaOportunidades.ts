import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { categoriaPlayer, diasAntes, distanciaKm, espalhar, noTerritorio, ranquear, temRaio, type Perfil, type Preco, type PrecoMensal } from '@/lib/mercado';
import { etapaDo, type Lead } from '@/lib/prospeccao';
import { normalizar } from '../../supabase/functions/prospeccao-ia/scoring';
import { todaySaoPaulo } from '@/lib/contractInForce';

// As tabelas novas ainda não estão nos tipos gerados do Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = supabase as any;

export interface Produto { id: string; name: string; unit: string; price_per_unit: number }
export interface Municipio { codigo_ibge: string; nome: string; uf: string; lat: number; lng: number }
export interface PrecoMercado extends Preco {
  id: string; preco: number; quantidade: number; unidade: string; cidade: string | null; uf: string | null; fonte_url: string | null; trecho: string | null;
  data_coleta: string; origem: 'manual' | 'ia';
}
export type PerfilRadar = Perfil & { id: string; base_codigo_ibge: string | null };
export interface Player {
  lead: Lead; id: string; nome: string; categoria: string; cidade: string | null; uf: string | null; score: number | null; etapa: string; potencial_mensal: number | null;
  lat: number | null; lng: number | null; aproximado: boolean; distancia: number | null; dentro: boolean | null; produtos: string[];
}

async function carregar(org: string) {
  const [leads, produtos, precos, mensais, perfil] = await Promise.all([
    fetchAll<Lead>((a, b) => supabase.from('crm_leads').select('*').eq('organization_id', org).order('id').range(a, b)),
    fetchAll<Produto>((a, b) => supabase.from('products').select('id,name,unit,price_per_unit').eq('organization_id', org).eq('is_active', true).order('name').order('id').range(a, b)),
    // 3 anos bastam para o ano atual e os dois anteriores
    fetchAll<PrecoMercado>((a, b) => db.from('mercado_precos').select('*').eq('organization_id', org).gte('data_referencia', diasAntes(todaySaoPaulo(), 1100)).order('data_referencia', { ascending: false }).order('id').range(a, b)),
    fetchAll<PrecoMensal>((a, b) => db.from('produtos_preco_mensal').select('product_id,mes,preco,unidade,origem').eq('organization_id', org).order('mes').order('product_id').range(a, b)),
    supabase.from('radar_perfil').select('id,base_lat,base_lng,raio_km,ufs,municipios,base_municipio,base_codigo_ibge').eq('organization_id', org).maybeSingle(),
  ]);
  if (perfil.error) throw perfil.error;
  const ufs = [...new Set([...leads.map((l) => l.estado), ...precos.map((p) => p.uf), ...((perfil.data?.ufs as string[]) ?? [])].map((u) => String(u ?? '').trim().toUpperCase()).filter((u) => /^[A-Z]{2}$/.test(u)))];
  const municipios = ufs.length ? await fetchAll<Municipio>((a, b) => supabase.from('radar_municipios').select('codigo_ibge,nome,uf,lat,lng').in('uf', ufs).order('codigo_ibge').range(a, b)) : [];
  return { leads, produtos, precos, mensais, perfil: (perfil.data ?? null) as PerfilRadar | null, municipios };
}

export function useMapaOportunidades(org: string | null) {
  const q = useQuery({ queryKey: ['mapa-oportunidades', org], enabled: !!org, queryFn: () => carregar(org!) });
  const d = q.data;
  const derivado = useMemo(() => {
    if (!d) return null;
    const porCidade = new Map(d.municipios.map((m) => [`${normalizar(m.nome)}|${m.uf}`, m]));
    const centro = (cidade?: string | null, uf?: string | null) => {
      if (!cidade) return null;
      const nome = normalizar(cidade.split(/[/,-]/)[0]), sigla = String(uf ?? '').trim().toUpperCase();
      if (sigla) return porCidade.get(`${nome}|${sigla}`) ?? null;
      const iguais = d.municipios.filter((m) => normalizar(m.nome) === nome);
      return iguais.length === 1 ? iguais[0] : null; // nome repetido em outro estado não é adivinhado
    };
    const base = temRaio(d.perfil) ? { lat: d.perfil!.base_lat!, lng: d.perfil!.base_lng! } : null;
    const cadastrados = new Set(d.produtos.map((p) => p.name)), usados = new Map<string, number>();
    const players: Player[] = ranquear(d.leads.map((l): Player => {
      const mun = centro(l.cidade, l.estado), exato = l.latitude != null && l.longitude != null;
      let lat: number | null = exato ? l.latitude : null, lng: number | null = exato ? l.longitude : null;
      if (!exato && mun) {
        const i = usados.get(mun.codigo_ibge) ?? 0; usados.set(mun.codigo_ibge, i + 1);
        ({ lat, lng } = espalhar(mun, i));
      }
      const uf = l.estado?.trim().toUpperCase() || mun?.uf || null;
      return {
        lead: l, id: l.id, nome: l.nome, categoria: categoriaPlayer(l.categoria, l.nome), cidade: l.cidade || null, uf, score: l.score ?? null, etapa: etapaDo(l),
        potencial_mensal: l.potencial_mensal == null ? null : Number(l.potencial_mensal), lat, lng, aproximado: !exato && lat != null,
        distancia: base && lat != null ? distanciaKm(base, { lat, lng: lng! }) : null,
        // Sem coordenada própria vale o centro da cidade, não o ponto deslocado
        dentro: noTerritorio({ lat: exato ? lat : mun?.lat, lng: exato ? lng : mun?.lng, cidade: l.cidade, uf }, d.perfil),
        produtos: ((l.produtos_sugeridos ?? []) as string[]).filter((p) => cadastrados.has(p)),
      };
    }));
    const porLead = new Map(players.map((p) => [p.id, p]));
    // Referência externa vale para qualquer território; loja e atacado, só dentro dele.
    const precos = d.precos.map((p) => {
      const lead = p.lead_id ? porLead.get(p.lead_id) : undefined, mun = centro(p.cidade, p.uf);
      return { ...p, categoria: lead?.categoria ?? categoriaPlayer(p.categoria, p.estabelecimento), dentro: p.tipo === 'referencia' || (lead ? lead.dentro : noTerritorio({ lat: mun?.lat, lng: mun?.lng, cidade: p.cidade, uf: p.uf }, d.perfil)) === true };
    });
    const cidades = d.municipios
      .map((m) => ({ ...m, km: base ? distanciaKm(base, m) : null, dentro: noTerritorio({ lat: m.lat, lng: m.lng, cidade: m.nome, uf: m.uf }, d.perfil) }))
      .filter((m) => m.dentro).sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { ...d, players, precos, cidades, centro };
  }, [d]);
  return { ...q, dados: derivado };
}
export type DadosMapa = NonNullable<ReturnType<typeof useMapaOportunidades>['dados']>;
export type PrecoNoMapa = DadosMapa['precos'][number];

export const real = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dia = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
export const porcento = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`;
