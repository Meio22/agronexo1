# Organizar Configurações e trazer a Automação para dentro

## Como vai ficar
Configurações passa a ter abas no topo:

```text
[ Minha conta ] [ Usuários ] [ Carteirinhas ] [ Automação ]
```

- **Minha conta:** dados do perfil e troca de senha (hoje ficam soltos no alto da página).
- **Usuários:** dentro dela, duas sub-abas, "Internos" e "Externos", com a mesma lista, busca e botões de hoje.
- **Carteirinhas:** sem mudança.
- **Automação:** o conteúdo atual da tela Automação (Instâncias do WhatsApp, Assistente IA, Agente Comercial), igual ao que existe hoje.

As abas Usuários, Carteirinhas e Automação aparecem só para administradores, como já acontece.

## Menu lateral
- O item "Automação" sai do menu. O endereço antigo leva direto para Configurações → Automação, então links salvos continuam funcionando.
- Na página de controle de acesso, quem tinha permissão para "Automação" continua vendo a aba.

## Detalhes técnicos
- `Settings.tsx`: Tabs principal com `?tab=conta|usuarios|carteirinhas|automacao`; sub-Tabs internos/externos.
- Extrair o corpo de `WhatsApp.tsx` para `components/whatsapp/AutomacaoPanel.tsx` e renderizar na aba.
- Rota `/whatsapp` → `Navigate` para `/settings?tab=automacao`; remover item do `Layout.tsx`.
