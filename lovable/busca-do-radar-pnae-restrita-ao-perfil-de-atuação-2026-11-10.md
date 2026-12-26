# Busca do Radar PNAE restrita ao Perfil de atuação

## Objetivo
A busca ("Buscar agora" e a busca diária automática) passa a trazer somente chamadas dos **estados** e **municípios atendidos** cadastrados no Perfil de atuação.

## Como vai funcionar
- Estados: só consulta o PNCP nos estados do perfil (já é assim).
- Municípios: se o perfil tiver municípios listados, chamadas de qualquer outra cidade são descartadas, mesmo dentro do estado.
- Se a lista de municípios estiver vazia, vale o estado inteiro.
- O raio deixa de ser um filtro separado: ele serve apenas para preencher a lista de municípios (o que a busca inteligente já faz). Assim, o que você edita no perfil é exatamente o que conta.
- Chamadas já salvas de cidades fora do perfil são ocultadas da lista e do mapa (sem apagar), com opção "mostrar fora do perfil".
- Portais/fontes monitoradas continuam sendo varridos normalmente.

## Detalhes técnicos
- `match.ts`: nova função pura `dentroDoPerfil(uf, municipio, perfil)` com comparação normalizada (sem acento, minúsculas, espaços) + testes.
- `radar-pnae/index.ts` `syncPncp.handle`: substituir o filtro por distância por `dentroDoPerfil`; remover filtro de raio.
- `RadarPnae.tsx`: filtrar oportunidades/mapa com a mesma regra (toggle para exibir as de fora).
- Reimplantar a função `radar-pnae`.
