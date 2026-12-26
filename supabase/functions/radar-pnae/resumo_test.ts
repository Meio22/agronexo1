import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseResumoCodeagro } from "./match.ts";
const txt = "PREFEITURA MUNICIPAL DE SANTO ANTÔNIO DO JARDIM Chamada: 084/2026 Processo Nº: 132/2026 Data de Certame: 02/12/2026, a partir das 09:00h ITENS DA CHAMADA Produto Quantidade Preço Unidade Abobrinha brasileira 200 R$ 10,28 Kg Alface americana, crespa ou lisa 480 R$ 6,30 unidade Produto Quantidade Preço Unidade Batata inglesa ou monalisa 2.720 R$ 9,60 Kg Cheiro verde 320 R$ 13,72 unidade (Maço)";
Deno.test("resumo CODEAGRO: itens, número e valor estimado", () => {
  const r = parseResumoCodeagro(txt);
  assertEquals(r.numero, "084/2026");
  assertEquals(r.processo, "132/2026");
  assertEquals(r.certame, "2026-12-02");
  assertEquals(r.itens.map((i) => i.descricao), ["Abobrinha brasileira", "Alface americana, crespa ou lisa", "Batata inglesa ou monalisa", "Cheiro verde"]);
  assertEquals(r.itens[2].quantidade, 2720);
  assertEquals(r.itens[3].unidade, "unidade (Maço)");
  assertEquals(r.valor_estimado, 200 * 10.28 + 480 * 6.3 + 2720 * 9.6 + 320 * 13.72);
});
Deno.test("resumo sem tabela: sem valor", () => assertEquals(parseResumoCodeagro("texto qualquer").valor_estimado, null));
