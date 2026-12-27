import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { dataBrasilia, emParalelo, interessaAoRadar, lerPaginas, ordenarAnexos, pncpJson } from "./pncp.ts";

const fim = () => Date.now() + 5000;
async function comFetch(f: (url: string, n: number) => Response, fn: (urls: string[]) => Promise<void>) {
  const real = globalThis.fetch, urls: string[] = [];
  globalThis.fetch = ((u: string) => { urls.push(String(u)); try { return Promise.resolve(f(String(u), urls.length)); } catch (e) { return Promise.reject(e); } }) as typeof fetch;
  try { await fn(urls); } finally { globalThis.fetch = real; }
}
const pag = (u: string) => Number(new URL(u).searchParams.get("pagina"));

Deno.test("conexão derrubada: tenta de novo", () => comFetch((_, n) => { if (n < 3) throw new TypeError("reset"); return new Response('{"ok":1}'); }, async (urls) => {
  assertEquals(await pncpJson("https://x", fim(), 1), { ok: 1 }); assertEquals(urls.length, 3);
}));
Deno.test("pedido recusado: não insiste", () => comFetch(() => new Response("ruim", { status: 400 }), async (urls) => {
  await assertRejects(() => pncpJson("https://x", fim(), 1), Error, "400"); assertEquals(urls.length, 1);
}));
Deno.test("204 é lista vazia", () => comFetch(() => new Response(null, { status: 204 }), async () => {
  assertEquals(await lerPaginas("/contratacoes/proposta", { uf: "AL" }, fim(), 1), { registros: [], erros: [], completo: true });
}));
Deno.test("lê todas as páginas e uma falha não perde as outras", () => comFetch((u) => pag(u) === 3 ? new Response("", { status: 503 }) : new Response(JSON.stringify({ totalPaginas: 12, data: [pag(u)] })), async (urls) => {
  const r = await lerPaginas("/contratacoes/proposta", { uf: "AL", dataFinal: "20271227" }, fim(), 1);
  assertEquals(r.registros.length, 11); assertEquals(r.completo, false); assertEquals(r.erros.length, 1);
  assertEquals(new URL(urls[0]).search, "?uf=AL&dataFinal=20271227&pagina=1&tamanhoPagina=50");
}));
Deno.test("para no limite de tempo e diz quantos faltaram", async () => {
  assertEquals(await emParalelo([1, 2, 3], 2, Date.now() - 1, () => Promise.resolve()), 3);
});
Deno.test("prazo do PNCP é horário de Brasília", () => {
  assertEquals(new Date(dataBrasilia("2027-01-06T09:00:00")!).toISOString(), "2027-01-06T12:00:00.000Z");
  assertEquals(dataBrasilia("2027-01-06T12:00:00Z"), "2027-01-06T12:00:00Z"); assertEquals(dataBrasilia(null), null);
});
Deno.test("reconhece os textos reais dos editais", () => {
  const sim = ["AQUISIÇÃO DE GÊNEROS ALIMENTÍCIOS PARA A MERENDA ESCOLAR.", "Chamada Publica para contratação de Cooperativas de Agricultores familiares", "gêneros alimentícios da Agricultura Familiar", "atender o PNAE"];
  for (const o of sim) assertEquals(interessaAoRadar(o, []), true, o);
  const nao = ["Gêneros alimentícios para o hospital municipal", "Trator para apoio à agricultura familiar", "Material de limpeza", null];
  for (const o of nao) assertEquals(interessaAoRadar(o, ["gêneros alimentícios", "agricultura familiar"]), false, String(o));
  assertEquals(interessaAoRadar("Aquisição de mel e própolis", ["própolis"]), true);
});
Deno.test("lê o edital antes dos outros anexos", () => {
  const l = [{ titulo: "Aviso da Chamada Pública - DOU", tipo: "Outros Documentos" }, { titulo: "Projeto de Venda - Fulano", tipo: "Outros Documentos" }, { titulo: "documento (8).pdf", tipo: "Aviso de Contratação Direta" }, { titulo: "CHAMADA PUBLICA 003.2026", tipo: "Edital" }];
  assertEquals(ordenarAnexos(l).map((a) => a.tipo), ["Edital", "Aviso de Contratação Direta", "Outros Documentos", "Outros Documentos"]);
});
