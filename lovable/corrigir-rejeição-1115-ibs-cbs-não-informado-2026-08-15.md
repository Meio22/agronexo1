# Corrigir rejeição 1115 — IBS/CBS não informado

## Diagnóstico confirmado

- A configuração fiscal da organização já possui os padrões IBS/CBS: CST `000`, cClassTrib `000001`, IBS estadual `0,1%`, IBS municipal `0%` e CBS `0,9%`.
- O código atual da função `nfe-emissao` monta o objeto `ibscbs` em cada item.
- Porém, o log da emissão feita em 15/08/2026 às 13:01 (São Paulo) mostra que o payload efetivamente enviado à Notaas continha somente `csosn` e não continha `ibscbs`. Portanto, a versão executada no ambiente está desalinhada com o código atual.
- Há 12 produtos sem CST IBS/CBS e cClassTrib próprios, mas isso não deveria bloquear a emissão porque a configuração da organização fornece os padrões.

## Implementação

1. Reforçar a montagem do payload na Edge Function para que toda NF-e/NFC-e tenha obrigatoriamente o grupo IBS/CBS em cada item.
2. Validar CST, cClassTrib e alíquotas antes da chamada à Notaas; se algum valor estiver ausente ou inválido, retornar uma mensagem específica antes de enviar a nota.
3. Registrar no documento fiscal os valores IBS/CBS efetivamente enviados, mantendo rastreabilidade da emissão.
4. Implantar novamente a função `nfe-emissao`, eliminando o desalinhamento identificado entre o código local e a função em execução.
5. Executar um teste controlado e conferir nos logs que cada item enviado contém `ibscbs` com `cst`, `cClassTrib`, `aliquotaIbsEstadual`, `aliquotaIbsMunicipal` e `aliquotaCbs`.

## Critério de conclusão

Uma nova emissão deve chegar à Notaas com o grupo IBS/CBS em todos os itens e deixar de receber a rejeição `cStat 1115`.
