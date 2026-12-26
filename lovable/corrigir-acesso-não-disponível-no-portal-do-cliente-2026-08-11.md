# Corrigir "Acesso não disponível" no Portal do Cliente

## O que está acontecendo

O acesso do cliente foi criado corretamente: existe o vínculo ativo entre o usuário `david.caio2024@gmail.com` e o contrato "PNAE - Darcinópolis COOAFETO" (verificado no banco).

O problema é de permissão de leitura: o portal consegue ler o vínculo, mas **não consegue ler o contrato em si**. As regras de segurança da tabela de contratos só liberam leitura para usuários que pertencem à cooperativa. O cliente externo não pertence — então o contrato volta vazio e a tela mostra "Sua conta não está vinculada a nenhum contrato ativo".

O mesmo bloqueio afeta as outras telas do portal (produtos do contrato, pontos de entrega e estoque disponível), que ficariam vazias mesmo depois de o login passar.

## Correção

Criar políticas de leitura específicas para o cliente externo, sempre limitadas ao contrato ao qual ele está vinculado (função já existente `get_user_contract`):

- **contracts**: ler apenas o próprio contrato.
- **contract_products**: ler apenas os produtos do próprio contrato.
- **delivery_points**: ler apenas os pontos de entrega da cooperativa dona do seu contrato (necessário para solicitar entregas).
- **stock_items**: ler apenas itens de estoque da cooperativa dona do seu contrato (usado para mostrar disponibilidade).

Nenhuma política existente é removida ou afrouxada; não há acesso de escrita novo, e nada fica visível para usuários anônimos.

## Detalhes técnicos

Migração SQL adicionando políticas `SELECT` para o papel `authenticated`:

```sql
-- contracts
USING (id = public.get_user_contract(auth.uid()))

-- contract_products
USING (contract_id = public.get_user_contract(auth.uid()))

-- delivery_points / stock_items
USING (organization_id = (
  SELECT c.organization_id FROM public.contracts c
  WHERE c.id = public.get_user_contract(auth.uid())
))
```

`get_user_contract` é `SECURITY DEFINER` e já resolve o contrato ativo do usuário, evitando recursão de RLS.

## Verificação

Após aplicar, entrar em `/cooafeto/cliente` com a conta do cliente e confirmar: dashboard do contrato carrega, produtos e saldos aparecem, e a tela de nova solicitação lista os pontos de entrega.
