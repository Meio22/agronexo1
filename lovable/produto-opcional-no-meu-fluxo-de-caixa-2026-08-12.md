# Produto opcional no Meu Fluxo de Caixa

Permitir que o cooperado associe (opcionalmente) um produto a cada entrada ou saída no app do cooperado, escolhendo a partir dos produtos do seu Planejamento de Produção.

## O que será feito

1. **Campo "Produto (opcional)"** no formulário de novo/editar lançamento, logo abaixo de Categoria.
   - Lista suspensa com os produtos que o cooperado já cadastrou no Planejamento de Produção (todos os anos, sem repetição).
   - Opção "Nenhum" para deixar em branco.
   - Se o cooperado ainda não tiver planejamento, o campo aparece com aviso curto ("Cadastre no Planejamento de Produção") e permanece opcional.
2. **Exibição na lista de lançamentos**: quando houver produto, ele aparece como um selo/etiqueta junto à linha do lançamento.
3. **Resumo por produto** (opcional no período selecionado): pequeno bloco abaixo do saldo mostrando entradas, saídas e resultado por produto, apenas para os lançamentos que tiverem produto informado.

## Detalhes técnicos

- Migração: adicionar coluna `product_type text NULL` em `public.member_cashflow_entries`.
- Edge function `member-app-api`:
  - `cashflow` GET: já retorna `*`, passa a trazer o novo campo.
  - `cashflow` POST/PATCH: aceitar e gravar `product_type` (normalizado para `null` quando vazio).
  - Novo trecho no GET (ou reuso de `plan`) para listar produtos distintos de `member_production_plan` do cooperado, retornados como `products` na resposta de `cashflow`.
- `src/pages/app/AppFluxoCaixa.tsx`: novo estado `productType`, Select opcional no diálogo, exibição do selo na lista e bloco de resumo por produto (agregação no cliente, sem chamadas extras).
