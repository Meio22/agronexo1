# Radar PNAE: busca com Linkfy por "alimentação escolar" e confirmação de fontes

## Problemas
1. Na Busca inteligente, a maioria das fontes fica "Não confirmada (HTTP 429)": os sites das prefeituras bloqueiam nossa checagem direta.
2. Ler o site da prefeitura página por página quase nunca encontra a chamada. Precisamos pesquisar pelo assunto e ir direto ao último pregão, licitação ou chamamento.
3. O endereço da Linkfy usado hoje (`api.linkfyapi.com`) não é o da documentação (`api.linkfy.io`) — provável motivo de a Linkfy não estar ajudando.

## O que muda
- **Endereço da Linkfy corrigido** para o oficial da documentação.
- **Nova pesquisa por município** (botão "Buscar agora" e busca diária): para cada cidade do perfil de atuação, a Linkfy pesquisa no Google termos como:
  - "chamada pública alimentação escolar [cidade] [UF]"
  - "chamamento agricultura familiar PNAE [cidade]"
  - "pregão / licitação gêneros alimentícios alimentação escolar [cidade]"
  
  Filtro do último ano, somente resultados de sites oficiais (.gov.br, diários oficiais, portais de transparência).
- **Leitura do resultado mais recente**: a Linkfy extrai o texto da página encontrada e a IA identifica a chamada mais recente (número, objeto, órgão, prazo, itens e valores se houver), exigindo trecho literal como prova. Vira oportunidade com etiqueta "Pesquisa web", ligada ao link encontrado — sem duplicar o que já veio da PNCP.
- **Confirmação de fontes**: se o site recusar (429/403/erro), a Linkfy lê a página; se trouxer conteúdo, a fonte fica "Confirmada (via Linkfy)". 404 continua não confirmada. Checagens em grupos de 4.
- **Execução em partes**: até 8 cidades por rodada, para não estourar o limite da função; a tela repete as rodadas e mostra o progresso ("cidades 9–16 de 45…").
- **Custo**: cada cidade usa cerca de 3 pesquisas (1 crédito cada) + leitura de 1–2 páginas (2 créditos cada) ≈ 7 créditos Linkfy por cidade. Com 45 cidades ≈ 300 créditos por busca completa. A busca diária automática repete só cidades sem resultado novo na última semana.

## Detalhes técnicos
- `radar-pnae/index.ts`: `linkfy()` → `https://api.linkfy.io/api/text/extract-web-info`; nova `linkfySearch(query)` → `POST /api/search/web` com `{query, results: 10, country:"br", language:"pt-br", timeRange:"year"}`.
- Nova ação `sync_web` (`{ offset, limite: 8 }`): para cada município, monta consultas, filtra `dominioOficial`, ordena por data/relevância, extrai até 2 páginas, IA (prompt JSON existente com `evidenciaValida`) → upsert em `radar_chamadas` com `origem: "web"`, chave órgão+número+ano+município.
- `verificarUrl`: fallback Linkfy em 429/403/5xx/exceção (texto > 200 chars = ok, motivo "via Linkfy"); `Promise.all` substituído por lotes de 4.
- Frontend `RadarPnae`: "Buscar agora" chama PNCP → portais → `sync_web` em rodadas com progresso; badge "Pesquisa web"; selo "via Linkfy" na Busca inteligente.
- Cron diário inclui `sync_web` em rodadas. Testar a ação com 1 cidade (Araguaína) e conferir logs; redeploy.
