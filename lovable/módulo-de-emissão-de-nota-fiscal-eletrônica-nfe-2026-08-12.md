# Módulo de Emissão de Nota Fiscal Eletrônica (NFe)

## Contexto
O sistema AgroConecta/CooperGestão não possui hoje nenhuma tabela ou fluxo de emissão de Nota Fiscal. O módulo será construído do zero, centralizado na cooperativa, para emissão de **NFe de produtos** (modelo 55), integrando-se às vendas avulsas, ao catálogo online e aos contratos PNAE/PAA.

## Objetivo
Permitir que usuários autorizados da cooperativa emitam NFe de produtos, acompanhem o status fiscal, reimprimam DANFe e cancelem notas quando permitido, tudo dentro do sistema de gestão multi-tenant.

## Decisões de Arquitetura

### Tipo de documento
- NFe (Nota Fiscal Eletrônica de produtos), modelo 55.
- Não incluir NFSe nem NFCe nesta primeira versão.

### Emissor
- A cooperativa emite em nome próprio (CNPJ da organização).
- Cada nota carrega o `organization_id` da cooperativa para controle multi-tenant e RLS.
- O certificado digital A1/A3 da cooperativa fica armazenado de forma segura (secret/secrets) e é informado no momento da configuração do provedor.

### Provedor de API recomendado
**Opção principal: Focus NFe**
- API REST bem documentada, homologada em todos os estados.
- Suporta emissão síncrona e assíncrona, consulta, cancelamento e DANFe em PDF.
- Pagamento por nota emitida, sem custo fixo alto.
- Webhooks para atualização de status.

**Opção alternativa: WebmaniaBR**
- Mais simples e rápida de integrar, ótima para MVP.
- Menos recursos de log/auditoria em comparação à Focus.

**Escopo do plano:** Implementar a integração com a Focus NFe. A arquitetura deixa porta aberta para trocar de provedor por configuração (guardar `provider` e `provider_config` na organização).

### Integração
- Supabase Edge Function `nfe-emissao` (responsável por chamar a API da Focus NFe com `service_role_key`).
- Tabela `nfe_documents` para persistir rascunhos, envios e status.
- Tabela `nfe_document_items` para itens da nota (produtos, quantidades, valores, impostos simplificados).
- Tabela `organization_nfe_configs` para armazenar CNPJ, IE, certificado, série, ambiente (homologação/produção) e credenciais do provedor.
- Integração com catálogo, pedidos WhatsApp e contratos por referência (ex: `source_id`, `source_type`).

## Modelo de Dados (Supabase)

1. `organization_nfe_configs`
   - `organization_id` (FK, PK), `cnpj`, `ie`, `razao_social`, `nome_fantasia`, `endereco`, `municipio`, `uf`, `cep`, `certificado_base64`, `certificado_senha`, `ambiente`, `provider`, `provider_config` (jsonb), `ultima_nfe_numero`, `serie`, `created_at`, `updated_at`.

2. `nfe_documents`
   - `id` (uuid, PK), `organization_id`, `status` (enum: `rascunho`, `enviada`, `autorizada`, `rejeitada`, `cancelada`, `denegada`), `natureza_operacao`, `numero`, `serie`, `chave_acesso`, `protocolo`, `data_emissao`, `data_saida`, `tipo_operacao` (saida/entrada), `finalidade` (normal/complementar/ajuste/devolucao), `destinatario` (jsonb: CPF/CNPJ, nome, endereco), `total_value`, `icms_total`, `pis_total`, `cofins_total`, `provider`, `provider_request_id`, `provider_response` (jsonb), `source_type` (ex: `venda_avulsa`, `pedido_catalogo`, `contrato_pnae`), `source_id` (uuid), `xml_url`, `danfe_url`, `cancellation_reason`, `cancelamento_protocolo`, `created_at`, `updated_at`, `created_by` (profile FK).

3. `nfe_document_items`
   - `id`, `nfe_document_id` (FK), `product_id` (FK opcional), `codigo`, `descricao`, `ncm`, `cfop`, `unidade`, `quantidade`, `valor_unitario`, `valor_total`, `impostos` (jsonb: icms, pis, cofins, ipi simplificados), `created_at`, `updated_at`.

4. `nfe_webhook_logs` (opcional para auditoria)
   - `id`, `organization_id`, `provider`, `event_type`, `payload` (jsonb), `processed_at`.

## Regras de Acesso (RLS)
- `organization_nfe_configs`: acesso restrito a `owner`/`admin`/`manager` da organização.
- `nfe_documents` e `nfe_document_items`: leitura para usuários da organização (`organization_id`), criação/edição para `owner`/`admin`/`manager`, cancelamento apenas para `owner`/`admin`.
- `service_role` para Edge Functions.

## Fluxos de Uso

### Configuração da cooperativa
1. Admin acessa "Configurações > Nota Fiscal".
2. Informa CNPJ, IE, endereço, série e ambiente.
3. Faz upload do certificado digital A1 e senha (armazenados via secret/criptografia no banco, acessíveis apenas pelo Edge Function).
4. Informa token da Focus NFe.
5. Salva configuração (tabela + secret `FOCUS_NFE_TOKEN`).

### Emissão de NFe
1. Usuário acessa novo módulo "Notas Fiscais" no menu.
2. Cria nova NFe manualmente ou a partir de uma origem:
   - **Venda avulsa**: vincula a `cash_inflows` (fluxo de caixa).
   - **Catálogo online**: vincula a `pedidos_catalogo`.
   - **Contrato PNAE/PAA**: vincula a `pnae_entregas`/`contracts`.
3. Sistema pré-preenche destinatário e itens.
4. Usuário revisa impostos, CFOP, NCM e finalidade.
5. Clica em "Emitir".
6. Edge Function `nfe-emissao` monta o payload Focus e envia.
7. Polling/retorno síncrono: status atualizado para `autorizada`/`rejeitada`.
8. Sistema exibe DANFe para download e opção de envio por e-mail/WhatsApp.

### Cancelamento
1. Usuário abre NFe autorizada com menos de 24h (regra SEFAZ).
2. Informa justificativa (mínimo 15 caracteres).
3. Edge Function envia cancelamento para Focus.
4. Status atualizado para `cancelada` e XML de cancelamento armazenado.

### Inutilização de numeração
- Fora do escopo inicial (baixa prioridade).

## Webhook de retorno
- Edge Function `nfe-webhook` recebe eventos da Focus NFe.
- Atualiza `status`, `chave_acesso`, `protocolo`, `xml_url`, `danfe_url` em `nfe_documents`.
- Dispara notificação para o usuário que criou a nota.

## Interface (UI)
- Nova página `/nfe` no sistema de gestão, dentro da organização ativa.
- Sub-páginas/tabs:
  - **Dashboard**: total de notas emitidas por período, valor, status.
  - **Notas**: lista com filtros (status, destinatário, período, origem).
  - **Emitir**: wizard de emissão (dados, itens, impostos, revisão).
  - **Configuração**: só visível para admin.
- Cards de resumo na dashboard: notas autorizadas, pendentes, rejeitadas, valor total do mês.
- Integração com módulo de **Vendas** (botão "Emitir NFe" nos pedidos do catálogo e WhatsApp).
- Integração com **Contratos** (botão "Emitir NFe" nas entregas PNAE/PAA).

## Integração com módulos existentes

### Financeiro (fluxo de caixa)
- Quando uma NFe é autorizada, criar automaticamente um `cash_inflows` vinculado ao destinatário e valor da nota.
- Campo `nfe_document_id` adicionado em `cash_inflows` para rastreabilidade.

### Catálogo online
- Botão "Emitir NFe" no pedido `pedidos_catalogo`.
- Pré-preenche destinatário a partir dos dados do checkout.

### Contratos PNAE/PAA
- Botão "Emitir NFe" na entrega (`pnae_entregas`/`production_delivery`).
- Destinatário: prefeitura/entidade contratante (`government_entities`/`pnae_prefeituras`).
- Itens: produtos entregues naquele lote.

### Estoque
- Ao autorizar NFe de saída, criar saída de estoque (`stock_movements`) para os produtos vinculados, quando houver `store_product_id`.

## Segurança e Compliance
- Nunca expor certificado digital ou token da Focus no frontend.
- Usar Edge Function com `service_role_key` para chamadas ao provedor.
- Criptografar campos sensíveis na tabela (`certificado_base64`, `certificado_senha`) usando `pgcrypto` ou secrets.
- Logs de auditoria para todas as ações de emissão/cancelamento.
- Limitar acesso por role (owner/admin/manager).
- Ambiente de homologação como padrão até a cooperativa habilitar produção.

## Implementação Técnica

### Backend
1. Migration criando `organization_nfe_configs`, `nfe_documents`, `nfe_document_items`, `nfe_webhook_logs` com RLS e GRANTS.
2. Edge Function `nfe-emissao`:
   - Valida input com Zod.
   - Verifica role do usuário.
   - Busca config da organização.
   - Monta payload Focus NFe.
   - Envia e interpreta resposta.
   - Salva em `nfe_documents`.
3. Edge Function `nfe-webhook`:
   - Recebe POST da Focus.
   - Valida assinatura/segredo (se houver).
   - Atualiza status e arquivos.
4. Edge Function `nfe-cancel` para cancelamento.
5. Triggers para atualização automática de `updated_at`.

### Frontend
1. Página `src/pages/NFe.tsx` com tabs.
2. Componentes:
   - `NFeDashboard.tsx`
   - `NFeList.tsx`
   - `NFeForm.tsx` (wizard)
   - `NFeConfig.tsx`
   - `NFeStatusBadge.tsx`
3. Hooks:
   - `useNFeDocuments.ts`
   - `useNFeConfig.ts`
4. Rotas em `src/App.tsx`.

## Dependências Externas
- Conta ativa na **Focus NFe** (ou Webmania) com token de produção/homologação.
- Certificado digital A1 válido para o CNPJ da cooperativa.
- Liberação de CORS e webhook na Focus NFe para o endpoint do Supabase.

## Cronograma Sugerido (fases)
1. **Fase 1 — Configuração e modelo de dados**: tabelas, configuração e secrets.
2. **Fase 2 — Emissão manual**: wizard simples, integração com Focus, status básico.
3. **Fase 3 — Integrações**: catálogo, contratos, financeiro e estoque.
4. **Fase 4 — Cancelamento, DANFe e dashboard**: relatórios, webhook e auditoria.

## Riscos e Considerações
- A SEFAZ pode rejeitar notas por erros de cadastro, CFOP ou NCM. É necessário validar campos obrigatórios antes de enviar.
- Certificados digitais expiram; precisamos de alerta de vencimento.
- Custo por nota: a Focus cobra por nota autorizada. Avaliar créditos pré-pagos.
- Notas para PNAE/PAA podem exigir CFOP específicos e informações adicionais no campo `infAdFisco`/`infCpl`; devemos deixar campos livres para observações fiscais.
