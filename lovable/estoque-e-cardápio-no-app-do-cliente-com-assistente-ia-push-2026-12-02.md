# Estoque e Cardápio no App do Cliente (com assistente IA, push e alerta sonoro)

## O que o cliente passa a ter
Nova aba **Estoque** (e **Cardápio**) no App do Cliente, só com os produtos do contrato em vigência.

### Estoque
- **Entradas automáticas:** cada entrega recebida (pedido do app entregue ou entrega registrada pela cooperativa) vira entrada no estoque, com data. O cliente confirma o recebimento e pode ajustar a quantidade real recebida (ex.: perdas).
- **Saídas:** baixa manual (uso, perda/descarte) ou automática ao marcar um dia do cardápio como "servido".
- **Visão por produto:** saldo atual, consumo médio por dia, **dias de cobertura** ("dá para 4 dias") e validade estimada dos perecíveis.
- **Histórico** de entradas e saídas.

### Cardápio
- Calendário semanal: para cada dia, refeições com os produtos e a quantidade por pessoa + nº de pessoas atendidas.
- O sistema calcula o que cada dia vai consumir e compara com o estoque e com o saldo do contrato.
- Ao marcar o dia como **servido**, dá baixa no estoque.

### Assistente (DeepSeek)
- Chat dentro do app: "monte o cardápio da próxima semana para 120 alunos com o que tenho", "o que vai faltar até sexta?", "o que vence primeiro?".
- O assistente só pode usar produtos do contrato e quantidades do estoque/saldo reais; as sugestões aparecem como rascunho de cardápio que o cliente aprova.
- Também sugere o próximo pedido de entrega (respeitando o saldo do contrato), abrindo "Solicitar entrega" já preenchido.

### Avisos
- **Push no celular** (app do cliente instalado): estoque abaixo do mínimo, cobertura menor que 3 dias para o cardápio planejado, produto perto de vencer, entrega a caminho/entregue.
- **Alerta sonoro** dentro do app quando chega um aviso novo (com opção de silenciar).
- Central de avisos com marcar como lido.
- Verificação diária automática (1 vez por dia, de manhã) + na hora em que o estoque muda.

## Regras
- Cliente só vê e mexe no estoque e cardápio do próprio contrato, enquanto em vigência.
- A cooperativa pode ver (somente leitura) o estoque do cliente no contrato — útil para planejar entregas.
- Estoque nunca fica negativo; saída maior que o saldo é bloqueada.

## Detalhes técnicos
- Tabelas novas (com GRANT + RLS por `get_user_contract(auth.uid())`; leitura para membros da org): `client_stock_movements` (contract_product_id, tipo entrada/saida/ajuste, quantidade, origem: entrega/cardapio/manual/perda, ref id, data, validade), `client_stock_settings` (mínimo, dias de validade por produto), `client_menus` (data, refeição, pessoas, status planejado/servido), `client_menu_items` (contract_product_id, qtd por pessoa), `client_push_tokens`, `client_notifications`.
- Saldo por view/RPC `get_my_client_stock()`; baixa de cardápio via RPC SECURITY DEFINER que valida saldo.
- Regras puras em `src/lib/clientStock.ts` (saldo, consumo médio, dias de cobertura, necessidade do cardápio, quais alertas disparar) com testes Vitest.
- Edge `client-assistant`: valida JWT, carrega contrato/estoque/cardápio, chama DeepSeek (`DEEPSEEK_API_KEY` já existe) com saída JSON; resultado filtrado no servidor para só produtos do contrato e quantidades possíveis; consumo registrado em `api_usage_log` via `_shared/usage.ts`.
- Edge `client-alerts`: calcula alertas e envia push reaproveitando o envio VAPID do `send-push` (extraído para `_shared/webpush.ts`); pg_cron 1x/dia.
- Push: permissão pedida no app do cliente, registro no `sw-push.js` existente com escopo do app do cliente. Som: `public/sounds/alerta.mp3` tocado ao chegar notificação (realtime em `client_notifications`).
- Telas: `ClientStock.tsx`, `ClientMenu.tsx`, `ClientAssistant.tsx`, sino de avisos no topo; item novo no menu inferior.

## Fora desta etapa (ideias)
- Importar cardápio da nutricionista em PDF/planilha.
- Relatório de desperdício por mês.
