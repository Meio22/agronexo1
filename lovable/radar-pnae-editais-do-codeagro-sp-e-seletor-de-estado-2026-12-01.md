# Radar PNAE: editais do CODEAGRO (SP) e seletor de estado

## Objetivo
1. Buscar as chamadas públicas abertas que a CODEAGRO publica em https://codeagro.agricultura.sp.gov.br/ica/compras-publicas/consulta e trazê-las para a lista de Oportunidades do Radar.
2. Colocar um seletor de estado em Oportunidades, para buscar e ver só um estado de cada vez.

## O que o usuário verá
- Ao lado de "Buscar", um seletor **Estado**: "Todos do perfil" ou uma das UFs do perfil de atuação.
- Com um estado escolhido, a lista, os totais e o mapa mostram só aquele estado, e o botão Buscar procura só nele.
- Quando o estado for SP (ou "Todos" com SP no perfil), a busca também lê o CODEAGRO. As chamadas vêm com órgão, município, programa (PNAE/PPAIS/PAA), abertura, fechamento e links do edital e do resumo, marcadas como fonte "CODEAGRO".
- Botão "Buscar no CODEAGRO" na aba Fontes, para rodar só essa busca.
- Por padrão entram só as chamadas PNAE; PPAIS e PAA ficam com um interruptor "Incluir PPAIS/PAA".

## Etapas
1. Nova ação `sync_codeagro` na função do Radar: lê a página, interpreta a tabela, filtra pelo programa, ignora encerradas e grava sem duplicar.
2. Regra de interpretação da tabela isolada e testada (linha → chamada, datas dd/mm/aaaa, município antes do " - ", programa).
3. Seletor de estado na tela e repasse da UF escolhida para a busca.
4. Conferir com a página real que as chamadas aparecem.

## Detalhes técnicos
- Fetch direto no servidor (HTML estático, tabela simples); sem IA. Se a página mudar ou bloquear, a busca avisa "CODEAGRO indisponível" e segue com as outras fontes.
- Parser puro em `radar-pnae/match.ts` (`parseCodeagro`) com testes Deno.
- Grava em `radar_chamadas` com `origem: "codeagro"`, `uf: "SP"`, chave = URL do PDF, `prazo_final` = fechamento, `url_origem` = PDF, resumo em `comparacao.resumo_url`, geo por `radar_municipios`, `compararChamada` + `ufPermitida` do perfil. Sem mudança de esquema (confirmar que `origem` aceita texto livre antes; se houver restrição, migração pequena).
- Front: estado `fUf` em `RadarPnae.tsx`; `sync()` usa `[fUf]` ou `perfil.ufs`; chama `sync_codeagro` quando SP está incluído.
- Opcional depois: a ação diária automática também ler o CODEAGRO.
