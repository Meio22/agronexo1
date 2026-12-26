# Página PNAE com duas subpáginas

Juntar as duas páginas que hoje ficam soltas no menu ("Diretrizes PNAE" e "Radar PNAE") em uma única página **PNAE**.

## O que muda para o usuário
- No menu lateral, os itens "Diretrizes PNAE" e "Radar PNAE" viram um só: **PNAE**.
- Ao abrir PNAE, aparecem duas abas no topo: **Diretrizes PNAE** e **Radar PNAE**. O conteúdo de cada uma é exatamente o que existe hoje.
- A aba escolhida fica no endereço, então dá para compartilhar um link direto para o Radar ou para as Diretrizes.
- Links antigos continuam funcionando e levam à aba certa.

## Detalhes técnicos
- Nova página `src/pages/Pnae.tsx` em `/pnae-cooperativa` (o caminho `/pnae` já é do Hub PNAE isolado), com shadcn `Tabs` controladas por `?tab=diretrizes|radar` (padrão: diretrizes), renderizando `PnaeGuidelines` e `RadarPnae` sem envolver `Layout` de novo.
- `/pnae-guidelines` → redireciona para `/pnae-cooperativa?tab=diretrizes`; `/radar-pnae` → `/pnae-cooperativa?tab=radar`.
- `Layout.tsx`: substituir os dois itens por um único "PNAE" (ícone BookOpen); controle de acesso por página passa a usar o novo caminho, mantendo quem já tinha acesso a qualquer uma das duas.
