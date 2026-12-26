# Desativar a automação da IA por conversa (correção)

## O que foi verificado

- A chave "Automação IA" grava sim no banco: existem 4 conversas com automação desligada em `conversas_whatsapp`.
- O recebimento de mensagens (`whatsapp-webhook-receiver`) já lê esse campo e pula o robô quando está desligado — mas essa checagem tem furos, descritos abaixo.
- O robô em si (`whatsapp-chatbot`) **não** verifica se a automação está desligada; ele responde sempre que é chamado.

Diagnóstico ainda não 100% confirmado (não há logs recentes do webhook disponíveis), por isso o primeiro passo do plano é instrumentar e confirmar antes/durante a correção.

## Furos identificados

1. **Áudios**: quando chega uma atualização de mensagem de áudio (evento `messages_update`), o webhook chama o robô antes de checar a automação — ou seja, áudio continua sendo respondido mesmo com a chave desligada.
2. **Sem trava final no robô**: qualquer outro caminho que chame o robô (reprocessamento, chamada direta, futuras integrações) ignora completamente a chave.
3. **Conversa não encontrada**: se o número chegar com formatação diferente da salva, o webhook não acha a conversa e assume "automação ligada" por padrão.
4. **Visibilidade**: a chave só aparece dentro da conversa aberta; na lista não dá para ver quais conversas estão com IA desligada, o que dá a impressão de que o botão "não pegou".

## Correções

### 1. Trava definitiva dentro do robô
Antes de gerar/enviar qualquer resposta, o `whatsapp-chatbot` consulta a conversa (organização + telefone + tipo de instância) e, se a automação estiver desligada, encerra sem responder e registra o motivo no log. Passa a valer para texto, áudio e mídia, venha a chamada de onde vier.

### 2. Corrigir o caminho de áudio no webhook
Mover a checagem de automação para antes do reprocessamento de áudio pendente, de modo que áudios também respeitem a chave.

### 3. Busca de conversa tolerante ao formato do telefone
Normalizar o telefone (somente dígitos, com e sem o "9" extra / DDI) na busca da conversa, tanto no webhook quanto no robô, para não perder o vínculo por diferença de formatação.

### 4. Feedback e visibilidade na interface
- Mostrar o selo "IA desativada" também na lista de conversas.
- Confirmar a gravação de fato (a atualização passa a retornar a linha alterada); se nada for alterado, exibir erro em vez de sucesso.
- Atualizar o estado da conversa em tempo real, para a chave não voltar ao ligado ao trocar de aba.

### 5. Validação
Depois do deploy: desligar a chave em uma conversa de teste, enviar mensagem de texto e de áudio pelo WhatsApp e conferir nos logs do robô o registro de "automação desligada — resposta bloqueada", sem mensagem de saída no histórico.

## Detalhes técnicos

- `supabase/functions/whatsapp-chatbot/index.ts`: checagem de `conversas_whatsapp.bot_enabled` logo no início do fluxo de resposta (client service_role já disponível).
- `supabase/functions/whatsapp-webhook-receiver/index.ts`: mover leitura de `bot_enabled` para antes do bloco de `messages_update`/duplicados; helper de normalização de telefone.
- `src/components/vendas/ConversasList.tsx`: badge de IA desativada por item.
- `src/components/vendas/ConversaDetalhes.tsx`: `.update(...).select()` para validar a persistência e tratamento de 0 linhas.
- Ambas as funções serão reimplantadas.
