import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { compararItem, compararChamada } from "./match.ts";

const produtos = [{ nome: "Abobrinha", sinonimos: ["abobrinha verde"], unidade: "kg", volume_mensal: { "3": 200, "4": 200 } }];

Deno.test("volume sugerido nunca excede o confirmado", () => {
  const r = compararItem({ descricao: "ABOBRINHA VERDE", quantidade: 650, unidade: "KG" }, produtos, [3, 4]);
  assertEquals(r.status, "parcial");
  assertEquals(r.volume_sugerido, 400);
});
Deno.test("unidade diferente exige revisão", () => {
  assertEquals(compararItem({ descricao: "abobrinha", quantidade: 10, unidade: "UN" }, produtos, [3]).status, "revisao_necessaria");
});
Deno.test("nome apenas parecido não é correspondência confirmada", () => {
  const r = compararItem({ descricao: "ABOBORA CABOTIA", quantidade: 10, unidade: "KG" }, produtos, [3]);
  assertEquals(r.status === "compativel" || r.status === "parcial", false);
});
Deno.test("UF não atendida zera aderência", () => {
  const c = compararChamada({ uf: "MG", itens: [{ descricao: "abobrinha", quantidade: 10, unidade: "kg" }] }, { ufs: ["GO"], municipios: [], certificacoes: [], documentos: [] }, produtos, [3]);
  assertEquals(c.aderencia, 0);
});

import { distanciaKm, dentroDoRaio, dominioOficial } from "./match.ts";
Deno.test("distância Goiânia–Anápolis ≈ 53 km", () => {
  const d = distanciaKm(-16.6864, -49.2643, -16.3281, -48.953);
  assertEquals(d > 48 && d < 58, true);
});
Deno.test("raio inclui só cidades dentro do limite", () => {
  const r = dentroDoRaio({ lat: -16.6864, lng: -49.2643 }, 60, [{ lat: -16.3281, lng: -48.953 }, { lat: -15.7801, lng: -47.9292 }]);
  assertEquals(r.length, 1);
});
Deno.test("só domínios oficiais são aceitos", () => {
  assertEquals(dominioOficial("https://www.palmas.to.gov.br/licitacoes"), true);
  assertEquals(dominioOficial("https://licitacoes-exemplo.com.br"), false);
});

import { dentroDoPerfil } from "./match.ts";
Deno.test("perfil: fora da UF é descartada", () => {
  assertEquals(dentroDoPerfil("GO", "Goiânia", { ufs: ["TO"], municipios: [] }), false);
});
Deno.test("perfil: sem municípios vale o estado inteiro", () => {
  assertEquals(dentroDoPerfil("TO", "Peixe", { ufs: ["TO"], municipios: [] }), true);
});
Deno.test("perfil: município fora da lista é descartado; acento/maiúsculas ignorados", () => {
  const p = { ufs: ["TO"], municipios: ["Porto Nacional", "Araguacema/TO"] };
  assertEquals(dentroDoPerfil("TO", "Peixe", p), false);
  assertEquals(dentroDoPerfil("TO", "PORTO  NACIONAL", p), true);
  assertEquals(dentroDoPerfil("TO", "Araguacema", p), true);
});
import { filtrarMesmoEstado, evidenciaValida } from "./match.ts";
Deno.test("busca inteligente fica no estado de origem", () => {
  const c = [{ nome: "Araguaína", uf: "TO" }, { nome: "Imperatriz", uf: "MA" }, { nome: "Xambioá", uf: "TO" }];
  assertEquals(filtrarMesmoEstado(c, "TO").map((x) => x.nome), ["Araguaína", "Xambioá"]);
  assertEquals(filtrarMesmoEstado(c, "TO", true).length, 3);
});
Deno.test("achado de portal sem prova no texto é descartado", () => {
  const pag = "Aviso: Chamada Pública nº 01/2026 para aquisição de gêneros alimentícios da agricultura familiar";
  assertEquals(evidenciaValida("Chamada Pública nº 01/2026 para aquisição", pag), true);
  assertEquals(evidenciaValida("Chamada Pública nº 99/2026 inventada", pag), false);
  assertEquals(evidenciaValida(undefined, pag), false);
});

import { ufPermitida } from "./match.ts";
Deno.test("ufPermitida: TO permitido com perfil TO", () => { if (!ufPermitida("TO", ["TO"])) throw new Error(); });
Deno.test("ufPermitida: MA bloqueado com perfil TO", () => { if (ufPermitida("MA", ["TO"])) throw new Error(); });
Deno.test("ufPermitida: perfil sem UFs aceita tudo", () => { if (!ufPermitida("MA", [])) throw new Error(); });
Deno.test("ufPermitida: UF nula bloqueada com perfil TO", () => { if (ufPermitida(null, ["TO"])) throw new Error(); });

import { parseLicitacaoPortal, objetoPnae } from "./match.ts";
const ANANAS_649 = `<a>Voltar às Licitações</a><span>Chamamento Público</span><span>Encerrada</span><h1>PL 008/2023 </h1><p>— Processo Nº 98/2023</p><p>SECRETARIA MUNICIPAL DE EDUCAÇÃO E CULTURA</p><p>43 anexos</p><p>Publicação: 13/01/2023</p><dt>Valor Estimado</dt><dd>R$ 105.485,00</dd><dt>Modalidade</dt><dd>Chamamento Público</dd><dt>Objeto Proposto</dt><dd>CONTRATAÇÃO A AQUISIÇÃO DE GÉNEROS ALIMENTÍCIOS DA AGRICULTURA FAMILIAR PARA ALIMENTAÇÃO ESCOLAR, VERBA FNDE/PNAE, TODOS DE ACORDO COM A CHAMADA PÚBLICA Nº 001/2023, O QUAL FICA</dd><a href="https://www.ananas.to.gov.br/download/licitacaoanexo/docs/f2c6" class="x"><span>aviso-de-chamada-publica-001-2023.pdf</span></a>`;
Deno.test("parseLicitacaoPortal: Ananás 649", () => {
  const p = parseLicitacaoPortal(ANANAS_649)!;
  if (p.numero !== "001/2023") throw new Error(`numero ${p.numero}`);
  if (p.valor_estimado !== 105485) throw new Error(`valor ${p.valor_estimado}`);
  if (p.publicacao !== "2023-01-13") throw new Error(`pub ${p.publicacao}`);
  if (p.status !== "Encerrada") throw new Error(`status ${p.status}`);
  if (p.modalidade !== "Chamamento Público") throw new Error(`mod ${p.modalidade}`);
  if (p.orgao !== "SECRETARIA MUNICIPAL DE EDUCAÇÃO E CULTURA") throw new Error(`orgao ${p.orgao}`);
  if (!p.aviso_url?.endsWith("/f2c6")) throw new Error(`aviso ${p.aviso_url}`);
  if (!objetoPnae(p.objeto)) throw new Error("deveria ser PNAE");
});
Deno.test("objetoPnae: serviço comum não é PNAE", () => { if (objetoPnae("CONTRATAÇÃO DE EMPRESA ESPECIALIZADA PARA PRESTAÇÃO DE SERVIÇOS")) throw new Error(); });
Deno.test("parseLicitacaoPortal: página sem Objeto Proposto retorna null", () => { if (parseLicitacaoPortal("<p>Início</p>") !== null) throw new Error(); });

import { mesmoDominioOficial } from "./match.ts";
Deno.test("mesmoDominioOficial: subdomínio de transparência", () => { if (!mesmoDominioOficial("https://transparencia.araguaina.to.gov.br/x", "https://araguaina.to.gov.br/")) throw new Error(); });
Deno.test("mesmoDominioOficial: domínio terceirizado não conta", () => { if (mesmoDominioOficial("https://araguaina.prodataweb.inf.br/sig", "https://araguaina.to.gov.br/")) throw new Error(); });
Deno.test("mesmoDominioOficial: outra prefeitura não conta", () => { if (mesmoDominioOficial("https://www.ananas.to.gov.br/", "https://araguaina.to.gov.br/")) throw new Error(); });

import { variacoesDominio } from "./match.ts";
Deno.test("variacoesDominio: Sítio Novo do Tocantins", () => {
  const v = variacoesDominio("Sítio Novo do Tocantins", "TO");
  for (const e of ["https://www.sitionovodotocantins.to.gov.br/", "https://sitionovodotocantins.to.gov.br/", "https://sitionovo.to.gov.br/"]) if (!v.includes(e)) throw new Error(`falta ${e}`);
});

import { caminhosComuns, saudeFonte } from "./match.ts";
Deno.test("caminhosComuns gera /licitacao no mesmo site", () => {
  const c = caminhosComuns("https://www.x.to.gov.br/");
  assertEquals(c[0], "https://www.x.to.gov.br/licitacao");
});
Deno.test("saudeFonte classifica status", () => {
  assertEquals(saudeFonte("funcionando — 1 chamada(s)"), "ok");
  assertEquals(saudeFonte("endereço corrigido automaticamente — sem chamadas encontradas"), "sem_chamadas");
  assertEquals(saudeFonte("bloqueado/erro: HTTP 404"), "erro");
  assertEquals(saudeFonte("precisa de página de licitações"), "erro");
  assertEquals(saudeFonte(null), "nao_testada");
});

import { compararItem as ci2 } from "./match.ts";
Deno.test("produto cadastrado sem volume vira sem_volume, não incompatível", () => {
  const r = ci2({ descricao: "ACEROLA, polpa congelada", quantidade: 100, unidade: "kg" }, [{ nome: "Acerola", sinonimos: [], unidade: "kg", volume_mensal: {} }], [3]);
  assertEquals(r.status, "sem_volume"); assertEquals(r.volume_sugerido, 0);
});
Deno.test("produto inexistente continua incompatível", () => {
  const r = ci2({ descricao: "Café torrado", quantidade: 10, unidade: "kg" }, [{ nome: "Acerola", sinonimos: [], unidade: "kg", volume_mensal: {} }], [3]);
  assertEquals(r.status, "incompativel");
});

import { distribuirProjetoVenda } from "./match.ts";
Deno.test("projeto de venda não passa do volume do membro", () => {
  const r = distribuirProjetoVenda([{ produto: "Abacaxi", descricao: "Abacaxi", unidade: "kg", quantidade: 100, preco: 5 }],
    [{ member_id: "a", nome: "A", cpf: "1", dap: "D1", produto: "abacaxi", volume: 60 }, { member_id: "b", nome: "B", cpf: "2", dap: "D2", produto: "Abacaxi", volume: 30 }]);
  assertEquals(r.alocacoes.map((a) => a.quantidade), [60, 30]);
  assertEquals(r.faltando[0].quantidade, 10);
});
Deno.test("projeto de venda respeita limite de R$ 40.000 por DAP", () => {
  const r = distribuirProjetoVenda([{ produto: "Mel", descricao: "Mel", unidade: "kg", quantidade: 1000, preco: 50 }],
    [{ member_id: "a", nome: "A", cpf: "1", dap: "D1", produto: "Mel", volume: 5000 }]);
  assertEquals(r.alocacoes[0].total, 40000);
});
Deno.test("projeto de venda ignora membro sem CPF ou CAF", () => {
  const r = distribuirProjetoVenda([{ produto: "Mel", descricao: "Mel", unidade: "kg", quantidade: 10, preco: 1 }],
    [{ member_id: "a", nome: "Sem DAP", cpf: "1", dap: null, produto: "Mel", volume: 50 }]);
  assertEquals(r.alocacoes.length, 0);
  assertEquals(r.semDados, ["Sem DAP"]);
});
