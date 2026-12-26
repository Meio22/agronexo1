# Prospecção IA: 5 buscas de 20 com checagem de repetidos

## Como fica
- Para cada tipo de estabelecimento escolhido, o sistema faz **5 buscas seguidas na Linkfy**, cada uma trazendo até 20 lugares (até 100 por tipo).
- **Depois de cada busca**, os resultados são comparados com:
  - os leads que já existem na sua lista;
  - os que vieram nas buscas anteriores da mesma campanha.
  Os repetidos (mesmo telefone, ou mesmo nome e endereço) são descartados antes de entrar no funil e antes de ir para a DeepSeek, para não gastar análise à toa.
- Se uma busca voltar vazia ou só com repetidos, o sistema para de buscar esse tipo e passa ao próximo, para economizar créditos.
- O andamento mostra cada busca: "Restaurantes — busca 3 de 5: 20 encontrados, 4 repetidos, 16 novos".
- No fim, a campanha mostra o total encontrado, os repetidos descartados e os novos.
- O limite de créditos da campanha continua valendo: cada busca gasta cerca de 2 créditos, ou seja, até 10 por tipo.

## Detalhes técnicos
- `linkfy-prospeccao`: aceitar `page` e `max_pages` (padrão atual mantido); o frontend chama com `page: 0..4`, `max_pages: 1`, e cada resposta é limitada a 20 resultados.
- `ProspeccaoIATab.tsx`: laço de 5 buscas por tipo; chama `prospeccao-ia` `importar` após cada busca; para quando a busca não traz nenhum novo.
- `prospeccao-ia` `importar`: retornar também `repetidos` (quantidade descartada); a deduplicação continua em `deduplicar` (`scoring.ts`), que já cobre a lista existente e os repetidos dentro do mesmo lote. Adicionar um teste: um lote repetido da busca anterior resulta em 0 novos.
- Salvar `total_repetidos` dentro do resumo da campanha (sem mudar o banco, se a coluna não existir, mostrar só na mensagem final).
