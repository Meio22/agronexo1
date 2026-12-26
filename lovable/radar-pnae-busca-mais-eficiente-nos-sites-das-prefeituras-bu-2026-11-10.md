# Radar PNAE: busca mais eficiente nos sites das prefeituras + busca inteligente só no estado de origem

## Por que os sites das prefeituras não trazem resultado hoje
- O sistema só procura chamadas na **primeira leitura** de cada site ou quando a página muda. Nas leituras seguintes ("sem mudança"), nada é procurado.
- Ele lê só a página cadastrada, que quase sempre é a **página inicial** da prefeitura. As chamadas ficam em páginas internas (Licitações, Diário Oficial).
- Muitos portais montam a lista com script depois que a página carrega, e a leitura simples recebe a página vazia.
- Só conta links cujo texto diz exatamente "chamada pública", "PNAE" e similares. Nomes como "Credenciamento", "Dispensa 003/2026 – gêneros alimentícios" ficam de fora.
- Mesmo quando encontra algo, salva só uma "pista" sem município, prazo ou itens, e não aparece como oportunidade de verdade.

## O que vamos mudar
1. **Procurar sempre:** cada leitura procura chamadas, mesmo que a página não tenha mudado (sem duplicar o que já foi salvo).
2. **Achar a página certa:** a partir da página inicial, o sistema segue até 3 links internos como "Licitações", "Diário Oficial", "Transparência", "Editais" e "Chamada Pública", e passa a monitorar a melhor página encontrada.
3. **Ler sites com script:** quando a página vem quase vazia, ele usa o Linkfy para pegar o texto renderizado.
4. **Termos mais amplos:** também procura "gêneros alimentícios", "merenda", "alimentação escolar", "credenciamento", "dispensa" e "chamamento", e confere o ano corrente.
5. **IA para triar o texto:** em vez de depender só do texto do link, a IA lê o trecho da página e devolve apenas chamadas de alimentação escolar/agricultura familiar, com município, número, objeto, prazo e link do edital. Cada resultado precisa de um trecho do site como prova. Sem prova, nada é salvo.
6. **Virar oportunidade:** o que tiver prova entra na lista com município e prazo, marcado "Site da prefeitura — confirmar", e pode ser lido com "Ler edital com IA" como as chamadas do PNCP.
7. **Saúde das fontes:** em Fontes, cada site mostra "funcionando", "sem chamadas encontradas", "bloqueado/erro" ou "precisa de página de licitações", com botão "Testar agora".

## Busca inteligente limitada ao estado de origem
- Ao mapear por raio, só entram cidades do **mesmo estado do município de partida**. Cidades de outro estado (por exemplo, no Maranhão ou no Pará) ficam de fora.
- Uma opção "Incluir estados vizinhos" deixa, se você quiser, voltar ao comportamento de hoje. Ela vem desmarcada.
- Os estados do Perfil de atuação passam a ser apenas o estado de origem quando essa opção está desmarcada.

## Detalhes técnicos
- `syncPortais`: remover o filtro `mudou || !ultimo_hash` na extração; descobrir subpáginas (heurística de âncoras + atualizar `radar_fontes.url_efetiva`); usar `linkfy()` como fallback quando o texto útil tiver menos de cerca de 2 mil caracteres; enviar o texto (limitado) ao Gemini com prompt JSON que exige `evidencia`; fazer upsert em `radar_chamadas` com `origem='portal'`, chave `portal:<municipio>:<numero>` ou URL, `municipio`/`uf`/`data_fim` preenchidos; manter o lote de 15 para não estourar os recursos do servidor.
- Nova coluna `radar_fontes.url_efetiva` e `ultimo_resultado` (contagem). Nova ação `testar_fonte`.
- `mapearRaio(…, mesmoEstado=true)`: filtrar `cidades` por `uf === base.uf`; front `BuscaInteligente` com checkbox.
- Regra pura em `match.ts` (`filtrarMesmoEstado`) com teste; evidência obrigatória com teste.
