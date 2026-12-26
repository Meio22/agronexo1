# Plano: Renomear botão "WhatsApp" para "Automação"

## O que será feito
Renomear o item de navegação do sidebar de **WhatsApp** para **Automação**.

## Escopo
- Alterar o `label` do menu lateral em `src/components/Layout.tsx` (linha 85) de `"WhatsApp"` para `"Automação"`.
- Ajustar o título da página `src/pages/WhatsApp.tsx` para refletir a nova nomenclatura, mantendo a consistência visual.

## Fora de escopo
- Não alterar nomes de tabelas, colunas, variáveis internas, funções Edge, hooks (`useWhatsAppConfig`) nem mensagens técnicas de QR Code/instância.
- Não renomear o módulo de Vendas (Inbox, Pedidos WhatsApp, etc.), que continuará exibindo "WhatsApp" em contextos específicos de canais.

## Implementação
1. Abrir `src/components/Layout.tsx`.
2. Localizar o objeto de menu com `path: '/whatsapp'`.
3. Substituir `label: 'WhatsApp'` por `label: 'Automação'`.
4. Abrir `src/pages/WhatsApp.tsx` e atualizar o `<h1>` para "Automação" ou "Automação & WhatsApp".
5. Verificar preview para confirmar que o botão do menu foi renomeado corretamente.
