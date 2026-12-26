# Radar PNAE: ler portais de licitação no formato "/licitacao/número" (Ananás e outros)

## O que encontrei
- A página https://www.ananas.to.gov.br/licitacao/649 abre normalmente, sem bloqueio. Ela é a **Chamada Pública 001/2023** (PL 008/2023, Secretaria de Educação), com o valor estimado (R$ 105.485,00), a data de publicação (13/01/2023), o status "Encerrada", o objeto ("gêneros alimentícios da agricultura familiar para alimentação escolar… PNAE") e 43 anexos, incluindo "aviso-de-chamada-publica-001-2023.pdf".
- O Radar não encontra essa chamada porque lê só a página inicial e até 3 links. A página inicial de Ananás mostra apenas as últimas licitações (números 764 a 785), e o endereço da lista ("/licitacoes") dá erro 404. Portanto a 649 nunca é lida.
- Esse mesmo tipo de portal é usado por outras prefeituras do Tocantins. Araguatins, por exemplo, também tem o formato "/licitacao/número".

## O que muda
- **Leitor próprio para esse formato de portal.** Quando o site de uma fonte tem links "/licitacao/número", o Radar:
  1. pega o número mais recente que aparece na página inicial;
  2. percorre para trás as últimas ~150 licitações (leitura direta, sem IA e sem gastar créditos da Linkfy);
  3. em cada uma, lê os campos: modalidade, número/processo, secretaria, data de publicação, valor estimado, situação, objeto e o link do aviso/edital em PDF;
  4. guarda como oportunidade só as que falam de alimentação escolar, agricultura familiar, PNAE ou gêneros alimentícios.
- As oportunidades encontradas aparecem com o município da fonte, o valor estimado, a data e o link "Publicação original" apontando para a página da licitação. Ficam como "pista" até a leitura com IA.
- **Chamadas encerradas também ficam salvas** (como a de 2023), marcadas como "Encerrada". Servem de histórico de preços e de volumes de cada prefeitura. Por padrão, o leitor só guarda chamadas dos últimos 3 anos.
- Nas próximas leituras, o Radar continua de onde parou: só lê os números novos.
- **Colar um link avulso**: em Fontes monitoradas, um campo "Importar link de licitação" lê na hora uma página como a /licitacao/649 e cria a oportunidade.

## Detalhes técnicos
- `match.ts`: funções puras `parseLicitacaoPortal(texto)` (rótulos "Modalidade", "Objeto Proposto", "Valor Estimado", "Publicação:", "Processo Nº", status) e `objetoPnae(objeto)`, com testes baseados no texto real da página 649.
- `radar-pnae`: em `processarFonte`, detectar `/licitacao/\d+` no HTML. Varrer de `max` até `max-150` (ou até `radar_fontes.ultimo_id_lido`) em lotes de 6, com tempo limite. Upsert com chave `portal:<municipio>:<numero>` e `origem: "portal"`, `prazo_final` nulo, `status` conforme a situação, `raw` com valor e link do PDF do aviso.
- Nova ação `importar_link` (URL oficial validada), que usa o mesmo parser e cai para a IA quando o formato não bate.
- Migration: coluna `ultimo_id_lido integer` em `radar_fontes`.
- Frontend: campo "Importar link de licitação" na aba Fontes. Testar com a 649 (deve gerar "Chamada Pública 001/2023 — Ananás/TO — R$ 105.485,00 — Encerrada").
