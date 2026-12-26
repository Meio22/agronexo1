# Rejeição 539 — Duplicidade de NF-e

## O que está acontecendo

A SEFAZ rejeitou a nota porque o número usado nessa série já foi autorizado antes, com outra chave de acesso. Isso é um problema de **controle de numeração**, não do conteúdo da nota.

O que foi verificado no banco:

- As notas emitidas hoje foram gravadas com os números 1, 2, 3, 4, 1, 6 e 7 — a sequência local está furada (a nota autorizada às 16:06 foi salva como número 1, mesmo já existindo outra número 1).
- Nenhum número ou série é enviado para a Notaas na emissão: quem define o número real da NF-e é o provedor. O campo `ultima_nfe_numero` da configuração é apenas um contador paralelo que não conversa com a numeração real.
- O número real só aparece depois, dentro da chave de acesso (posições 26–34) retornada no status.

Ou seja: hoje o sistema mostra um número "inventado", e a Notaas segue a própria sequência — que colidiu com um número já autorizado na SEFAZ para esse CNPJ/série.

## O que fazer

1. **Assumir o número real do provedor**
   Ao emitir e ao sincronizar status, extrair o número da NF-e da chave de acesso (ou do campo `nNf` retornado) e gravar em `nfe_documents.numero`. Enquanto a nota não tiver chave, exibir "aguardando autorização" em vez de um número falso.

2. **Enviar número e série explicitamente (controle nosso)**
   Passar `serie` e `numero` no payload da Notaas, calculados a partir do maior número já autorizado na série (consultado no banco, não em um contador solto). Assim a numeração fica determinística e auditável.

3. **Tratar a rejeição 539 automaticamente**
   Ao detectar `cStat 539`, avançar a numeração para o próximo número livre da série e permitir reemitir com um clique ("Reemitir com próximo número"), em vez de exigir intervenção manual.

4. **Campo de ajuste manual na aba Configuração**
   Adicionar "Próximo número da NF-e" (por série, NF-e e NFC-e), para alinhar o sistema com o que já foi emitido na SEFAZ/Notaas — necessário nesse caso concreto para pular os números já consumidos.

5. **Limpar as notas rejeitadas/pendentes de hoje**
   Marcar as notas em "processando" que na verdade falharam e não reaproveitar seus números.

## Detalhes técnicos

- `supabase/functions/nfe-emissao/index.ts`: substituir `nextNumero = ultima_nfe_numero + 1` por consulta `max(numero)` em `nfe_documents` filtrando série, tipo e status autorizado, com `proximo_numero_nfe` da config como piso; incluir `serie`/`numero` no payload da Notaas; detectar `cStat 539` na resposta e retornar erro estruturado com sugestão do próximo número.
- `supabase/functions/nfe-status/index.ts`: derivar `numero` da chave (`chave.substring(25,34)`) quando `nNf` não vier, e atualizar o documento.
- `organization_nfe_configs`: adicionar `proximo_numero_nfe` e `proximo_numero_nfce` (migração), mantendo `ultima_nfe_numero` só por compatibilidade.
- `src/components/nfe/NFeConfig.tsx`: campos de próximo número por série.
- `src/components/nfe/NFeList.tsx` / `useNFeDocuments.ts`: ação "Reemitir com próximo número" nas notas rejeitadas por 539 e exibição de número pendente.
