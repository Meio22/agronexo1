# Instalar Cliente, Cooperado e Gestor como apps separados no celular

## Por que hoje só instala um
- A página sempre começa com o app "Agronexo Gestão", que vale para **todo o site**. O celular lê esse primeiro e passa a achar que qualquer endereço — inclusive /cliente e /app — já pertence ao app instalado.
- O app de cada perfil (Cliente / Cooperado) é trocado depois que a página abre e fica só na memória do navegador. O Android precisa baixar esse arquivo para criar o ícone de verdade e não consegue, então volta a usar o do Gestor.

## O que muda
- Cada link já abre com o app certo desde o primeiro instante: `/<cooperativa>/cliente…` → App do Cliente, `/<cooperativa>/app…` → App do Cooperado, demais endereços → Agronexo Gestão.
- Os arquivos de app de Cliente e Cooperado passam a ser endereços reais (com nome e logo da cooperativa), que o celular consegue baixar.
- Resultado: no mesmo celular dá para instalar os três ícones, cada um abrindo no seu perfil.
- Quem já instalou algum dos apps precisa remover o ícone e instalar de novo (o celular guarda os dados do app no momento da instalação).

## Detalhes técnicos
- Nova edge function pública `app-manifest?slug=&kind=cliente|cooperado` (só leitura de nome/logo/slug da organização, sem dados privados) que devolve o JSON de `buildAppManifest` (lógica pura copiada/compartilhada), com `id`, `start_url`, `scope` absolutos no domínio do app (origem enviada como parâmetro e validada contra lista: agronexo.institutomeio.app.br, *.lovable.app, localhost).
- `index.html`: script inline antes de tudo escolhe o `<link rel="manifest">` pelo caminho (regex `^/[^/]+/(cliente|app)(/|$)`) — Gestor continua com `/manifest.webmanifest`.
- `useDynamicManifest`: deixa de usar blob; só ajusta ícone Apple/título/theme-color.
- Teste Vitest: regra de caminho → tipo de app; conferir no Playwright que `/cooafeto/cliente/login` carrega o manifesto do cliente sem passar pelo do Gestor.
