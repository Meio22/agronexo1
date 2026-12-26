# Três apps instaláveis com link próprio: Cliente, Cooperado e Gestor da Cooperativa

Cada perfil terá o seu link de acesso. Ao abrir no celular e tocar em "Adicionar à tela inicial", o ícone instalado abre direto no app daquele perfil, em tela cheia, sem barra do navegador.

## Links de acesso (domínio Agronexo)
- Cliente: `agronexo.institutomeio.app.br/<cooperativa>/cliente/login` → abre o App do Cliente
- Cooperado: `agronexo.institutomeio.app.br/<cooperativa>/app/login` → abre o App do Cooperado
- Gestor da cooperativa: `agronexo.institutomeio.app.br/auth` → abre o sistema da cooperativa

## O que o usuário vê
- Nome no ícone: "Cliente <Cooperativa>", "<Cooperativa>" (cooperado) e "Agronexo Gestão" (gestor).
- Ícone: logo da cooperativa quando houver; senão, o ícone Agronexo.
- Cores Agronexo (petróleo) na barra do celular.
- Um aviso discreto "Instalar app" nas telas de login dos três, com instruções para iPhone (Compartilhar → Adicionar à Tela de Início) e Android (botão de instalar).
- Em Detalhes do Contrato › App do Cliente e em Configurações › App do Cooperado, o link mostrado já é o de instalação (já existe; mantido).

## Fora do escopo
- Funcionar sem internet (offline) — pode ser feito depois, se quiser.
- Publicação nas lojas Apple/Google.

## Detalhes técnicos
- Manifest-only (sem service worker de cache). O `sw-push.js` de notificações continua intacto.
- Generalizar `useDynamicManifest` para `useAppManifest({ kind: 'cliente'|'cooperado'|'gestor', slug, name, logo, color })`, com `id`, `start_url` e `scope` próprios por perfil:
  - cliente: `start_url=/<slug>/cliente`, `scope=/<slug>/cliente/`
  - cooperado: `start_url=/<slug>/app`, `scope=/<slug>/app/` (corrige o atual `/app/<slug>/`, que está invertido)
  - gestor: arquivo estático `public/manifest-gestor.webmanifest`, `start_url=/`, `scope=/`
- Montar o hook em `ClientShell`/layout do cliente, `MemberAppLayout` (já usa) e no layout interno + `/auth`.
- Ícones de fallback: reusar `public/icons/icon-192/512.png` (Agronexo).
- Componente `InstallAppHint` (detecta `beforeinstallprompt`, iOS e modo standalone para se esconder quando já instalado).
- AGENTS.md: uma regra — cada perfil tem manifest próprio com scope separado para instalar apps independentes.
