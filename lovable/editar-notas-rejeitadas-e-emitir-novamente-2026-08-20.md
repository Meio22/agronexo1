# Editar notas rejeitadas e emitir novamente

Hoje, quando uma nota volta com status **rejeitada**, a única saída é digitar tudo de novo na aba "Emitir NFe". As ações disponíveis na lista são apenas baixar PDF/XML, atualizar status e, para notas autorizadas, cancelar ou enviar carta de correção.

## O que será feito

1. **Ação "Editar e reemitir"** na lista de notas (aba Notas Emitidas), visível somente para notas com status `rejeitada`, `denegada` ou `rascunho` — nunca para notas autorizadas ou canceladas, que não podem ser reemitidas.
2. Ao acionar, o sistema abre a aba de emissão já **preenchida com todos os dados da nota original**: tipo de documento, natureza da operação, destinatário completo (documento, IE, endereço), itens com código, descrição, NCM, CFOP, unidade, quantidade, valores e dados fiscais IBS/CBS, forma de pagamento, serviço (no caso de NFS-e) e observações.
3. Um **aviso no topo do formulário** indica que se trata da reemissão da nota rejeitada, mostrando o motivo da rejeição retornado pela SEFAZ para que o usuário saiba exatamente o que corrigir. Um botão permite descartar a edição e voltar ao formulário em branco.
4. Ao enviar, é gerada uma **nova nota fiscal** (novo documento, nova numeração pelo provedor). A nota rejeitada original permanece no histórico, como exige a legislação — não há sobrescrita.
5. Depois do envio bem-sucedido, a nota rejeitada de origem passa a exibir na lista uma marcação de que já foi reemitida, evitando reemissões duplicadas por engano.

## Detalhes técnicos

- `useNFeDocuments.ts`: nova função `getDocumentForReissue(id)` que busca o documento em `nfe_documents` e seus itens em `nfe_document_items`, retornando os dados já no formato do formulário.
- `NFeForm.tsx`: passa a aceitar `initialData` opcional e um `useEffect` que popula os estados (`tipo`, `destinatario`, `items`, `servico`, `naturezaOperacao`, `observacoes`, `tipoPagamento`) quando os dados chegam. Os dados fiscais dos itens vêm da coluna `impostos` de `nfe_document_items`.
- `NFe.tsx`: mantém em estado o documento selecionado para reemissão e troca para a aba `emit` ao acionar a ação, limpando o estado ao concluir ou descartar.
- `NFeList.tsx`: novo botão com ícone de cópia/edição condicionado ao status, além do badge "reemitida".
- Rastreabilidade: a nova nota grava em `provider_response` a referência `reissue_of` com o id da nota original; a nota original recebe a mesma marcação em sentido inverso. Sem alteração de schema — os dois campos são gravados no JSON já existente.

## Critério de conclusão

Uma nota rejeitada pode ser reaberta com um clique, corrigida no formulário e enviada como nova emissão, mantendo o registro original intacto e visível no histórico.
