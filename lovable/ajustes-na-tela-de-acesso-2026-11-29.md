# Ajustes na tela de acesso

## Painel petróleo (esquerda)
Os destaques passam a ser:
- Produtores — Cadastro, produção e entregas em um só lugar.
- Vendas — Catálogo, pedidos e prospecção de clientes.
- Inteligência de mercado — Preços, oportunidades e editais em um painel.
- Emissões de NF — Notas fiscais emitidas direto do sistema.
- Gestão Financeira — Fluxo de caixa, cotas e prestação de contas.

"Hub PNAE" sai da tela de acesso.

## Formulário (direita)
- Sem a moldura do cartão: o formulário fica direto sobre o fundo claro, alinhado à esquerda, com largura de cerca de 380px.
- Cabeçalho: "ENTRAR" em ocre, título "Acesso Cooperativa" maior e uma linha curta "Use seu e-mail e senha cadastrados".
- Campos mais altos (44px), com ícone de e-mail e de cadeado dentro do campo e um botão de olho para mostrar ou ocultar a senha.
- Botão "Entrar" âmbar com 44px de altura.
- Caixa de ajuda mais discreta, logo abaixo do botão.
- Rodapé (versão e "Uma iniciativa do Instituto Meio") preso na parte de baixo da coluna, fora do bloco do formulário.

## Detalhes técnicos
- Só `src/pages/Auth.tsx`: lista de destaques com ícones lucide (Wheat, ShoppingCart, LineChart, FileText, Wallet); remover Card; estado local `showPassword` só para alternar o type do input.
- Login, validação e rotas sem alteração.
