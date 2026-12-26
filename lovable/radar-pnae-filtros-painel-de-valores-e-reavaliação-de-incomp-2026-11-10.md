# Radar PNAE: filtros, painel de valores e reavaliação de "Incompatível"

## O que encontrei
- A cooperativa tem 101 produtos no Radar (ex.: Abacaxi, Acerola, Batata, Batata Doce), mas **nenhum tem volume mensal preenchido**.
- As comparações salvas foram feitas antes de os produtos serem importados: itens como "ABACAXI, polpa" e "ACEROLA, polpa" aparecem como "Produto não cadastrado", mas os produtos existem.
- Mesmo comparando de novo, sem volume informado, todo item cairia em "Incompatível — sem volume confirmado".

## O que será feito

### 1. Reavaliar a compatibilidade
- Recalcular todas as chamadas salvas com os produtos atuais (botão "Reavaliar com meus produtos" e recálculo automático quando um produto ou volume é alterado).
- Nova situação **"Produzimos — informar volume"** (em vez de Incompatível) quando o produto existe mas não tem volume nos meses do edital. Ela conta como aderência parcial e aparece em destaque.
- "Incompatível" fica só para itens que a cooperativa realmente não produz.
- Aviso no topo do Radar: "X produtos sem volume — preencha em Produção para calcular propostas", com link para a aba.
- A regra continua: proposta sugerida nunca passa do volume confirmado.

### 2. Filtros na lista de oportunidades
- **Ano**: ano de publicação (ou do prazo, se não houver publicação), com as opções dos anos encontrados.
- **Status**: Aberta, Retificada, Encerrada, Resultado publicado, Pista (a confirmar).
- **Prazo**: Vence em 7 dias, Vence em 30 dias, Ainda no prazo, Vencidas, Sem prazo.
- Valem também para o mapa e para os totais do painel.

### 3. Painel de valores
Cartões no topo, respeitando os filtros:
- Valor total encontrado (soma dos valores de referência das chamadas)
- Valor das chamadas abertas
- Valor dos itens que a cooperativa produz (compatíveis + "informar volume")
- Valor da proposta possível (limitada ao volume confirmado)
- Quantidade de chamadas e de municípios

## Detalhes técnicos
- `match.ts`: em `compararItem`, produto encontrado + `disp <= 0` → status `sem_volume` (peso 0.5, sem volume sugerido); teste novo para isso e para "produto inexistente continua incompatível".
- Edge `radar-pnae`: ação `recomparar` (todas as chamadas da org, recalcula `comparacao` e `aderencia` a partir dos itens salvos); chamada após salvar produtos.
- `RadarPnae.tsx`: novos estados `ano`, `status`, `prazo` no filtro existente; cálculo de valores com a mesma soma já usada na lista (`preco_total` / `valorTotalEstimado`); rótulo e cor para `sem_volume`.
