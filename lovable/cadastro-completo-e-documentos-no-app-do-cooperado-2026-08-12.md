# Cadastro completo e documentos no App do Cooperado

O cooperado passa a poder preencher/atualizar seu cadastro completo pelo app e enviar documentos para a cooperativa. Toda alteração de dados fica **pendente de aprovação** de um administrador no sistema de gestão.

## Experiência do cooperado

Nova seção **"Meu Cadastro"** (acessível pelo Perfil e pelos acessos rápidos), organizada em blocos colapsáveis:

1. **Dados pessoais e contato** — nome, CPF, RG, nascimento, nome da mãe, estado civil, telefone, WhatsApp, e-mail, CAF/DAP.
2. **Endereço** — CEP (com preenchimento automático via ViaCEP), rua, número, bairro, cidade, UF.
3. **Dados bancários e PIX** — banco, agência, conta, tipo de conta, titular, chave PIX e tipo da chave.
4. **Família e terra** — cônjuge, dependentes (adicionar/remover) e informações da propriedade (área produtiva, localização, tipo de posse, matrícula).

Comportamento:
- Os campos vêm preenchidos com os dados atuais do cadastro.
- Ao salvar, o app envia uma **solicitação de atualização** e mostra o aviso "Enviado para análise da cooperativa". Os campos alterados aparecem marcados como "aguardando aprovação" até a decisão.
- Enquanto houver solicitação pendente, o cooperado pode editar novamente (substitui a anterior) ou cancelar.

**Documentos**: a tela "Meus Documentos" ganha botão **Enviar documento**, com escolha do tipo (CPF, RG, comprovante de residência, certidão de nascimento, título de propriedade, DAP/CAF, CAR, ITR, outros), seleção do arquivo (PDF ou imagem, até 10 MB) e envio direto. O documento entra na lista com status "pendente" para a cooperativa validar. O cooperado pode substituir/remover documentos que ainda estejam pendentes.

## Experiência do administrador

- Nova aba/seção **"Atualizações pendentes"** na página de Membros, listando as solicitações com: cooperado, data, e comparativo lado a lado "valor atual → valor solicitado" por campo.
- Ações: **Aprovar tudo**, **Aprovar campos selecionados** ou **Recusar** (com motivo opcional).
- Ao aprovar, os dados são gravados no cadastro do membro (incluindo cônjuge, dependentes e informações de terra) e o cooperado recebe uma notificação no app; ao recusar, também é notificado com o motivo.
- Badge com o número de solicitações pendentes no menu de Membros.

## Detalhes técnicos

**Banco**
- Nova tabela `public.member_profile_updates`: `member_id`, `organization_id`, `payload jsonb` (campos propostos de members + spouse + dependents + land), `status` (`pendente`/`aprovado`/`recusado`), `reviewed_by`, `reviewed_at`, `review_notes`, timestamps. GRANTs para `authenticated`/`service_role` + RLS por organização (leitura/decisão apenas por membros da organização); o app do cooperado grava via edge function com `service_role`.
- `member_documents`: usar a coluna de status existente (`pendente` como padrão nos envios do app) e `uploaded_by_member boolean default false` se ainda não existir.

**Edge function `member-app-api`** (novos endpoints, autenticados pelo token do cooperado):
- `profile` GET — retorna dados atuais do membro + cônjuge + dependentes + terra + solicitação pendente.
- `profile` POST — cria/substitui a solicitação pendente; validação com Zod (tamanhos, formato de CPF/CEP/e-mail), CPF/e-mail vazios convertidos para `null`.
- `profile` DELETE — cancela a solicitação pendente.
- `documents` POST — recebe arquivo em base64, valida tipo (pdf/jpg/png/webp) e tamanho (10 MB), grava em `member-documents/{memberId}/...` e insere em `member_documents` com status pendente.
- `documents` DELETE — remove documento pendente enviado pelo próprio cooperado (arquivo + registro).

**Frontend**
- Nova página `src/pages/app/AppCadastro.tsx` + rota `/:slug/app/cadastro`, link no `AppPerfil` e nos acessos rápidos do layout.
- `src/pages/app/AppDocumentos.tsx`: diálogo de upload, indicação de status e exclusão de pendentes.
- Novo componente `src/components/members/PendingProfileUpdates.tsx` usado em `src/pages/Members.tsx` para revisão/aprovação (consulta e atualização via cliente Supabase, respeitando RLS por organização).
