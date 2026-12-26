# Login mobile — App do Cliente e App do Cooperado

## O que muda (no celular)
- **Topo petróleo com curva âmbar** ocupando ~35% da tela: logo da cooperativa num selo branco arredondado (com iniciais quando o logo não carregar), nome da cooperativa e o nome do app ("App do Cliente" / "App do Cooperado").
- **Formulário em cartão branco** que sobe sobre o topo (cantos arredondados), com título "Entrar" e uma linha de apoio curta.
- **Campos maiores (altura ~52px)** com ícone à esquerda: e-mail (cliente) ou CPF (cooperado) e cadeado na senha; botão de mostrar/ocultar senha; teclado numérico no CPF.
- **Botão Entrar âmbar, largura total**, com estado "Entrando…"; mensagens de erro em caixa laranja logo acima do botão.
- **Rodapé enxuto**: ajuda ("Fale com a sua cooperativa"), aviso "Instalar app no celular" e versão — sem empurrar o botão para fora da tela; respeita a área do teclado e das bordas do iPhone.
- App do Cooperado deixa de usar a cor própria da cooperativa e segue a paleta Agronexo, igual ao Cliente.
- Desktop do Cliente continua como está; no Cooperado o desktop passa a usar o mesmo cartão centralizado.

## Sem mudança
Login, validação, redirecionamentos e regras de acesso continuam iguais.

## Detalhes técnicos
- Novo componente compartilhado `src/components/app/MobileAuthShell.tsx` (topo petróleo + curva SVG + slot do formulário), usado em `src/pages/client/ClientLogin.tsx` e `src/pages/app/AppLogin.tsx`.
- Tokens `band`/`cta` de `index.css`; `h-dvh`, `env(safe-area-inset-*)`.
- Conferir em 390x800 com Playwright nas duas rotas `/cooafeto/cliente/login` e `/cooafeto/app/login`.
