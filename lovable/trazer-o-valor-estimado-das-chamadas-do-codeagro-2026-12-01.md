# Trazer o valor estimado das chamadas do CODEAGRO

## O que foi encontrado
- A lista do CODEAGRO não traz valor; traz só título, órgão, datas e dois PDFs.
- O PDF de resumo de cada chamada tem a tabela "ITENS DA CHAMADA" com produto, quantidade, preço e unidade, além do número da chamada e do processo (conferido no edital de Santo Antônio do Jardim).

## Passos
1. Na busca do CODEAGRO, ler o PDF de resumo de cada chamada nova.
2. Extrair os itens (produto, quantidade, preço, unidade) e calcular o valor estimado = soma de quantidade × preço.
3. Guardar também o número da chamada, o processo e a data do certame.
4. Mostrar o valor estimado no cartão da chamada e em "Dados do edital", junto da lista de itens.
5. Na reanálise de uma chamada já salva, preencher o valor se ainda faltar (para as que já estão na lista, como Nantes).

## Detalhes técnicos
- Função pura `parseResumoCodeagro(texto)` em `radar-pnae/match.ts`, com testes Deno usando o texto real do resumo (itens, total, número, processo).
- `sync_codeagro`: baixar `resumo_url` com `lerPdf`, gravar em `comparacao.valor_estimado`, `comparacao.itens_resumo`, e `numero` em `radar_chamadas`; limite de concorrência baixo para não sobrecarregar o site.
- UI do Radar já exibe `comparacao.valor_estimado` das outras fontes; reaproveitar o mesmo formato R$.
