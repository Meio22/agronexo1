# Corrigir definitivamente a duplicidade 539 da NF-e

## Diagnóstico confirmado

- A Notaas está emitindo em **produção** (`tpAmb: 1`) e reutilizando a **NF-e nº 2, série 1**, já autorizada anteriormente com outra chave. A imagem e os retornos persistidos confirmam o conflito.
- Os números locais 6, 7, 10, 11 e 12 não controlam a sequência da Notaas. Nas rejeições, a chave efetivamente gerada pelo provedor contém o número 2.
- A configuração local da Cooafeto está como **homologação**, mas o projeto fiscal da Notaas opera em produção. Como a trava atual só é aplicada quando o campo local diz “produção”, uma nova emissão foi aceita às 16:40 mesmo com `sequencia_nfe_bloqueada = true`.
- Existem três notas ainda em `processando` (referências locais 10, 11 e 12) que precisam ser consultadas antes de qualquer nova emissão.
- Não há webhooks registrados para essas tentativas; a reconciliação depende atualmente da consulta manual de status.

## Implementação

1. **Tornar a trava fiscal incontornável**
   - Bloquear NF-e e NFC-e sempre que `sequencia_nfe_bloqueada` estiver ativa, sem depender do ambiente local.
   - Manter NFS-e independente dessa trava.
   - Retornar uma mensagem objetiva com série, número conflitante e ação necessária na Notaas.

2. **Usar o ambiente efetivo do provedor**
   - Ler e registrar `tpAmb` retornado pela Notaas nas consultas e webhooks.
   - Exibir na Configuração Fiscal o ambiente efetivamente detectado, deixando claro quando divergir do seletor local.
   - Não apresentar o campo local como capaz de mudar o ambiente do projeto fiscal da Notaas.

3. **Criar desbloqueio controlado da sequência**
   - Substituir o simples checkbox por uma ação específica de confirmação de alinhamento.
   - Exigir que o administrador informe a série e o próximo número configurado no painel da Notaas.
   - Impedir que o formulário geral de configuração limpe acidentalmente a trava.
   - Registrar quem confirmou, quando confirmou e qual sequência foi declarada.

4. **Reconciliar as tentativas pendentes**
   - Consultar na Notaas as três notas atualmente em `processando` e persistir o retorno final, número real, chave, `cStat`, motivo e ambiente.
   - Se qualquer uma retornar 539, manter a trava e consolidar o diagnóstico; se houver autorização, preservar a nota e usar o número real retornado.
   - Não apagar, cancelar ou reenviar automaticamente nenhuma nota.

5. **Corrigir a autoridade da numeração exibida**
   - Tratar os números 10, 11 e 12 apenas como referências internas enquanto não houver número fiscal retornado.
   - Gravar e exibir como número da NF-e somente `nNf` ou o número extraído da chave de acesso.
   - Remover mensagens antigas que prometem “próximo número automático”, pois a sequência efetiva pertence à Notaas.

6. **Orientar o ajuste obrigatório no provedor**
   - Na Notaas, no projeto fiscal da Cooafeto, configurar a série 1 com **último número 2** para que a próxima NF-e seja 3, ou usar um número superior somente se a contabilidade confirmar outra NF-e já autorizada nessa série.
   - Manter o AgroConecta bloqueado até essa confirmação; o sistema não tentará alterar silenciosamente a sequência fiscal externa.

7. **Validar sem emissão automática**
   - Cobrir com testes: trava ativa em ambiente local divergente, detecção de `tpAmb: 1`, extração do nº 2 da chave, 539 assíncrono e desbloqueio auditado.
   - Publicar as funções fiscais alteradas e validar que uma tentativa bloqueada não chega à Notaas.
   - Após o ajuste manual no provedor, liberar uma única emissão controlada pelo usuário e confirmar `cStat 100`, série 1, número esperado, protocolo, DANFE e XML.

## Alterações técnicas

- Edge Functions: `nfe-emissao`, `nfe-status`, `nfe-webhook` e uma operação autenticada de controle da sequência.
- Compartilhado Notaas: extração padronizada de número, série, ambiente e chave conflitante.
- Banco: campos de auditoria do desbloqueio e do ambiente detectado, mantendo RLS por `organization_id` e acesso mínimo `manager`.
- Frontend: `NFeConfig`, `NFeList` e hooks fiscais para mostrar trava, divergência de ambiente e resultado da reconciliação.
- Nenhuma nota fiscal será emitida automaticamente durante a correção.