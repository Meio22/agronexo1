// Busca no Google Maps pelo Linkfy: POST /api/search/location, 2 créditos por requisição. Sem dependências.
export const LINKFY_LOCAIS = "https://api.linkfy.io/api/search/location";
export const CREDITOS_POR_BUSCA = 2;
export const RESULTADOS_POR_BUSCA = 20;

export interface BuscaLocais { query: string; page: number; location?: string | null; latitude?: number | null; longitude?: number | null; zoom?: number }

/** Corpo do pedido. A API aceita o nome do lugar ou as coordenadas, nunca os dois. */
export function corpoBusca(b: BuscaLocais): Record<string, unknown> {
  const comum = { query: b.query.trim(), results: RESULTADOS_POR_BUSCA, page: b.page, country: "br", language: "pt-br" };
  if (b.latitude != null && b.longitude != null) return { ...comum, latitude: b.latitude, longitude: b.longitude, zoom: Math.min(20, Math.max(1, b.zoom ?? 14)) };
  return b.location ? { ...comum, location: b.location } : comum;
}

/** "Centro, Araguaína, TO, Brazil", como no exemplo da documentação. */
export const nomeDoLugar = (...partes: (string | null | undefined)[]): string => [...partes.map((p) => p?.trim()).filter(Boolean), "Brazil"].join(", ");

/** Lista de locais da resposta. Null = formato desconhecido, que não pode passar por "nenhum resultado". */
// deno-lint-ignore no-explicit-any
export function lerLocais(d: any): any[] | null {
  return [d?.places, d?.results, d?.data?.places, d?.data?.results, d?.data, d].find(Array.isArray) ?? null;
}

export function erroLinkfy(status: number): string {
  if (status === 401 || status === 403) return "O Linkfy recusou o token de acesso. Confira o secret LINKFY_API_TOKEN no Supabase.";
  if (status === 402) return "Os créditos da conta do Linkfy acabaram. Recarregue no painel do Linkfy.";
  if (status === 429) return "Muitas buscas no Linkfy em pouco tempo. Aguarde um minuto e tente de novo.";
  if (status === 404) return "O Linkfy não encontrou o endereço da busca. A API pode ter mudado de novo.";
  return `O Linkfy respondeu com erro (${status}). Tente de novo em instantes.`;
}

// Busca na web (Google): POST /api/search/web, 1 crédito por requisição.
export const LINKFY_WEB = "https://api.linkfy.io/api/search/web";
export interface ResultadoWeb { titulo: string; texto: string; url: string; data: string | null }
/** Resultados da busca na web. Null = formato desconhecido. */
// deno-lint-ignore no-explicit-any
export function lerWeb(d: any): ResultadoWeb[] | null {
  // deno-lint-ignore no-explicit-any
  const l: any[] | undefined = [d?.organic, d?.results, d?.data?.organic, d?.data?.results, d?.data, d].find(Array.isArray);
  return l?.map((i) => ({ titulo: String(i?.title ?? ""), texto: String(i?.snippet ?? i?.description ?? ""), url: String(i?.link ?? i?.url ?? ""), data: i?.date ? String(i.date) : null })) ?? null;
}
