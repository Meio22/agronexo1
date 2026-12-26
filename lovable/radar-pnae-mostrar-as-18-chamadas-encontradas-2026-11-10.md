# Radar PNAE: mostrar as 18 chamadas encontradas

## Por que só aparecem 3
Há 18 chamadas salvas. A lista esconde as que estão fora do seu Perfil de atuação, e hoje o perfil:
- tem só o estado **TO**, embora a lista de municípios também traga cidades do MA (João Lisboa, Imperatriz, Porto Franco…);
- deixa de fora Palmas, Peixe, Arraias, Almas, Araguacema, Goianorte, Formoso do Araguaia, Itaporã e Taipas.

Só Araguatins e Araguaína (2) estão no perfil, e por isso aparecem 3.

## O que muda
- A lista e o mapa passam a mostrar **todas as chamadas encontradas** desde o início, as 18.
- As chamadas de fora do perfil ganham uma etiqueta **"Fora do perfil"**, para você saber que não estão na sua área de atuação.
- A caixa "Mostrar fora do perfil" vira **"Somente do meu perfil"**, desmarcada por padrão, para quem quiser filtrar.
- O perfil é corrigido: o estado **MA** entra na lista de estados, já que municípios do MA estão nela. Quando a busca por raio montar a lista, ela passa a incluir sozinha os estados das cidades encontradas.

## Detalhes técnicos
- `RadarPnae.tsx`: inverter `foraPerfil` → `soPerfil` (padrão false); Badge "Fora do perfil" quando `!noPerfil(r)`; o mapa recebe todas as linhas.
- Edge `radar-pnae` `mapear_raio`: gravar `ufs` como a união das UFs dos municípios dentro do raio. Também atualizar uma única vez o perfil da Cooafeto para `ufs = {TO, MA}`.
- A busca diária continua limitada ao perfil. Com o MA no perfil, as chamadas dos municípios maranhenses atendidos passam a ser analisadas normalmente.
