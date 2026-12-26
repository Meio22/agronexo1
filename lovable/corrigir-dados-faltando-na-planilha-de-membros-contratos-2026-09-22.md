# Corrigir dados faltando na planilha de membros (Contratos)

## O que está acontecendo

Hoje o contrato tem 134 entregas registradas. Destas, **34 vieram das rotas de saída** e não estão ligadas a um lançamento de produção do membro — só guardam o nome escrito do produtor.

Consequência na planilha:

- Essas 34 entregas saem sem CPF, sem matrícula e sem comunidade.
- O mesmo produtor aparece **duas vezes**: uma linha pelo cadastro (entregas de produção) e outra só pelo nome (entregas de rota), dividindo o total recebido.

Verifiquei os 12 nomes envolvidos: **todos os 34 registros têm um membro cadastrado correspondente**, com diferença apenas de maiúsculas/minúsculas e espaços sobrando no final do nome.

## O que será feito

1. **Casar a entrega de rota com o membro cadastrado pelo nome** (ignorando maiúsculas, acentos e espaços extras). Com isso, essas entregas passam a trazer CPF, matrícula e comunidade.
2. **Unificar o produtor numa única linha** no resumo: entregas de produção e entregas de rota do mesmo membro somam juntas.
3. **Marcar a origem** de cada entrega na aba detalhada ("Produção" ou "Rota de saída"), para ficar claro de onde veio cada valor.
4. **Sinalizar sobras**: se algum nome não encontrar membro cadastrado, ele continua na planilha como "Não identificado", agora numa coluna de origem visível, em vez de sumir silenciosamente.
5. Conferir que a data usada é a data da entrega (e não a data de registro) também nas entregas de rota.

## Detalhes técnicos

- `src/hooks/useContractMembersReport.ts`: buscar também a lista de membros da organização (nome, CPF, matrícula, comunidade) e montar um índice por nome normalizado (`trim` + colapso de espaços + `NFD` sem acentos + minúsculas). Para links sem `member_production`, resolver o membro via `source_member_name` nesse índice e usar `member.id` como `memberKey`; sem correspondência, manter `name:<normalizado>`.
- Adicionar `origin: 'producao' | 'rota'` em `DeliveryRow` (baseado em `delivery_route_out_id` / ausência de `production_id`).
- `src/components/contracts/ContractMembersExportDialog.tsx`: nova coluna "Origem" na aba Detalhado; resumo e "membro por contrato" passam a agrupar corretamente pela chave unificada.
