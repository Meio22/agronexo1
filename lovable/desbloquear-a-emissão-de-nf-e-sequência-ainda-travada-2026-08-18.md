# Desbloquear a emissão de NF-e (sequência ainda travada)

Estado verificado agora no banco (Cooafeto): ambiente `producao`, série `1`, piso local `próximo = 25` / `último = 24`, e `sequencia_nfe_bloqueada = true`, sem nenhuma confirmação de alinhamento registrada (`sequencia_nfe_desbloqueada_em` vazio).

Ou seja: o erro que aparece na tela de emissão não é uma nova rejeição da Notaas — é o bloqueio local, que continua ativo porque o alinhamento ainda não foi confirmado.

## O que fazer

1. **Na Notaas** (projeto fiscal da Cooafeto > Configurações > Série e Numeração)
   - Série NF-e: **1**
   - Último número emitido: **24** (se o campo pedir "próximo número", informe **25**)
   - Salvar.

2. **No AgroConecta** — NFe > Configuração
   - No aviso vermelho de sequência bloqueada, informe série **1** e próximo número **25**
   - Clique em **Confirmar alinhamento** (isso grava a auditoria e libera a emissão).

3. **Emitir uma nota de validação**
   - Conferir na chave de acesso que o número retornado é **25**.
   - Se voltar cStat 539, a Notaas ainda está com numeração abaixo da real: subir o último número na Notaas e repetir o passo 2.

## Detalhes técnicos

- O bloqueio é lido de `organization_nfe_configs.sequencia_nfe_bloqueada`; a emissão em `nfe-emissao` recusa antes de chamar o provedor enquanto for `true`.
- O botão "Confirmar alinhamento" chama a função `nfe-sequencia`, que grava série/próximo número confirmados, `sequencia_nfe_desbloqueada_em/_por` e zera o bloqueio.
- Qualquer novo 539 detectado na emissão, no status ou no webhook volta a travar automaticamente.

Nenhuma alteração de código é necessária para este passo — se você preferir, posso em vez disso destravar diretamente pelo banco (série 1, próximo 25), mas só depois que a Notaas estiver ajustada, senão o 539 volta na primeira emissão.
