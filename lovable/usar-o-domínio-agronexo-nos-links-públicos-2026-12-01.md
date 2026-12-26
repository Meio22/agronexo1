# Usar o domínio Agronexo nos links públicos

Hoje os links compartilhados (App do Cliente, App do Cooperado, catálogo e o link do catálogo enviado pelo WhatsApp) são montados com o domínio antigo `coopergestao.institutomeio.app.br`. O domínio ativo do projeto é `agronexo.institutomeio.app.br`.

## O que muda
- O link do App do Cliente passa a ser `https://agronexo.institutomeio.app.br/<cooperativa>/cliente/login` (ex.: `/cooafeto/cliente/login`).
- O mesmo vale para o App do Cooperado, o link do catálogo e o link do catálogo que o robô do WhatsApp envia.
- Links antigos já enviados só continuam funcionando se o domínio antigo seguir conectado ao projeto; isso não muda aqui.

## Detalhes técnicos
- `src/lib/appUrl.ts`: `APEX_DOMAIN = "agronexo.institutomeio.app.br"` (usado por `buildPublicClientUrl`, `buildPublicAppUrl`, `AppOrgNotFound`, `ContractClientAppTab`, `AppCooperadoSettingsTab`).
- `src/components/vendas/CatalogoConfigTab.tsx`: trocar o domínio fixo por `` `https://${APEX_DOMAIN}/...` ``.
- `supabase/functions/whatsapp-chatbot/index.ts`: trocar o domínio fixo do `catalogUrl` e reimplantar a função.
- `send-push`: o remetente padrão `mailto:contato@coopergestao.app` só vale sem o secret `VAPID_SUBJECT`; manter.
- Registrar no AGENTS.md: domínio público vem só de `APEX_DOMAIN`.
