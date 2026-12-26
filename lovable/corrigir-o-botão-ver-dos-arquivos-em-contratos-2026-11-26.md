# Corrigir o botão "Ver" dos arquivos em Contratos

## O que encontrei
- Os arquivos dos contratos existem e o acesso logado está liberado: dos 8 contratos com arquivo, 7 estão guardados corretamente.
- **Causa provável:** o botão "Ver" primeiro pede ao sistema um link temporário e só depois tenta abrir a nova aba. O navegador entende isso como pop-up e bloqueia, então nada abre.
- **1 arquivo não existe mais:** o contrato "TO/2023/02/0032" aponta para um arquivo que não está no armazenamento (precisa ser enviado de novo).
- A tela de detalhes do contrato já usa o jeito certo de abrir (abre a aba primeiro e depois carrega o arquivo).

## O que vou fazer
1. Fazer o botão "Ver" da lista de Contratos abrir a aba na hora do clique e carregar o arquivo nela, igual à tela de detalhes.
2. Também usar esse mesmo jeito no campo de arquivo do formulário de edição do contrato.
3. Quando o arquivo não existir, mostrar "Arquivo não encontrado — envie o contrato novamente" em vez de não fazer nada.
4. Testar com o login abrindo os arquivos dos contratos da Cooafeto.

## Detalhes técnicos
- `Contracts.tsx` `handleDownloadContract` e `ContractFileUpload.tsx` passam a usar `openStorageFile('contracts', path)` de `src/utils/fileUpload.ts`.
- `openStorageFile` fecha a aba em branco e lança erro legível quando o link não pode ser gerado.
