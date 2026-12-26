# Corrigir títulos e nomes apagados

## Causa confirmada
A faixa petróleo do topo da página é aplicada por uma regra de estilo que pega "o primeiro bloco da página que contenha um título". Em telas como Detalhes do Contrato, esse primeiro bloco é a página inteira. Resultado: abas, rótulos (Produto, Quantidade Total, Disponível…) e valores recebem a cor clara pensada para o fundo petróleo, e ficam quase invisíveis sobre o fundo branco/cinza.

## O que será feito
1. A faixa petróleo passa a valer só para o cabeçalho real da página (título + subtítulo + botões do topo), nunca para blocos que contenham abas, cartões ou tabelas.
2. A cor clara de texto vale só para o título e o subtítulo dentro da faixa; todo o resto volta às cores normais (cinza-texto escuro, rótulos em cinza médio).
3. Conferir visualmente Detalhes do Contrato, Contratos, Membros, Vendas e Dashboard para garantir que nada mais ficou apagado e que a faixa continua aparecendo.

## Detalhes técnicos
- `src/index.css`: trocar `.app-main > div > div:first-child:has(h1)` (descendente qualquer) por seletor restrito a `:has(> h1)` / `:has(> div > h1)` e `:not(:has([role="tablist"], table, [class*="card"]))`.
- Regra de `p` passa de `... p` para `... > p, ... > div > p` (somente texto do cabeçalho).
- Ajustes de margem/media queries usam o mesmo seletor novo.
- Apenas CSS; nenhuma lógica muda.
