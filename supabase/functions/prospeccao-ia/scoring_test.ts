import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { deduplicar, produtosValidos, limitarScore, prioridadePorNota, podeGastar } from "./scoring.ts";

Deno.test("mesmo telefone não entra duas vezes", () => {
  const r = deduplicar([{ nome: "Mercado A", telefone: "(63) 99999-1111" }], [{ nome: "Outro", telefone: "5563999991111" }]);
  assertEquals(r.length, 0);
});
Deno.test("mesmo nome+endereço não entra duas vezes", () => {
  const r = deduplicar([{ nome: "Padaria São José", endereco: "Rua 1" }, { nome: "padaria sao jose", endereco: "rua 1" }], []);
  assertEquals(r.length, 1);
});
Deno.test("estabelecimento diferente entra", () => {
  assertEquals(deduplicar([{ nome: "Hotel X", telefone: "63988887777" }], [{ nome: "Hotel Y", telefone: "63911112222" }]).length, 1);
});
Deno.test("IA só sugere produtos cadastrados", () => {
  assertEquals(produtosValidos(["alface", "Caviar", "MANDIOCA"], ["Alface", "Mandioca"]), ["Alface", "Mandioca"]);
});
Deno.test("nota fica entre 0 e 100", () => {
  assertEquals(limitarScore(150), 100);
  assertEquals(limitarScore(-3), 0);
  assertEquals(limitarScore("x"), 0);
});
Deno.test("prioridade pela nota", () => {
  assertEquals(prioridadePorNota(80), "alta");
  assertEquals(prioridadePorNota(60), "media");
  assertEquals(prioridadePorNota(59), "baixa");
});
Deno.test("limite de créditos da campanha", () => {
  assertEquals(podeGastar(18, 20), true);
  assertEquals(podeGastar(19, 20), false);
});

Deno.test("busca seguinte repetida não traz novos", () => {
  const busca1 = [{ nome: "Rest A", telefone: "63999990001", endereco: "Rua 1" }, { nome: "Rest B", telefone: "63999990002", endereco: "Rua 2" }];
  const busca2 = [{ nome: "Rest A", telefone: "63999990001", endereco: "Rua 1" }, { nome: "REST B", telefone: null, endereco: "rua 2" }];
  const n1 = deduplicar(busca1, []);
  if (n1.length !== 2) throw new Error("busca 1 deveria ter 2 novos");
  const n2 = deduplicar(busca2, n1);
  if (n2.length !== 0) throw new Error(`busca 2 deveria ter 0 novos, teve ${n2.length}`);
});
