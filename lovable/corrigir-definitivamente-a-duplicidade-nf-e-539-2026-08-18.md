# Corrigir definitivamente a duplicidade NF-e 539

## Diagnóstico confirmado

- O AgroConecta registrou hoje o alinhamento local para **série 1, próxima NF-e 25** e liberou a emissão.
- A emissão seguinte foi aceita pela Notaas para processamento, mas a numeração não é enviada pelo AgroConecta no pedido fiscal; ela é escolhida pelo projeto fiscal da própria Notaas.
- A chave conflitante retornada pela SEFAZ corresponde à **NF-e 2, série 1**. Portanto, a Notaas ainda está tentando reutilizar o número 2, apesar de o AgroConecta estar configurado para começar no 25.
- O botão atual “Confirmar alinhamento” altera somente o banco do AgroConecta; ele não confirma nem altera a sequência real no provedor. Por isso o desbloqueio local permitiu uma nova tentativa sem resolver a divergência externa.

## Implementação

1. **Encerrar e sincronizar a tentativa atual**
   - Consultar a solicitação que ficou em processamento após o desbloqueio.
   - Persistir o retorno fiscal completo e reativar o bloqueio imediatamente caso a Notaas confirme novamente o cStat 539.
   - Não reenviar automaticamente a nota rejeitada.

2. **Substituir o desbloqueio apenas declaratório por validação real**
   - Verificar na integração oficial da Notaas se existe endpoint para consultar ou ajustar a sequência do projeto fiscal.
   - Se disponível, fazer o AgroConecta consultar/ajustar a sequência **série 1, próximo número 25** antes de liberar emissões.
   - Se a Notaas não expuser essa operação por API, manter a emissão bloqueada até uma verificação objetiva do provedor; não aceitar apenas a alteração do número local como prova de alinhamento.

3. **Exibir o diagnóstico exato na Configuração Fiscal**
   - Mostrar lado a lado: sequência desejada no AgroConecta (**25**), último número tentado pela Notaas (**2**) e série (**1**).
   - Informar claramente que “Próximo número” local não controla a Notaas.
   - Orientar o ajuste correto no projeto fiscal de produção da Notaas: **último número 24** ou **próximo número 25**, conforme o nome do campo do provedor.

4. **Fortalecer o bloqueio fiscal**
   - Separar bloqueios de NF-e e NFC-e para uma divergência de um modelo não interromper indevidamente o outro.
   - Centralizar a detecção do cStat 539 e os dados extraídos das chaves de acesso.
   - Impedir nova liberação enquanto houver documento pendente ou enquanto o número observado no provedor continuar divergente.

5. **Validar em produção com segurança**
   - Testar extração das chaves retornadas e os cenários de bloqueio/desbloqueio.
   - Depois do ajuste real na Notaas, emitir uma única NF-e e confirmar que a chave autorizada contém **série 1, número 25**.
   - Somente após autorização, avançar o acompanhamento para o número 26.

## Resultado esperado

O AgroConecta deixará de liberar emissões com base apenas em uma confirmação local e impedirá novas tentativas repetidas da NF-e 2. A emissão será retomada somente quando a sequência efetiva da Notaas estiver alinhada para a NF-e 25, série 1.