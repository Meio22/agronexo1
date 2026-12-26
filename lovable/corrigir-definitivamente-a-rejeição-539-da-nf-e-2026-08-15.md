# Corrigir definitivamente a rejeição 539 da NF-e

## Diagnóstico confirmado

- As tentativas rejeitadas foram aceitas inicialmente pela Notaas como `202/queued`; o `cStat 539` chegou apenas depois, na consulta de status.
- A recuperação existente atua somente quando o 539 vem na resposta imediata da emissão, portanto não é executada no retorno assíncrono.
- A emissão mais recente já enviou explicitamente **série 1 / número 10** e permanece em processamento; o erro mostrado corresponde a uma tentativa anterior.

## Implementação

1. **Centralizar a recuperação de duplicidade**
   - Criar uma rotina compartilhada para reconhecer `cStat 539`, extrair o número tentado e avançar o próximo número configurado sem nunca reduzir a sequência.
   - Aplicar a mesma regra para NF-e e NFC-e, respeitando organização e série.

2. **Tratar o 539 em todos os retornos**
   - Executar a recuperação tanto na emissão imediata quanto na sincronização de status e no webhook da Notaas.
   - Quando uma nota enfileirada virar rejeitada por duplicidade, atualizar automaticamente o piso da sequência para um número seguro acima do tentado.

3. **Evitar reemissão cega**
   - Manter a nota rejeitada no histórico com número, chave e motivo recebidos da SEFAZ.
   - Não reenviar automaticamente a mesma venda, evitando emissão duplicada caso exista autorização ainda não sincronizada.
   - Informar claramente qual número foi rejeitado e qual será usado na próxima emissão.

4. **Melhorar a atualização da interface**
   - Ao sincronizar uma nota, apresentar a mensagem específica de duplicidade e o próximo número definido.
   - Atualizar a lista após a sincronização para remover estados antigos de “processando”.

5. **Validar o fluxo completo**
   - Cobrir resposta imediata, resposta `queued` seguida de 539 e autorização normal.
   - Publicar as funções fiscais alteradas e conferir que a próxima emissão usa a sequência atualizada.

## Detalhes técnicos

- Funções envolvidas: `nfe-emissao`, `nfe-status`, `nfe-webhook` e utilitário compartilhado da integração Notaas.
- A atualização da sequência será monotônica: `max(piso atual, número tentado + 1)`.
- Nenhuma nota autorizada ou rejeitada existente será apagada.