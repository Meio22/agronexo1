# Corrigir "Endpoint não encontrado" ao enviar cadastro para aprovação

## O que está acontecendo

A mensagem "Endpoint não encontrado" é a resposta padrão (404) da função de backend `member-app-api` quando ela recebe um caminho que não conhece. O código do projeto já tem o endpoint `profile` (GET/POST/DELETE) e o envio de documentos, e a tabela `member_profile_updates` já existe no banco — ou seja, a versão publicada da função no servidor está desatualizada em relação ao código, sem esses endpoints.

## O que será feito

1. Reimplantar a função `member-app-api` para que a versão em produção passe a incluir os endpoints de cadastro (`profile`) e de documentos.
2. Verificar depois do deploy, pelos logs da função, que uma chamada `path=profile` responde normalmente em vez de 404.
3. Confirmar na tela "Meu Cadastro" que o envio grava a solicitação como pendente e aparece em Membros > Atualizações pendentes.

## Detalhes técnicos

- Nenhuma mudança de esquema: `member_profile_updates` e a coluna `uploaded_by_member` em `member_documents` já estão no banco.
- Ação principal: redeploy de `supabase/functions/member-app-api/index.ts` (sem alteração de lógica).
- Caso após o redeploy o 404 persista, investigar se o app está chamando com outro nome de caminho (ex.: cache antigo do service worker no app do cooperado) e forçar limpeza de cache via o mecanismo de atualização de versão já existente.
