# Corrigir falso bloqueio de sequência NF-e (nota 31 já autorizada)

## Causa
- A NF-e 31 foi autorizada em 20/08 e o sistema passou a esperar a 32 (correto, igual à Notaas: último = 31).
- Hoje uma atualização de status da nota 31 (antiga) rodou a conferência de sequência novamente, comparou 31 com o esperado 32 e bloqueou a emissão por engano.

## Correção
1. Desbloquear agora a emissão da Cooafeto, mantendo o próximo número esperado = 32, série 1.
2. Ao atualizar o status de uma nota antiga já autorizada (número menor que o esperado), não comparar a sequência nem bloquear — só registrar o status.
3. Continuar bloqueando apenas quando uma nota nova vier com número diferente do esperado (ex.: Notaas pular ou repetir número).

## Detalhes técnicos
- Dados: `organization_nfe_configs` da org a1587ecc: `sequencia_nfe_bloqueada=false`, `sequencia_nfe_motivo=null` (próximo confirmado continua 32).
- `_shared/notaas.ts` `confirmAuthorizedFiscalSequence`: se `number < expectedNumber` na mesma série, retornar sem bloquear e sem alterar o esperado.
- Usado por `nfe-status`, `nfe-webhook` e `nfe-emissao`; reimplantar as três funções.
