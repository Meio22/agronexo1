import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseCodeagro } from "./match.ts";

const raw = [
  { id: 1, title: "Chavantes - Prefeitura Municipal de Chavantes", orgao: "Prefeitura Municipal de Chavantes", nomePrograma: "PNAE", arquivo: "uploads/compraspublicas/a.pdf", arquivoResumo: "uploads/compraspublicas/a_resumo.pdf", abertura: "2026-11-09T03:00:00", fechamento: "2026-12-02T03:00:00", ativo: true },
  { id: 2, title: "Iaras - Penitenciária", orgao: "Penitenciária", nomePrograma: "PPAIS", arquivo: "uploads/b.pdf", abertura: "2026-11-16T03:00:00", fechamento: "2026-12-01T03:00:00", ativo: true },
  { id: 3, title: "Potim - Prefeitura", nomePrograma: "PNAE", arquivo: "uploads/c.pdf", fechamento: "2026-11-20T03:00:00", ativo: true },
  { id: 4, title: "Inativa - X", nomePrograma: "PNAE", arquivo: "uploads/d.pdf", ativo: false },
  { id: 5, title: "Sem arquivo - X", nomePrograma: "PNAE", ativo: true },
];

Deno.test("CODEAGRO: só PNAE por padrão, ignora inativas e sem edital", () => {
  assertEquals(parseCodeagro(raw, false, "2026-12-01").map((c) => c.chave), ["codeagro:1", "codeagro:3"]);
});
Deno.test("CODEAGRO: incluir PPAIS/PAA traz os outros programas", () => {
  assertEquals(parseCodeagro(raw, true, "2026-12-01").map((c) => c.programa), ["PNAE", "PPAIS", "PNAE"]);
});
Deno.test("CODEAGRO: município, datas, links absolutos e encerrada", () => {
  const [a, , c] = parseCodeagro(raw, true, "2026-12-01");
  assertEquals(a.municipio, "Chavantes");
  assertEquals(a.fechamento, "2026-12-02");
  assertEquals(a.url, "https://codeagro.agricultura.sp.gov.br/uploads/compraspublicas/a.pdf");
  assertEquals(a.resumo_url, "https://codeagro.agricultura.sp.gov.br/uploads/compraspublicas/a_resumo.pdf");
  assertEquals(a.encerrada, false);
  assertEquals(c.encerrada, true);
});
Deno.test("CODEAGRO: resposta inválida vira lista vazia", () => {
  assertEquals(parseCodeagro({ erro: 1 }), []);
});
