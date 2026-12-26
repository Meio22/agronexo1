# Corrigir rejeição de Schema XML no campo Informações Complementares

## O que está acontecendo

A SEFAZ rejeitou a nota apontando o elemento `infNFe/infAdic/infCpl` — ou seja, o campo "Observações" foi enviado ao provedor, mas com conteúdo que o schema não aceita (vazio, só espaços/quebras de linha, ou com caracteres inválidos).

No código atual o campo só é omitido quando a string é totalmente vazia: um texto contendo apenas espaço ou Enter passa adiante e vira uma tag `infCpl` vazia no XML — exatamente o que a SEFAZ recusa.

## Correção

1. Na Edge Function de emissão (`nfe-emissao`):
   - Normalizar as informações complementares antes de montar o payload: remover espaços nas pontas, colapsar quebras de linha, remover caracteres de controle e acentuação inválida para o XML.
   - Se após a normalização o texto ficar vazio, **não enviar** o campo `infCpl` (nem `informacoesComplementares` na NFS-e).
   - Limitar o texto a 5.000 caracteres, respeitando o limite do layout fiscal.
   - Aplicar a mesma normalização ao gravar `observacoes_fiscais` no documento.
2. No formulário de emissão (`NFeForm`):
   - Enviar o campo já sem espaços nas pontas e omitir quando ficar vazio, evitando que o usuário perceba o erro só após a rejeição.

## Critério de conclusão

Emitir a mesma nota (com observações em branco ou preenchidas) deve gerar um XML sem `infCpl` vazio e deixar de receber a rejeição de falha de schema.
