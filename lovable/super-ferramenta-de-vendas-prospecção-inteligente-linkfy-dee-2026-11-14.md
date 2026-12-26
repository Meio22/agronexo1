# Super ferramenta de vendas: Prospecção Inteligente (Linkfy + DeepSeek)

Nova aba **"Prospecção IA"** em Vendas, que junta a busca de estabelecimentos da Linkfy com a análise da DeepSeek para achar, pontuar e priorizar clientes.

## O que o usuário vai fazer
1. **Campanha de prospecção:** escolhe tipos de estabelecimento (restaurantes, mercados, hortifrutis, padarias, hotéis, escolas particulares, etc.), cidade/raio no mapa e quais produtos quer vender.
2. **Busca Linkfy:** o sistema busca os estabelecimentos por localização (como hoje) e, para os melhores, faz uma pesquisa web na Linkfy para trazer site, Instagram e avaliações.
3. **Triagem DeepSeek:** cada estabelecimento recebe:
   - nota de 0 a 100 (chance de compra),
   - porte estimado e potencial de compra mensal em R$,
   - quais produtos da cooperativa combinam com ele,
   - motivo da nota em uma frase,
   - mensagem de abordagem personalizada para WhatsApp.
4. **Funil:** cards em colunas — Novo, Qualificado, Contatado, Negociando, Ganho, Perdido — arrastáveis, com filtro por nota, cidade e tipo.
5. **Ação rápida:** botão "Enviar abordagem" pelo WhatsApp comercial já existente; "Gerar proposta" com produtos e preços do catálogo; registro de histórico de contatos.
6. **Painel:** leads por etapa, potencial total em R$, taxa de conversão, melhores tipos de estabelecimento.

## Regras
- Sem duplicatas: o mesmo estabelecimento (telefone ou nome+endereço) não entra duas vezes.
- A IA só sugere produtos que a cooperativa tem cadastrados.
- Contador de créditos Linkfy usados por campanha, com limite definido antes de rodar.
- Leads atuais continuam funcionando e entram no funil.

## Detalhes técnicos
- Nova edge `prospeccao-ia` com ações `buscar` (Linkfy `/api/search/location` + `/api/search/web`), `triar` (DeepSeek `deepseek-chat` via `DEEPSEEK_API_KEY`, JSON estruturado, lotes de 10) e `abordagem`.
- Tabelas com `organization_id` + RLS: `prospeccao_campanhas`, colunas novas em leads existentes (`score`, `potencial_mensal`, `produtos_sugeridos`, `motivo_ia`, `mensagem_ia`, `etapa`, `campanha_id`) e `lead_interacoes`.
- Regras puras (deduplicação, nota mínima, produtos válidos) em `scoring.ts` com testes.
- Componentes em `src/components/vendas/prospeccao/` (Campanha, Funil, Painel, CardLead).
