# Inteligência de mercado só com Radar PNAE

## O que muda
- No menu, em **Inteligência de mercado**, o item "PNAE" passa a se chamar **Radar PNAE** e é o único do grupo.
- A página abre direto no Radar PNAE (título "Radar PNAE"), sem as duas abas de cima "Diretrizes PNAE / Radar PNAE".
- **Diretrizes PNAE** vira uma aba dentro do Radar, ao lado de Oportunidades, Perfil de atuação, Produção e Fontes, com o mesmo conteúdo de hoje.
- Links antigos continuam funcionando: o endereço das diretrizes abre o Radar já na aba Diretrizes.

Nada muda nas funções do Radar nem no conteúdo das diretrizes.

## Detalhes técnicos
- `Layout.tsx`: label 'PNAE' → 'Radar PNAE' (ícone Radar), mesmo path `/pnae-cooperativa`.
- `Pnae.tsx`: renderiza só `<RadarPnae />`, passando a aba inicial pela URL (`?tab=diretrizes`).
- `RadarPnae.tsx`: nova `TabsTrigger value="diretrizes"` + `TabsContent` com `<PnaeGuidelines />`; aba inicial lida de `?tab=` (diretrizes ou oportunidades).
- `useUserPermissions.ts`: nome da permissão → 'Radar PNAE'.
