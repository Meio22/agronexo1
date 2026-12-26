# Corrigir a sequência NF-e em produção no provedor

## Diagnóstico confirmado

- As emissões rejeitadas estão em **produção** (`tpAmb: 1`), enquanto a única nota autorizada registrada no sistema foi emitida em **homologação** (`tpAmb: 2`). São sequências independentes.
- O sistema enviou explicitamente os números **6 e 7**, mas as chaves devolvidas pela Notaas foram geradas como NF-e **nº 2, série 1**. Isso confirma que a Notaas está ignorando a numeração local e usando a sequência mantida no próprio provedor.
- A chave citada pela SEFAZ (`172603...55001000000002...`) comprova que a NF-e nº 2/série 1 já foi autorizada em produção em março de 2026. A nova chave usa o mesmo número 2, mas outra data/código, causando o `cStat 539`.
- Avançar apenas `proximo_numero_nfe` no AgroConecta não resolve enquanto o sequenciador da Notaas continuar gerando nº 2.

## Implementação

1. **Alinhar a sequência de produção na Notaas**
   - Usar o mecanismo oficial da Notaas para definir a próxima NF-e de produção como **nº 3 ou superior** na série 1.
   - Se a API não permitir alterar a sequência, indicar o ajuste necessário no cadastro fiscal da empresa na Notaas e bloquear novas tentativas até a confirmação.
   - Não emitir automaticamente os números 10, 11 ou 12: isso criaria lacunas fiscais desnecessárias; o ponto seguro confirmado pela rejeição é nº 3.

2. **Parar de tratar a sequência local como autoridade**
   - Remover o envio de campos de numeração que a Notaas não reconhece ou substituir pelos nomes oficiais documentados pelo provedor.
   - Separar estritamente os controles de homologação e produção; uma autorização de teste nunca deve avançar a sequência fiscal de produção.
   - Registrar no documento o número efetivamente retornado pelo provedor, sem presumir que o número solicitado foi aceito.

3. **Criar uma trava de produção**
   - Quando a chave devolvida contiver número diferente do solicitado, marcar a nota como “sequência divergente” e impedir reemissões cegas.
   - No `cStat 539`, extrair da chave conflitante o número já autorizado e mostrar série, número em conflito e ação necessária no provedor.
   - Não avançar indefinidamente o piso local, pois isso não altera o sequenciador real da Notaas.

4. **Reconciliar as tentativas atuais**
   - Sincronizar as notas nº 10 e 11 que ainda aparecem como `processando` e registrar o retorno definitivo.
   - Ajustar o piso local para refletir o próximo número efetivamente configurado no ambiente de produção da Notaas.
   - Manter todas as rejeições no histórico para auditoria, sem apagar nem reenviar vendas automaticamente.

5. **Validar em produção com uma única emissão controlada**
   - Confirmar antes do envio que a Notaas está configurada para nº 3 ou para o próximo número fiscal informado pela cooperativa.
   - Emitir uma única NF-e, sincronizar até o retorno final e validar `tpAmb: 1`, série, número, chave, protocolo e XML.
   - Só liberar novas emissões após a autorização `cStat 100`.

## Detalhes técnicos

- Funções envolvidas: `nfe-emissao`, `nfe-status`, `nfe-webhook` e utilitário compartilhado da Notaas.
- A chave conflitante informa NF-e nº 2 pela faixa `25–33` da chave de acesso.
- O controle de sequência passará a considerar explicitamente o ambiente fiscal e a numeração efetivamente aceita pelo provedor.
- A correção não cancela, exclui ou reemite automaticamente nenhuma nota existente.