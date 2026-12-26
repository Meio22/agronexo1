# Migração do módulo fiscal para a Notaas (NF-e, NFC-e e NFS-e)

## Objetivo
Substituir a integração atual (Focus NFe) pela API da Notaas (`https://platform.notaas.com.br/api/v1`, header `x-api-key`) e ampliar o módulo para emitir três tipos de documento: NF-e (modelo 55), NFC-e (modelo 65) e NFS-e (serviços).

## O que muda para o usuário

- A página **Nota Fiscal** passa a ter um seletor de tipo de documento na emissão: **NF-e**, **NFC-e** e **NFS-e**.
- A lista de notas mostra o tipo, o número, a chave de acesso, o status e botões para baixar **DANFE/PDF** e **XML**.
- Como a Notaas é assíncrona, ao emitir a nota entra como "Processando" e o status é atualizado sozinho (webhook + verificação automática) até ficar "Autorizada" ou "Rejeitada", exibindo a mensagem oficial da SEFAZ/prefeitura em caso de rejeição.
- Cancelamento continua na tela de detalhes, com justificativa (mínimo 15 caracteres).
- Nova ação **Carta de Correção (CC-e)** para NF-e já autorizada.
- Tela de **Configuração** reorganizada em três blocos: dados do emitente, parâmetros NF-e/NFC-e (CRT, série, CSC para NFC-e, CFOP/CST/CSOSN padrão) e parâmetros NFS-e (código do serviço LC 116, alíquota ISS, ISS retido).

## Escopo técnico

### Banco de dados (migration)
- `organization_nfe_configs`: adicionar `crt`, `serie_nfce`, `nfce_csc_id`, `nfce_csc_token`, `regime_tributario`, `cfop_padrao`, `cst_padrao`, `csosn_padrao`, `nfse_codigo_servico`, `nfse_aliquota_iss`, `nfse_iss_retido`, `nfse_codigo_municipal`. `provider` passa a ter default `notaas`.
- `nfe_documents`: adicionar `tipo_documento_fiscal` (`nfe` | `nfce` | `nfse`), `modelo`, `provider_invoice_id`, `pdf_url`, `xml_url`, `cstat`, `xmotivo`, `correcao_texto`, `correcao_enviada_em`.
- Enum `nfe_status`: incluir `processando` (mapeado de `queued`/`processing`).
- Grants e políticas RLS seguem o padrão atual (leitura por organização, escrita para owner/admin/manager).

### Edge Functions
- `nfe-emissao`: reescrita para a Notaas.
  - NF-e/NFC-e → `POST /nfe/emitir` com `modelo`, `naturezaOperacao`, `dest`, `items[]` (ncm, cfop, cst ou csosn conforme CRT), `pagamentos[]`, `presencaComprador`, `indicadorIntermediador`.
  - NFS-e → `POST /emitir` com `tomador`, `servico`, `valores`, `competencia`, `referencia`.
  - Salva `provider_invoice_id` e status `processando` (202).
- `nfe-cancel`: `POST /nfe/cancelar` (modelo 55/65) e `POST /cancelar` (NFS-e).
- `nfe-webhook`: passa a tratar eventos Notaas (`nfse.issued`, `nfse.error`, `nfse.cancelled`, `nfse.documents_ready`, equivalentes NF-e), com validação HMAC opcional (`X-Notaas-Signature`) e tolerância a campos desconhecidos.
- `nfe-status` (nova): consulta `GET /nfe/invoices/{id}/status` ou `GET /invoices/{id}/status` para polling manual/fallback quando o webhook não chegar.
- `nfe-documento` (nova): proxy autenticado para DANFE/PDF e XML, já que esses endpoints exigem `x-api-key` no servidor.
- `nfe-correcao` (nova): `POST /nfe/invoices/{id}/correcao`.
- Todas validam sessão, vínculo com a organização e papel mínimo `manager`, e repassam status/corpo de erro do provedor.

### Frontend
- `NFeForm`: seletor de tipo; campos condicionais (itens/NCM/CFOP/pagamentos para NF-e/NFC-e; descrição, código de serviço, ISS para NFS-e); validação antes do envio.
- `NFeList` / `NFeDashboard`: coluna de tipo, badges de `processando`, botões PDF/XML via função proxy, ação de CC-e.
- `NFeConfig`: novos campos descritos acima; remoção dos campos exclusivos da Focus.
- `useNFeDocuments`: adiciona `checkStatus`, `enviarCorrecao` e polling leve para notas em `processando`.

### Segredos
- Guardar `NOTAAS_API_KEY` como secret de backend (o campo de token no `provider_config` deixa de ser usado).

## Fora do escopo agora
Inutilização de numeração, lotes (`/emitir/batch`), combustíveis/ANP, exportação de serviços e grupo IBS/CBS — a estrutura fica preparada, mas não terá interface nesta etapa.
