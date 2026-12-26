# Radar PNAE: oportunidades só do Tocantins

## Situação atual
- O perfil de atuação já está só com TO (36 cidades, nenhuma do MA ou PA).
- Mesmo assim, a lista mostra tudo o que já foi salvo: 16 chamadas do TO, 4 do MA (João Lisboa, Governador Edison Lobão) e 10 sem estado identificado. Isso acontece porque, a pedido anterior, a lista passou a mostrar inclusive o que está fora do perfil.

## O que muda
- **Lista e mapa**: nunca mostram chamadas de estados fora do perfil (hoje: só TO). Cidades do TO fora da lista de 36 continuam aparecendo com a etiqueta "Fora do perfil"; a caixa "Somente do meu perfil" segue escondendo essas também.
- **Chamadas sem estado**: o sistema tenta descobrir o estado pelo nome da cidade (cadastro do IBGE). Se não descobrir, ficam escondidas, com a opção "Mostrar sem estado identificado" para revisar.
- **Novas buscas** (PNCP, sites das prefeituras e pesquisa web): só salvam chamadas de estados do perfil. Fontes monitoradas de outros estados são pausadas (não apagadas).
- **Busca inteligente**: as fontes sugeridas pela IA de outros estados, ou "estaduais" de outro estado, são descartadas antes de aparecer.
- Nada é apagado: as 4 chamadas do MA continuam salvas e voltam a aparecer se o MA for adicionado ao perfil.

## Detalhes técnicos
- `match.ts`: nova regra pura `ufPermitida(uf, perfil.ufs)` com testes (TO permitido, MA bloqueado, perfil sem UFs = tudo permitido, uf nula = bloqueado).
- `RadarPnae.tsx`: filtro fixo por `perfil.ufs` antes de `soPerfil`; toggle para sem estado.
- `radar-pnae`: `processarFonte` e `syncWeb` pulam achados com `ufPermitida` falso; `syncPortais` só pega fontes cujo `municipio` termina em UF do perfil (ou sem UF); `mapearRaio` filtra `sugestoes` pela UF das cidades alvo.
- Migration de dados: preencher `uf` nas 10 chamadas sem estado via `radar_municipios` (por nome) e `ativo=false` em `radar_fontes` de UFs fora do perfil.
- Redeploy e conferir a lista mostrando só TO.
