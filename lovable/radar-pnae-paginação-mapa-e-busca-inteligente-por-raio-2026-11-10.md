# Radar PNAE: paginação, mapa e busca inteligente por raio

## 1. Paginação na lista de oportunidades
- Botões "Anterior / Próxima", contador "1–20 de 137" e escolha de 10, 20, 50 ou 100 por página (igual à lista de notas fiscais).
- Volta para a página 1 quando mudar busca ou filtro.

## 2. Mapa de oportunidades
- Nova aba "Mapa" com um alfinete por município que tem chamada aberta. A cor mostra a aderência (alta, média, baixa ou zero). O tamanho mostra quantas chamadas há no município.
- O alfinete da cooperativa aparece no centro, com um círculo mostrando o raio de atuação.
- Clicar no alfinete mostra as chamadas do município, com prazo e aderência. Um clique abre o detalhe que já existe.
- O mapa usa os mesmos filtros da lista.

## 3. Busca inteligente por raio de atuação
No Perfil de atuação entram três campos: **ponto de partida** (sugere a cidade da cooperativa), **raio em km** (ex.: 150) e o botão **"Mapear cidades e fontes com IA"**.

O que acontece:
1. **Cidades no raio:** o sistema calcula, pelas coordenadas oficiais do IBGE, todos os municípios dentro do raio, inclusive em outros estados, e preenche UFs e municípios atendidos. A conta é matemática, não fica a cargo da IA.
2. **Fontes sugeridas pela IA:** para cada cidade, a IA sugere onde costumam sair as chamadas: portal da prefeitura, secretaria de educação, diário oficial, institutos federais e governo do estado.
3. **Conferência automática:** o sistema abre cada endereço sugerido. Só entram os que respondem e são de domínio oficial (.gov.br, .leg.br ou o domínio da prefeitura). O resto aparece como "não confirmado".
4. **Revisão:** uma tela lista cidade, distância e fontes encontradas, com caixas de seleção. Você escolhe o que adicionar às Fontes monitoradas.
5. A busca diária e o "Buscar agora" passam a filtrar o PNCP pelas cidades do raio. Assim os resultados ficam mais precisos e com menos ruído de cidades distantes.

## Detalhes técnicos
- `radar_perfil` ganha `base_municipio`, `base_lat`, `base_lng` e `raio_km`. `radar_chamadas` ganha `codigo_ibge`, `lat` e `lng`. `radar_fontes` ganha `municipio`, `distancia_km`, `sugerida_por_ia` e `verificada`.
- Tabela `radar_municipios` (código IBGE, nome, UF, lat, lng), carregada uma vez com a base pública de municípios (5.570 linhas). Ela serve para calcular distâncias (Haversine) e pôr as chamadas no mapa a partir do `codigoIbge` que o PNCP já envia.
- O mapa usa Leaflet direto com `useRef`, seguindo a regra do projeto, sem react-leaflet.
- Na edge function `radar-pnae`, a ação nova `mapear_raio` calcula as cidades no raio, chama a IA com uma resposta JSON estrita de fontes por município (em lotes de 15 cidades) e verifica cada URL com HEAD/GET, timeout curto e checagem de domínio. A sincronização passa a usar a lista de municípios.
- A regra "dentro do raio" vai para `match.ts`, com teste que confere a distância de uma cidade conhecida.
- A paginação acontece no próprio navegador sobre a lista já filtrada.
