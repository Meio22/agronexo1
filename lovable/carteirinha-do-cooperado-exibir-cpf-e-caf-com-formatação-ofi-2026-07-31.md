# Carteirinha do cooperado: exibir CPF e CAF com formatação oficial

## Problema confirmado

- O cartão exibido na tela do app (`IdCardPreview`) usa **valores fictícios fixos**: matrícula "001234" e CPF "000.000.000-00", e não exibe o número da CAF em nenhum dos três layouts (classic, modern, minimal). Por isso o cooperado nunca vê seu CPF/CAF na tela.
- No PDF (`idCardPdf.ts`), o CPF é impresso **sem máscara** (exatamente como está no banco) e a CAF aparece **apenas** no layout "classic".
- Os dados no banco estão inconsistentes: a maioria dos CPFs está só com dígitos (`46726713215`), alguns já mascarados (`056.310.321-39`); as CAFs vêm em formatos variados (`TO11202401002393657CAF`, `TO112023.01.000974694CAF`, vazio).

## O que será feito

1. **Padronização de exibição (sem alterar o banco)**
   - CPF sempre exibido como `000.000.000-00` (só dígitos são reformatados; valores inválidos são mostrados como estão).
   - CAF/DAP exibida em caixa alta, sem pontos/espaços, com o sufixo `CAF` mantido apenas uma vez (ex.: `TO112023010009746 94CAF` → `TO11202301000974694CAF`).
   - Matrícula com zeros à esquerda (6 dígitos), igual ao padrão já usado visualmente.

2. **Cartão na tela do app**
   - `IdCardPreview` passa a receber CPF, matrícula, CAF, foto e validade reais e exibi-los nos três layouts, com fallback para os placeholders atuais na tela de configuração da carteirinha (admin), onde os dados são apenas ilustrativos.
   - `AppCarteirinha` passa os dados reais do cooperado ao preview.

3. **PDF da carteirinha**
   - Aplicar a mesma formatação de CPF/matrícula em todos os layouts.
   - Incluir o campo CAF/DAP também nos layouts "modern" e "minimal" (hoje só no "classic"), ocultando quando não houver valor.

## Detalhes técnicos

- Novo utilitário `src/utils/documentFormat.ts` com `formatCPF`, `formatCafDap` e `formatRegistration`.
- `src/components/IdCardPreview.tsx`: novas props opcionais (`cpf`, `registrationNumber`, `cafNumber`, `photoUrl`, `validUntil`), mantendo os valores de exemplo quando não informadas (uso em Configurações).
- `src/utils/idCardPdf.ts`: usar os formatadores em `renderClassicFront`, `renderModernFront`, `renderMinimalFront` e adicionar a linha CAF nos dois últimos.
- `src/pages/app/AppCarteirinha.tsx`: repassar os dados do endpoint `id-card` ao preview.
- Nenhuma mudança de banco ou edge function — os campos `cpf` e `caf_dap_number` já são retornados pela API.
