# Ocultar notas rejeitadas e canceladas na lista de NF

## O que muda
- Na lista de notas fiscais, o filtro "Todos" deixa de mostrar notas **rejeitadas** e **canceladas**.
- Para vê-las, basta escolher "Rejeitada" ou "Cancelada" no filtro de situação, ou marcar a nova caixa **"Mostrar rejeitadas e canceladas"**.
- Nenhuma nota é apagada; a contagem e a paginação passam a considerar só as notas visíveis.

## Detalhes técnicos
- `src/components/nfe/NFeList.tsx`: novo estado `mostrarOcultas` (padrão false); no `filter`, quando `filters.status === 'all'` e `!mostrarOcultas`, excluir `rejeitada` e `cancelada`. Checkbox ao lado dos filtros; reset de página ao alternar.
