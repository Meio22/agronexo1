# Painel de notas fiscais só com notas válidas

Hoje o painel soma o valor de todas as notas, inclusive rejeitadas e canceladas. Ele vai passar a mostrar apenas as notas **autorizadas** (válidas).

## O que aparece no painel
- **Filtro de período:** ano e mês (padrão: ano atual, todos os meses).
- **Cartões:** valor total das notas válidas, quantidade de notas válidas e valor médio por nota. Também mostra quantas estão em processamento, como informação separada que não entra no total.
- **Gráfico por mês:** valor das notas válidas em cada mês do ano.
- **Por tipo:** totais separados de NF-e, NFC-e e NFS-e.
- **Principais destinatários:** os 5 clientes com maior valor em notas válidas.
- **Últimas notas válidas:** as 5 mais recentes, com número, cliente, data e valor.
- Rejeitadas e canceladas ficam fora do painel e só aparecem num pequeno resumo no rodapé, como "X rejeitadas, Y canceladas — ocultas".

## Detalhes técnicos
- Reescrever `src/components/nfe/NFeDashboard.tsx` usando `useNFeDocuments`. Validas = `status === 'autorizada'`. Data = data de emissão ou `created_at`, no fuso America/Sao_Paulo.
- Gráfico com recharts (já usado no projeto), cards shadcn e tokens de cor do tema.
