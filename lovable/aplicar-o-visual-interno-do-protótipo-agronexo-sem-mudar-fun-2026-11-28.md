# Aplicar o visual interno do protótipo Agronexo (sem mudar funções)

Usar o `estilo.css` e a estrutura do protótipo (Manual da Marca Instituto Meio 2026) como referência visual para todo o sistema interno e o Hub PNAE. Nenhuma regra, consulta, tela ou fluxo muda: só aparência e organização visual da moldura (menu, barra superior, faixa de título) e dos componentes visuais compartilhados.

## O que o usuário vai ver
- **"L" petróleo**: menu lateral e barra superior em petróleo #134F57; conteúdo em cinza-claro #F2F0EC e cartões brancos; amarelo #F6AA42 só como destaque.
- **Menu lateral**: logo Agronexo negativa (branca) + frase em Sora; cartão da organização ativa ("Coop. Vale Verde · 142 cooperados" vira o nome real da org); itens agrupados com títulos (Produtores, Vendas, Compras, Inteligência de mercado, Cooperativa, Gerencial) quando o menu atual permitir agrupar sem mudar destinos; item ativo com fundo #0F434A e traço amarelo à esquerda; contadores em pílula amarela; assinatura "uma iniciativa do Instituto Meio" no rodapé.
- **Barra superior petróleo**: trilha "Seção / Página", busca escura arredondada (visual; a busca existente, se houver, é mantida), avatar redondo amarelo com iniciais.
- **Faixa de título**: componente `PageBand` petróleo com sobretítulo amarelo, título 32px, descrição e botões; o traço amarelo curvo no canto direito (escondido em telas < 1000px). Aplicado no topo das páginas principais trocando só o cabeçalho visual.
- **Componentes** (via variantes shadcn, sem mudar comportamento):
  - Botões: padrão amarelo com texto petróleo; "outline" branco com texto petróleo e borda clara; na faixa, outline branco translúcido.
  - Cartões/painéis: branco, borda #E3DED5, raio 10px, sem sombra; títulos 18px bold.
  - KPIs: rótulo cinza 13.5px, valor 30px bold com números tabulares, detalhe abaixo.
  - Badges de status no estilo "pílula com bolinha": ok (verde), alerta (amarelo), problema (laranja), marca (petróleo).
  - Abas com sublinhado amarelo de 3px; chips com estado ativo petróleo.
  - Campos: borda clara, raio 8px; foco com contorno amarelo.
  - Tabelas: cabeçalho bold, linhas com borda clara, números tabulares.
- **Tipografia**: Urbanist (400/700) em todo o app, Sora só na frase da marca. Substitui a Outfit colocada antes.
- **Modo escuro**: paleta escura do protótipo (#0B2A2F fundo, #103A40 superfície, links amarelos).

## Paleta completa (tokens)
Nível 1: petróleo #134F57, violeta #A5027D, amarelo #F6AA42 · Nível 2: violeta-esc #660153, verde #1E8568, laranja #EF5D30 · Nível 3: limão #C7F167, verde-água #16B283, ocre #AC6F14 · Neutros: creme #FCEFD2, cinza-texto #3C3C3B, cinza-claro #F2F0EC, linha #E3DED5, muted #6B6A66, band-2 #0F434A, on-band-muted #BFD6D8 · Fundos de status: ok #DDEFE8, warn #FCEFD2, bad #FBE1D8, info #E2EDEE, mut #ECE9E3.

## Passos
1. Tokens em `src/index.css` (claro/escuro) e `tailwind.config.ts`: todas as cores acima, `band`, `band-2`, `on-band`, tons de status, fonte Urbanist/Sora; carregar fontes no `index.html`.
2. `Layout.tsx` e `PnaeLayout.tsx` (e `GestorLayout`): menu lateral petróleo, cartão da organização, grupos, item ativo, contadores existentes, assinatura; barra superior petróleo com trilha/busca/avatar. Mesmos links, permissões e ações.
3. Novo `PageBand` (só apresentação) + traço SVG; aplicar nos cabeçalhos das páginas principais (Cooperados, Produção, Vendas, Financeiro, Estoque, PNAE, Configurações etc.) trocando apenas o bloco de título.
4. Variantes shadcn: `button`, `card`, `badge` (novas variantes ok/warn/bad/brand), `tabs`, `input`, `table`; mapear badges de status já existentes para essas variantes onde a cor é a da marca.
5. Substituir cores fixas (`bg-green-*`, `text-blue-*` etc.) que representam marca/estado por tokens, sem tocar em lógica.
6. Atualizar `.lovable/design.md` e a memória de branding com as regras do manual (30/60/10, Urbanist, amarelo só destaque).
7. Conferir no navegador: /auth, painel principal, uma lista (Cooperados), /pnae, em 1280px e celular.

## Fora do escopo
- `app.js` (dados de exemplo, regras de alocação/cotas/rateio, IA via Claude, importação/exportação) não é copiado: o app atual mantém suas funções e dados.
- Novas telas que existem só no protótipo não são criadas.

## Detalhes técnicos
- Só arquivos de estilo, layout e componentes visuais; nenhuma mudança em hooks, edge functions, banco ou rotas.
- Agrupamento do menu é feito por metadados de apresentação sobre o array de itens já existente; permissões (`user_permissions`) continuam filtrando igual.
