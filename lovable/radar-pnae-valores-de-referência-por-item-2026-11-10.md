# Radar PNAE: valores de referência por item

Os preços de referência já são guardados para a maioria das chamadas: 14 das 20 trazem preço por item vindo do PNCP. O que falta é exibi-los na tela.

## O que muda
Na aba **Itens x produção** de cada chamada:
- Duas colunas novas: **Valor unitário de referência** e **Valor total de referência** do item, em R$.
- Uma coluna **Valor da proposta sugerida**: quantidade sugerida × valor unitário. Ela nunca passa do volume que você tem confirmado.
- Embaixo da tabela, os totais: valor de referência do edital inteiro e valor possível da sua proposta.
- Itens sem preço no PNCP mostram "—". Se a chamada foi lida com IA ("Ler edital com IA"), o preço tirado do edital é usado no lugar, marcado como "do edital".

Na lista de oportunidades, cada chamada passa a mostrar o **valor total estimado** abaixo do nome.

## Detalhes técnicos
- `RadarPnae.tsx`: cruzar `cmp.itens` com `ch.itens` por `numero_item` (ou pela posição na lista) para obter `preco_unitario`/`preco_total`, com fallback para `ch.extracao.itens`; formatar com `Intl.NumberFormat('pt-BR', BRL)`. Quando faltar `preco_total`, calcular quantidade × unitário.
- O total estimado na lista vem da soma de `itens[].preco_total`, ou de `valorTotalEstimado` do PNCP em `raw`, se existir.
- Sem mudança no banco; as chamadas já salvas passam a mostrar os valores na hora.
