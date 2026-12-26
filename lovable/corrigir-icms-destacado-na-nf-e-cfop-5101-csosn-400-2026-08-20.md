# Corrigir ICMS destacado na NF-e (CFOP 5101 / CSOSN 400)

## Diagnóstico confirmado

Na NF-e 27 (autorizada em 20/08/2026) o DANFE mostra:

- CRT do emitente: **3 – Regime Normal** (registro na Notaas)
- CFOP dos 11 itens: **5102** (e não 5101)
- ICMS destacado: base R$ 7.436,22 e valor R$ 892,34 (12%)

Causas verificadas no banco:

1. A configuração fiscal da organização ainda está gravada com `cfop_padrao = 5102`, `csosn_padrao = 102` e `crt = 1`. Ou seja, os valores 5101/400 não chegaram a ser salvos.
2. Os 87 produtos ativos estão **todos** sem CFOP e sem CST/CSOSN próprios, então a emissão usa o padrão da organização.
3. Mesmo enviando CSOSN, o cadastro do emitente na Notaas está como CRT 3, e por isso o provedor aplicou CST com ICMS de 12% em vez de tratar como Simples Nacional.

Regime correto informado: **Simples Nacional (CRT 1)**.

## O que será feito

1. **Configuração da organização**: gravar CFOP padrão `5101`, CSOSN padrão `400` e CRT `1`, com aviso na tela quando o CRT do sistema divergir do que a nota retornou do provedor.
2. **Dados fiscais dos produtos**: novo botão "Aplicar CFOP/CSOSN padrão a todos" na aba Dados Fiscais, que preenche CFOP e CSOSN em todos os produtos (inclusive sobrescrevendo divergentes, com confirmação), de modo que os 87 itens fiquem com 5101/400.
3. **Emissão**: reforçar a montagem do item para que, com CRT 1 ou 4, nunca seja enviada alíquota de ICMS e o CSOSN seja sempre obrigatório; bloquear a emissão com mensagem clara se CFOP ou CSOSN estiverem ausentes.
4. **Ação externa necessária**: no painel da Notaas, alterar o cadastro do emitente COOAFETO de CRT 3 para CRT 1 (Simples Nacional). Sem isso o provedor continuará destacando ICMS, independentemente do que enviarmos.

## Detalhes técnicos

- `src/components/nfe/NFeConfig.tsx`: padrões iniciais 5101/400 quando vazios e alerta de divergência de CRT.
- `src/components/nfe/ProductFiscalGrid.tsx`: ação em massa `applyCfopCsosnToAll` usando os padrões da aba Configuração, com resumo no toast antes de salvar.
- `supabase/functions/nfe-emissao/index.ts`: em CRT 1/4, remover qualquer `aliquotaIcms`/`cst` do payload e validar CFOP (4 dígitos) e CSOSN (3 dígitos) por item antes de chamar a Notaas.
- Nenhuma alteração de schema é necessária: as colunas `cfop_padrao` e `csosn_padrao` já existem em `products` e em `organization_nfe_configs`.

## Critério de conclusão

Uma nova emissão deve sair com CFOP 5101, CSOSN 400 e sem valor de ICMS destacado no DANFE.
