# Preenchimento automático dos produtos na emissão de nota

Hoje, na aba Produtos da emissão de NF-e/NFC-e, os campos Código, Descrição, NCM e CFOP são digitados manualmente em cada nota. A ideia é buscar esses dados dos produtos já cadastrados no sistema.

## O que será feito

1. **Dados fiscais no cadastro de produto**
   - Novos campos opcionais em cada produto: Código (interno), NCM, CEST, CFOP padrão, Origem da mercadoria, CST/CSOSN padrão.
   - Editáveis no formulário de produto usado em Vendas (Estoque/Produtos).

2. **Seletor de produto no formulário da nota**
   - Em cada linha de "Produto N", um campo de busca "Selecionar produto cadastrado".
   - Ao escolher, preenche automaticamente: Código, Descrição, NCM, CFOP, Unidade, Valor unitário (preço de venda) e CST/CSOSN.
   - Todos os campos continuam editáveis depois do preenchimento; é possível seguir digitando manualmente sem escolher produto.
   - Quantidade x valor unitário continua recalculando o total.

3. **Padrões da organização**
   - Quando o produto não tiver NCM/CFOP, o formulário usa os padrões da aba Configuração (CFOP padrão e CST/CSOSN conforme o CRT), como já ocorre hoje.

## Detalhes técnicos

- Migração: adicionar em `public.products` as colunas `codigo text`, `ncm text`, `cest text`, `cfop_padrao text`, `origem text default '0'`, `cst_padrao text`, `csosn_padrao text` (todas nulas por padrão, sem impacto nos registros atuais).
- `src/components/vendas/ProdutoVendaFormDialog.tsx`: nova seção "Dados fiscais" com esses campos.
- `src/components/nfe/NFeForm.tsx`: carregar produtos ativos da organização (`products`, filtrados por `organization_id`) e adicionar um Combobox por item; `applyProduct(index, product)` popula os campos do item.
- Nenhuma mudança nas edge functions — o payload enviado à Notaas permanece o mesmo.
