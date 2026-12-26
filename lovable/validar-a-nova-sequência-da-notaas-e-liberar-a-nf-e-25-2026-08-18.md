# Validar a nova sequência da Notaas e liberar a NF-e 25

## Diagnóstico confirmado

- O AgroConecta está configurado para esperar a **NF-e 25, série 1**, em produção.
- O bloqueio continua ativo porque a última resposta fiscal registrada pela Notaas, às 14:53 (horário de Araguaína), ainda tentou emitir a **NF-e 2, série 1** e retornou cStat 539.
- Depois que a sequência foi alterada na Notaas, o bloqueio local impediu qualquer nova chamada ao provedor. Portanto, o sistema ainda não teve como comprovar a alteração para 25.

## O que será feito

1. **Criar uma validação controlada da sequência**
   - Permitir uma única emissão de verificação enquanto a sequência estiver bloqueada.
   - A validação usará a própria nota preenchida na tela, sem criar uma emissão separada ou fictícia.
   - Exigir que a configuração esperada continue sendo série 1 e próximo número 25.

2. **Tratar automaticamente o resultado da Notaas**
   - Se a Notaas autorizar a NF-e 25 (ou número superior) na série 1, gravar a chave real, atualizar o próximo número e remover o bloqueio.
   - Se retornar novamente NF-e 2, cStat 539, outra série ou número abaixo de 25, manter/reaplicar o bloqueio imediatamente e mostrar os valores retornados.
   - Se houver erro técnico sem resposta fiscal conclusiva, manter o bloqueio para evitar tentativas repetidas.

3. **Adicionar a ação na tela**
   - No aviso de sequência bloqueada, exibir **“Validar sequência e emitir esta nota”**.
   - Pedir uma confirmação clara de que a sequência foi alterada no projeto fiscal de produção da Notaas.
   - Mostrar lado a lado: esperado (**25 / série 1**) e último observado (**2 / série 1**).

4. **Evitar emissão duplicada por cliques repetidos**
   - Bloquear o botão enquanto a validação estiver em andamento.
   - Usar uma referência única e impedir duas validações simultâneas para a mesma organização.

5. **Validar o fluxo completo**
   - Testar bloqueio normal, tentativa controlada, retorno 539 e autorização correta.
   - Confirmar que somente uma chamada chega à Notaas e que o estado final fica coerente no documento e na configuração fiscal.

## Detalhes técnicos

- Ajustar `nfe-emissao` para aceitar um modo de verificação restrito e auditável quando `sequencia_nfe_bloqueada = true`.
- Centralizar em `_shared/notaas.ts` a decisão de liberar somente quando a chave/status comprovar número igual ou superior ao piso esperado e série correta.
- Atualizar `NFeForm`, `NFeConfig` e os hooks fiscais para expor a tentativa controlada e seu resultado detalhado.
- Manter o desbloqueio manual genérico desativado; a liberação continuará dependendo de resposta real da Notaas/SEFAZ.
