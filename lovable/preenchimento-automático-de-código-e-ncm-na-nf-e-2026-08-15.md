# Preenchimento automático de Código e NCM na NF-e

## Diagnóstico (confirmado)

O formulário da NF-e já copia Código, NCM, CFOP, unidade, preço e CST/CSOSN do produto selecionado. O problema é de dados: dos 85 produtos ativos cadastrados, **nenhum** tem Código ou NCM preenchido. Como o código copia o valor do produto apenas quando existe, os campos ficam vazios.

## O que fazer

1. **Tela de dados fiscais em massa**
   - Nova aba "Dados fiscais" dentro do módulo de produtos (ou do módulo NF-e, aba Configuração), listando todos os produtos ativos com colunas editáveis: Código, NCM, CEST, CFOP padrão, Origem, CST/CSOSN.
   - Edição em linha com salvamento em lote e filtro por "sem NCM" para localizar rapidamente o que falta.

2. **Geração automática de Código**
   - Botão "Gerar códigos faltantes": preenche o campo Código dos produtos vazios com um sequencial (ex.: PROD-0001) ou com slug do nome, sem sobrescrever códigos existentes.

3. **Sugestão de NCM por categoria**
   - Tabela de NCMs padrão para hortifrúti/alimentos da agricultura familiar (ex.: feijão, limão, hortaliças) aplicada como sugestão de um clique por produto, sempre editável.

4. **Fallback no formulário da NF-e**
   - Ao selecionar um produto sem Código, usar automaticamente o código interno do produto (id curto) em vez de deixar vazio.
   - Aviso visual no item quando o NCM estiver ausente, já que a Notaas rejeita a emissão sem NCM.

## Detalhes técnicos

- Colunas já existem em `products` (`codigo`, `ncm`, `cest`, `cfop_padrao`, `origem`, `cst_padrao`, `csosn_padrao`) — não é necessária migração.
- Atualização em lote via `upsert` no Supabase respeitando `organization_id`.
- Ajustes em `src/components/nfe/NFeForm.tsx` (fallback e aviso) e novo componente de grade fiscal de produtos.
