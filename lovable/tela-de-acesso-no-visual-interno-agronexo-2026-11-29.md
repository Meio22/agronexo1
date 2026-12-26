# Tela de acesso no visual interno Agronexo

Só aparência: login, validação, modos e textos continuam iguais.

## Layout (telas largas)
```text
+----------------------------+-------------------------+
| Painel petróleo (#134F57)  |  Fundo cinza-claro      |
| logo branca + tagline Sora |  Cartão branco 10px     |
| título "Inteligência que   |  título + formulário    |
| conecta a Agricultura      |  botão âmbar            |
| Familiar"                  |  caixa de ajuda         |
| 3 destaques (Produtores,   |                         |
| Vendas, Hub PNAE)          |                         |
| curva âmbar + "Uma         |                         |
| iniciativa do Inst. Meio"  |                         |
+----------------------------+-------------------------+
```
- Proporção 30/60/10: painel petróleo à esquerda, conteúdo claro à direita, âmbar só no botão, eyebrow e curva.
- Celular: painel vira faixa petróleo no topo com logo e curva; cartão abaixo.
- Tela de carregamento com fundo petróleo e spinner âmbar.

## Detalhes técnicos
- Só `src/pages/Auth.tsx` (classes Tailwind com tokens `bg-band`, `text-band-foreground`, `text-band-muted`, `bg-cta`, `font-brand`), `BrandLogo variant="light"` no painel.
- Curva SVG âmbar reaproveitada do `PageBand`.
- Nenhuma mudança em handlers, estados ou rotas.
