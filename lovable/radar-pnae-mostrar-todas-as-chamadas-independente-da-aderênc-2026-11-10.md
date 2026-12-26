# Radar PNAE: mostrar todas as chamadas, independente da aderência

Hoje a lista abre filtrada em "Abertas" e ordenada pela aderência, então chamadas com 0% ficam no fim ou escondidas por outros filtros. Nenhuma chamada é descartada pela aderência na busca.

## O que muda
- A lista abre em **Todas**, mostrando cada chamada do seu perfil de atuação, tenha ela aderência alta, baixa ou zero.
- A ordem passa a ser pelo **prazo mais próximo** (as chamadas sem prazo vão para o fim), e não pela aderência. A aderência continua aparecendo em cada linha.
- O filtro "Com aderência" continua no menu, para quem quiser ver só essas chamadas.
- O mapa também mostra todos os pontos, com a cor da aderência como hoje.
- O filtro de perfil de atuação (estado/municípios) continua valendo, como você pediu antes. A opção "Mostrar fora do perfil" continua disponível.

## Detalhes técnicos
- `RadarPnae.tsx`: `useState('abertas')` → `'todas'` (adicionar SelectItem "Todas" se ainda não existir); ordenar `list` pelo `prazo_final` em ordem crescente, deixando os nulos no fim; a consulta continua com `.limit(500)`.
