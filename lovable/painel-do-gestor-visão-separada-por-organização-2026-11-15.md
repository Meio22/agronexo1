# Painel do Gestor: visão separada por organização

Hoje o Gestor vê tudo misturado em tabelas gerais. O plano cria uma página própria para cada organização.

## 1. Lista de organizações (`/gestor/cooperativas`)
- Cartões ou linhas com nome, tipo, cidade/UF, status e um resumo do uso do mês (barras pequenas).
- Filtros: tipo (cooperativa, associação, prefeitura), status (ativa/inativa) e "perto do limite".
- Clicar numa organização abre a página dela.

## 2. Página da organização (`/gestor/organizacoes/:id`)
Cabeçalho com nome, logo, status (liga/desliga), links do app e do catálogo para copiar, e o botão "Editar dados".

Abas:
- **Visão geral:** membros, produções, volume, contratos, notas autorizadas no mês e cooperados no app.
- **Uso e limites:** barras de cada serviço (DeepSeek, Linkfy, WhatsApp, Notas, App do cooperado), gráfico dos últimos 6 meses só dessa organização, edição dos limites e últimas chamadas com erro.
- **Usuários:** administradores/usuários da organização, com criar administrador, redefinir senha e ativar/desativar (reaproveita o que já existe em Usuários Master).
- **Dados cadastrais:** CNPJ, endereço, CEP, telefone, e-mail, representante legal e banco, editáveis.

## 3. Painéis gerais
- **Monitoramento** e **Uso das APIs** continuam com a visão de todas, e o nome de cada organização vira link para a página dela.
- Um seletor "Organização" no topo de Uso das APIs permite filtrar uma só.

## Detalhes técnicos
- Nova rota protegida `/gestor/organizacoes/:id` com página `GestorOrganizacao.tsx` (shadcn Tabs, `?tab=`).
- Dados: `organizations` (já liberado ao gestor), `get_api_usage_summary(mes, p_org)` por mês para o gráfico, `api_usage_log` filtrado por org, `get_master_users_for_system_manager` filtrado por org, `manage-master-user` / `create-master-user` para ações.
- Métricas da visão geral: nova RPC `get_org_metrics(p_org)` SECURITY DEFINER restrita a `is_system_manager()`.
- Componentes reaproveitados: `UsageBar`, `LimitsEditor`.
