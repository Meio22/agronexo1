# Corrigir "Failed to fetch" ao cancelar solicitação de cadastro

## Causa

O cancelamento usa o método DELETE. Antes de um DELETE (ou PATCH), o navegador faz uma verificação prévia (preflight) e exige que o servidor informe quais métodos aceita. A função `member-app-api` responde com os cabeçalhos de origem e de headers permitidos, mas **não informa os métodos permitidos** — por isso o navegador bloqueia a chamada e o app mostra "Failed to fetch".

Isso afeta também outras ações do app do cooperado que usam DELETE/PATCH (excluir produção, excluir lançamento de fluxo de caixa, remover documento, cancelar adesão a compra coletiva).

## Correção

1. Incluir `Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS` (e `Access-Control-Max-Age`) nos cabeçalhos de CORS da função `member-app-api`, aplicados também na resposta do preflight.
2. Aplicar o mesmo ajuste nas demais funções do app do cooperado/cliente que expõem DELETE ou PATCH, caso apresentem a mesma falta (verificação rápida em `member-auth` e nas funções usadas pelo portal do cliente).
3. Reimplantar as funções ajustadas e testar: cancelar solicitação, excluir documento e excluir lançamento de fluxo de caixa devem responder normalmente.

## Detalhes técnicos

- Arquivo principal: `supabase/functions/member-app-api/index.ts`, constante `corsHeaders` e o retorno do `OPTIONS`.
- Sem mudanças de banco e sem mudanças no frontend.
