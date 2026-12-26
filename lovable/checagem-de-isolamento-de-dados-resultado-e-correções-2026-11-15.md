# Checagem de isolamento de dados — resultado e correções

## O que está bem
- As tabelas principais das cooperativas (membros, produção, estoque, financeiro, contratos, NF-e, vendas, WhatsApp, Radar, Prospecção) só mostram dados da própria organização.
- Clientes externos só veem o próprio contrato.
- O catálogo público mostra só produtos marcados para o catálogo e só aceita criar pedidos.
- As tabelas novas (limites, uso das APIs, treinamentos) estão protegidas.

## Falhas encontradas

**Grave — Hub PNAE aberto para qualquer pessoa, mesmo sem login.** 11 tabelas aceitam ler, criar, alterar e apagar sem login: tomadas de preço (e itens e respostas), pontos de entrega e seus usuários, matrículas, prefeituras, termos de compromisso, mensagens de homologação, documentos de propostas, itens de entrega e configurações. Quem tiver o endereço do banco consegue ver e mexer nesses dados.

**Alta — Hub PNAE aberto entre organizações.** Propostas, contratos, entregas, documentos, editais e estoque do marketplace PNAE podem ser lidos e alterados por qualquer usuário logado de qualquer cooperativa.

**Média — Marketplace.** `marketplace_offers` e `marketplace_contracts` podem ser lidos e alterados por qualquer usuário logado. Essas tabelas não guardam a qual organização pertencem.

**Média — Exclusão de perfis.** Um administrador antigo (marcado como admin no perfil) consegue apagar perfis de usuários de outras cooperativas.

**Média — Arquivos com link público.** Comprovantes do fluxo de caixa, contratos e participação cooperativa ficam em pastas públicas: quem tiver o link abre o arquivo, sem login.

**Baixa.** Ainda faltam os itens de segurança já conhecidos: funções internas sem proteção, a proteção contra senhas vazadas desligada e a atualização pendente do banco.

## Correções propostas
1. **Hub PNAE:** as telas do Hub passam a ler e gravar só por funções seguras do servidor, que conferem o login do Hub (como já é feito com cooperativas, editais e contratos). Depois disso, todas as tabelas `pnae_*` ficam fechadas para acesso direto. Isso afeta: Tomada de preço, Homologação, Onboarding, Propostas, Contratos e Configurações do Hub, e o cadastro PNAE da cooperativa.
2. **Marketplace:** adicionar a organização a ofertas e contratos, preencher os registros que já existem e limitar o acesso à própria organização.
3. **Perfis:** exclusão só por dono ou administrador da mesma organização.
4. **Arquivos:** tornar privadas as pastas de comprovantes, contratos e participação, e abrir os arquivos com link temporário. Os links antigos guardados passam a ser convertidos na hora de abrir.
5. **Itens antigos:** proteger as 6 funções restantes. Ligar a proteção de senhas vazadas e atualizar o banco ficam com vocês, no painel do banco.

## Detalhes técnicos
- Nova edge `pnae-hub-data` (ações por tabela, valida o token do `PnaeAuthContext` e o papel: prefeitura, cooperativa ou entidade gestora; filtra por `prefeitura_id` ou `cooperativa_id`); substitui os `supabase.from('pnae_*')` diretos em cerca de 10 arquivos. Depois, migration que remove as policies `true` e deixa só `service_role`.
- Para o cadastro PNAE dentro do sistema da cooperativa (`PnaeRegistration`, `CoopTomadaPrecoTab`): policies por `pnae_cooperativas.organization_id` via `user_has_org_access`.
- `marketplace_*`: coluna `organization_id`, backfill e policies com `user_has_org_access`.
- `profiles` DELETE: `has_org_role(organization_id,'admin')`.
- Buckets `cashflow-attachments`, `contracts` e `cooperative-participation` passam a privados; helper `getFileUrl()` que gera URL assinada a partir do caminho salvo (a URL pública antiga é convertida no caminho).
- Ordem: 3 → 2 → 4 → 1 (o item 1 é o maior), testando cada tela do Hub depois da troca.
