// API de consulta do PNCP. Contrato: https://pncp.gov.br/api/consulta/swagger-ui/index.html
import { norm } from "./match.ts";

export const PNCP = "https://pncp.gov.br/api/consulta/v1";
export const PNCP_API = "https://pncp.gov.br/api/pncp/v1";
/** Máximo aceito pela API em /contratacoes. */
const POR_PAGINA = 50;

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const erroHttp = (msg: string, status: number) => Object.assign(new Error(msg), { status });

/** O PNCP derruba conexões com frequência: tenta de novo antes de desistir, sem passar do limite `fim` (ms). */
export async function pncpJson(url: string, fim: number, espera = 1000): Promise<any> {
  let ultimo = "tempo esgotado";
  for (let i = 0; i < 4 && Date.now() < fim; i++) {
    if (i) await pausa(espera * 2 ** (i - 1));
    const limite = Math.min(20_000, fim - Date.now());
    if (limite <= 0) break;
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(limite) });
      if (r.status === 204) return null;
      const t = await r.text();
      if (r.ok) return t ? JSON.parse(t) : null;
      ultimo = `erro ${r.status}`;
      if (r.status !== 429 && r.status < 500) throw erroHttp(`PNCP recusou a consulta (${r.status}): ${t.slice(0, 200)}`, r.status);
    } catch (e) {
      if ((e as any).status) throw e;
      ultimo = (e as Error).name === "TimeoutError" ? "demorou demais" : "conexão interrompida";
    }
  }
  throw new Error(`PNCP não respondeu (${ultimo})`);
}

/** Executa em paralelo limitado, para não sobrecarregar o PNCP. Para de iniciar itens depois de `fim`; devolve quantos ficaram. */
export async function emParalelo<T>(itens: T[], n: number, fim: number, fn: (x: T) => Promise<void>): Promise<number> {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length && Date.now() < fim) await fn(itens[i++]); }));
  return itens.length - i;
}

/** Lê todas as páginas de uma consulta. Uma página com falha não impede as outras; `completo` diz se veio tudo. */
export async function lerPaginas(caminho: string, params: Record<string, string | number>, fim: number, espera = 1000) {
  const url = (pagina: number) => `${PNCP}${caminho}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), pagina: String(pagina), tamanhoPagina: String(POR_PAGINA) })}`;
  const registros: any[] = [], erros: string[] = [];
  let paginas = 1;
  const ler = async (p: number) => {
    try { const d = await pncpJson(url(p), fim, espera); registros.push(...(d?.data ?? [])); if (p === 1) paginas = d?.totalPaginas ?? 1; }
    catch (e) { erros.push((e as Error).message); }
  };
  await ler(1);
  const faltaram = await emParalelo(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => i + 2), 3, fim, ler);
  return { registros, erros, completo: !erros.length && !faltaram };
}

/** O PNCP envia horário de Brasília sem dizer o fuso; sem isto o prazo aparece 3 horas antes. */
export const dataBrasilia = (d: string | null | undefined) => (!d ? null : /(Z|[+-]\d\d:?\d\d)$/.test(d) ? d : `${d.length === 10 ? `${d}T00:00:00` : d}-03:00`);

const TERMOS_PADRAO = ["agricultura familiar", "pnae", "alimentacao escolar", "generos alimenticios"];
/** Compra de alimento para escola ou da agricultura familiar, ou que cite um termo que a cooperativa acrescentou no perfil. */
export function interessaAoRadar(objeto: string | null | undefined, termos: string[] | null | undefined) {
  const o = norm(objeto ?? "");
  if (/\bpnae\b|aliment\w* escolar|merenda/.test(o)) return true;
  if (/(agricult\w*|empreendedor\w*|produtor\w*) (rura\w* )?familiar/.test(o) && /aliment|hortifr|hortali|frut|verdura|legume|polpa|leite|chamada publica|chamamento/.test(o)) return true;
  return (termos ?? []).map(norm).some((t) => t.length > 2 && !TERMOS_PADRAO.includes(t) && o.includes(t));
}
