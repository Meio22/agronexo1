# Painel do Gestor: novas cooperativas + controle de uso das APIs

A área do Gestor (`/gestor`) já existe com Monitoramento, Cooperativas (cadastro simples) e Usuários master. O plano amplia essas telas.

## 1. Cadastro completo de cooperativa (`/gestor/cooperativas`)
Assistente em 3 passos:
1. **Dados da cooperativa:** nome, tipo (cooperativa/associação/prefeitura), CNPJ, endereço, município/UF, telefone, e-mail, endereço no link (ex.: `/cooafeto/app`), logo.
2. **Administrador:** nome, e-mail e senha inicial do usuário master (dono da cooperativa).
3. **Módulos e limites:** liga/desliga DeepSeek, Linkfy, WhatsApp (Uazapi), NF-e (Notaas) e App do cooperado, com limite mensal de cada um.

Ao concluir, tudo é criado de uma vez; se algo falhar, nada fica pela metade. A lista mostra cada cooperativa com status, link do app e do catálogo, e uso do mês.

## 2. Painel de uso das APIs (nova aba `/gestor/uso-apis`)
Cartões por serviço e tabela por cooperativa, filtráveis por mês:

| Serviço | O que é contado | Limite mensal |
|---|---|---|
| DeepSeek | chamadas e tokens (triagem de leads) | nº de chamadas |
| Linkfy | créditos gastos (prospecção, Radar PNAE) | créditos |
| Uazapi | mensagens enviadas e instâncias | mensagens / instâncias |
| Notaas | notas emitidas (autorizadas, rejeitadas, canceladas) | notas |
| App do cooperado | cooperados com acesso cadastrado / ativos | nº de cooperados |

- Barra de uso (verde, amarelo a 80%, vermelho a 100%).
- Ao atingir o limite, a função é bloqueada com mensagem clara para a cooperativa ("Limite mensal de X atingido, fale com o gestor"); o gestor pode aumentar o limite ou marcar "sem limite".
- Gráfico de uso dos últimos 6 meses e lista das últimas chamadas com erro.

## 3. Na cooperativa
Em Configurações, o administrador vê (só leitura) o uso do mês e os limites do seu plano.

## Detalhes técnicos
- Novas tabelas: `organization_api_limits` (org, serviço, limite mensal, habilitado) e `api_usage_log` (org, serviço, ação, quantidade, sucesso, criado_em), com RLS: gestor vê tudo, admin da org vê o seu; escrita só via service_role. GRANTs incluídos.
- Função `_shared/usage.ts` usada pelas edge functions: `checkLimit(org, servico)` antes da chamada e `logUsage(...)` depois. Aplicar em `prospeccao-ia`, `linkfy-prospeccao`, `radar-pnae` (Linkfy), funções de envio Uazapi e emissão Notaas.
- App do cooperado e Notaas também contados direto das tabelas existentes (`members` com acesso, `nfe_documents`), para histórico anterior ao log.
- Nova edge `gestor-create-organization` (valida gestor, cria org + usuário master + `user_organizations` owner + limites, desfaz em erro).
- RPC `get_api_usage_summary(mes)` SECURITY DEFINER restrita a `is_system_manager()`.
- Regra pura de limite (percentual, bloqueio, "sem limite") com testes Deno.
