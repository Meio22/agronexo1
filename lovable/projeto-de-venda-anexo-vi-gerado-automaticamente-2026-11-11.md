# Projeto de Venda (Anexo VI) gerado automaticamente

O botão "Gerar minuta do projeto de venda" deixa de produzir um texto livre da IA e passa a montar o **modelo oficial do Anexo VI** enviado, já preenchido, com download em Word (editável) e PDF.

## Como cada parte será preenchida

**Cabeçalho** — "Chamada Pública nº ___ do ___" com o número e o órgão da chamada.

**I – Identificação dos fornecedores (A – Grupo Formal)** — vem do cadastro da cooperativa: nome, CNPJ, endereço, município, CEP, telefone, representante legal, CPF, banco, agência e conta. Os blocos B (Individual) e C (Grupo Informal) ficam em branco.

**D – Fornecedores participantes** — vem do cadastro de membros: nome, CPF, CAF/DAP, agência e conta.

**II – Entidade executora** — órgão, CNPJ, município/UF e endereço da chamada (quando o edital trouxer).

**III – Relação de fornecedores e produtos** — para cada item da chamada que a cooperativa produz, o sistema escolhe os membros que têm aquele produto na produção cadastrada e divide a quantidade entre eles:
- nunca passa do volume confirmado de cada membro;
- respeita o limite anual por agricultor (CAF/DAP) do PNAE;
- só entra membro ativo com CPF e CAF/DAP preenchidos; os demais aparecem num aviso "faltam dados" antes do download.
Mostra quantidade, preço do edital, total por agricultor e total do projeto.

**IV – Totalização por produto** — soma automática por produto.

**Mecanismos de acompanhamento** e **Características do proponente** — texto curto gerado pela IA a partir dos dados da cooperativa (nº de cooperados, municípios do perfil), editável.

**Declaração** — local, data, representante, telefone/e-mail e CPF preenchidos.

## Tela da Minuta
- Prévia em tabela do projeto, com a lista de agricultores por produto que pode ser ajustada (trocar membro, mudar quantidade) antes de baixar.
- Botões "Baixar Word" e "Baixar PDF".
- Campos que faltam no cadastro aparecem como [PREENCHER] e listados no aviso.

## Dados novos no cadastro da cooperativa
Hoje a cooperativa não tem: CEP, representante legal (nome e CPF) e dados bancários. Serão adicionados em Configurações da organização.

## Detalhes técnicos
- Migration: colunas `zip_code`, `legal_rep_name`, `legal_rep_cpf`, `bank_name`, `bank_branch`, `bank_account` em `organizations`.
- Regra pura `distribuirProjetoVenda(itens, produtores, limiteDap)` em `match.ts` com testes (não excede volume nem limite por DAP; ignora membro sem CPF/CAF).
- Ação `rascunhar` do `radar-pnae` passa a devolver JSON estruturado (`projeto_venda`) salvo em `radar_chamadas.extracao.projeto_venda`/`minuta`; IA só escreve os dois textos descritivos.
- Word gerado no navegador com a biblioteca `docx`, reproduzindo as tabelas do Anexo VI; PDF via jsPDF + autotable.
- Produtores: `member_production` (produto + volume) unido a `members` (cpf, caf_dap_number, branch, account_number, status).
