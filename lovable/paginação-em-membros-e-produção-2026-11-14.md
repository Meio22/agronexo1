# Paginação em Membros e Produção

## Como fica
- **Membros:** as listas (todas as abas) mostram 20 membros por página, com botões Anterior / Próxima, números de página e o texto "Mostrando 1–20 de 134".
- **Produção:** o mesmo nas listas de produções pendentes, em rota e de produtos.
- Dá para escolher quantos itens ver por página: 10, 20, 50 ou 100.
- Ao mudar a busca, um filtro ou a aba, a lista volta para a página 1.
- Exportações (PDF e planilha) continuam saindo com a lista filtrada inteira, não só a página aberta.

## Detalhes técnicos
- Novo componente reutilizável `src/components/ui/TablePagination.tsx` (usa `ui/pagination.tsx`) + hook `usePagination(items, pageSize)`.
- `Members.tsx`: paginar dentro de `renderMembersTable`; resetar página quando `filteredMembers` muda.
- `Production.tsx`: paginar `pendingProductions`, `inTransitContracts` e `products` separadamente; o `data` das exportações segue com as listas completas.
