# Mostrar preço de referência ao preencher o preço unitário

## O que muda no Projeto de venda
- **Ao adicionar um produtor:** abaixo do campo "Preço unitário (R$)", aparece "Referência do edital: R$ X,XX / unidade" do produto escolhido. Se o produto não tiver preço no edital, aparece "Sem preço de referência no edital".
- **Na tabela de fornecedores e produtos:** abaixo de cada preço editável, aparece o preço de referência daquele produto.
- **Aviso visual:** quando o preço digitado passar do preço de referência, o valor fica em vermelho com a mensagem "acima da referência". Isso não impede de salvar nem de baixar.

## Detalhes técnicos
- Só em `ProjetoVenda.tsx`: buscar a referência na prop `catalogo` pela descrição do produto. O preço vem de `precoItem`: PNCP ou edital lido pela IA.
- Sem mudanças no banco.
