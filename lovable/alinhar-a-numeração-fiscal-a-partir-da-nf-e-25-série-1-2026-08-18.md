# Alinhar a numeração fiscal a partir da NF-e 25 (série 1)

Referência informada: a numeração real da cooperativa está a partir da **NF-e 25, série 1** — ou seja, a próxima nota a ser emitida deve sair com o número **25** (último autorizado = 24).

Situação verificada no banco (Cooafeto): ambiente **produção**, série **1**, emissão **bloqueada** por rejeição 539, com números locais defasados (1 e 2).

## Passo 1 — Ajustar na Notaas
No projeto fiscal da Cooafeto (Configurações > Série e Numeração):
- Série NF-e: **1**
- Último número emitido: **24** (para a próxima sair como 25)
- Salvar.

Se o campo da Notaas pedir "próximo número" em vez de "último", informar **25**.

## Passo 2 — Confirmar o alinhamento no AgroConecta
Em **NFe > Configuração**, no aviso de sequência bloqueada:
- Série: **1**
- Próximo número: **25**
- Marcar a confirmação e clicar em **Confirmar alinhamento**

Isso registra a auditoria do desbloqueio e libera novas emissões.

## Passo 3 — Ajustar o piso de numeração do sistema
Atualizar na configuração fiscal o piso local (`proximo_numero_nfe`) para **25**, para que o sistema deixe de tratar 11/12 como sequência válida e passe a validar contra a numeração real.

## Passo 4 — Reconciliar as tentativas antigas
Em **NFe > Notas**, sincronizar/encerrar as notas ainda em `processando` e manter as rejeitadas nº 2 apenas como histórico (não têm efeito fiscal e não devem reaproveitar número).

## Passo 5 — Emissão de validação
Emitir a próxima NF-e e conferir na chave de acesso que o número retornado é **25**. Se voltar 539, significa que a Notaas ainda está abaixo do real: repetir o passo 1 com o número correto e reconfirmar.

## Detalhes técnicos
- Desbloqueio via função `nfe-sequencia`, gravando série/próximo número confirmados e os campos de auditoria em `organization_nfe_configs`.
- Piso local: campo `proximo_numero_nfe` = 25 (a Notaas continua sendo a autoridade da numeração; o piso serve para detectar divergência).
- Qualquer novo cStat 539 detectado na emissão, no status ou no webhook volta a travar a emissão automaticamente.
