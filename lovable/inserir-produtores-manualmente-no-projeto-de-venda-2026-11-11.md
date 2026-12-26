# Inserir produtores manualmente no Projeto de Venda

Hoje, quando nenhum membro tem produção cadastrada para os itens da chamada, a tabela aparece vazia e não há como completar o projeto.

## O que muda
- Botão **"Adicionar produtor"** acima da tabela III.
- Abre uma linha nova com:
  - **Agricultor:** busca entre os membros ativos do cadastro. CPF, CAF/DAP, agência e conta são preenchidos automaticamente a partir do cadastro.
  - **Produto:** lista com os itens da chamada. A unidade e o preço do edital vêm automaticamente, e o preço pode ser editado.
  - **Quantidade:** digitada à mão.
- O total do agricultor e o total do projeto são recalculados na hora.
- Aviso (que não bloqueia) quando o membro passar de R$ 40.000 por CAF/DAP, ou quando não tiver CPF ou CAF no cadastro.
- As linhas manuais são salvas junto com o projeto e entram no Word e no PDF.
- "Redistribuir pelos cadastros" mantém as linhas manuais e só refaz as automáticas.
- Se a chamada não tiver itens com preço, também é possível digitar o nome do produto livremente.

## Detalhes técnicos
- Só em `ProjetoVenda.tsx`: a `Alocacao` ganha `manual?: boolean`. O seletor de membro usa os `membros` já carregados (passa a buscar todos os ativos, não só os que têm produção). A lista de produtos vem da prop `itens` e de `comparacao.itens`, mesmo os que não têm volume.
- Sem mudanças no banco.
