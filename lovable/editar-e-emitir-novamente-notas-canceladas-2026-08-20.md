# Editar e emitir novamente notas canceladas

## Situação atual

O botão "Editar e emitir novamente" só aparece em notas com status **rejeitada**, **denegada** ou **rascunho**. Notas **canceladas** não têm essa opção.

Observação: o cancelamento está funcionando — a Notaas recebeu o pedido às 16:41 e devolveu "cancelamento enfileirado"; a nota fica em "Processando" até o provedor confirmar. Use "Atualizar status" para ver a mudança para Cancelada.

## O que será feito

1. Incluir o status **cancelada** na lista de notas que podem ser editadas e reemitidas, com o mesmo ícone e ação já existentes.
2. Ajustar o aviso no topo do formulário de reemissão para dizer "Reemissão de nota cancelada" (hoje diz apenas "rejeitada" ou "em rascunho") e mostrar o motivo do cancelamento registrado no lugar do motivo de rejeição.
3. Manter o vínculo entre a nota original e a nova (a original continua no histórico com o selo "Reemitida").

A nova nota é sempre emitida com número novo na sequência fiscal — a nota cancelada permanece cancelada, como exige a legislação.

## Detalhes técnicos

- `src/components/nfe/NFeList.tsx`: adicionar `'cancelada'` ao array de status elegíveis para `onReissueClick`.
- `src/components/nfe/NFeForm.tsx`: no banner de reemissão, tratar `status === 'cancelada'` e exibir `cancellation_reason` quando existir; caso contrário, `xmotivo`.
- Sem mudanças de banco e sem mudanças em edge functions.
