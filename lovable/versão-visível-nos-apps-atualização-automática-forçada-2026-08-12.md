# Versão visível nos apps + atualização automática forçada

## O que será feito

1. **Versão nos apps**
   - Exibir a versão (hoje `v2.1.0`, vinda do `package.json`) no rodapé do App do Cooperado (layout e tela de login) e do App do Cliente (layout e tela de login), no mesmo padrão discreto já usado na página de login do sistema.

2. **Atualização automática forçada**
   - Um arquivo `version.json` publicado junto com o app guarda a versão/carimbo do build.
   - Um verificador roda ao abrir o app, ao voltar o foco para a aba e a cada 5 minutos, comparando a versão em execução com a publicada.
   - Quando detectar versão nova: limpa os caches do navegador e do service worker e recarrega a página automaticamente (atualização forçada, sem depender do usuário).
   - Para evitar recarregar no meio de um formulário, se houver alteração não salva o app mostra um aviso curto "Nova versão disponível — atualizando..." e recarrega em seguida.
   - O mesmo mecanismo é aplicado ao sistema de gestão, ao App do Cooperado e ao App do Cliente.

3. **Registro de atualizações**
   - Um arquivo de changelog simples lista o que mudou em cada versão; o número da versão exibido nos apps abre esse resumo ao ser tocado.

## Detalhes técnicos

- `public/version.json` gerado/atualizado com `{ version, buildTime }`; buscado com `cache: 'no-store'`.
- Novo hook `src/hooks/useAppUpdater.ts`: compara `APP_VERSION`/buildTime local com o remoto; em divergência chama `caches.keys()` → `caches.delete()`, `registration.update()` no service worker (`sw-push.js`) e `window.location.reload()`.
- Hook montado uma vez em `src/App.tsx` (cobre sistema, `/:slug/app` e `/:slug/cliente`).
- Componente `src/components/AppVersionBadge.tsx` reutilizado em `MemberAppLayout`, `AppLogin`, `ClientPortalLayout` e `ClientLogin`.
- Nenhuma mudança de banco de dados.
